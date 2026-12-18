import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { ensureInitialized, fetchFullState, getSql } from './db.js';
import { getGeofenceSettings } from './geofence.js';
import { ensureOfficeSchema, fetchGeneralRegisterOnly } from './office.js';
import { hashStaffPassword, verifyPasswordHash } from './staff-auth.js';

const TEACHER_COOKIE = 'gbhs_teacher_session';
const SESSION_SECONDS = 8 * 60 * 60;

function sessionSecret() {
  const secret = process.env.STAFF_SESSION_SECRET;
  return secret && Buffer.byteLength(secret) >= 32 ? secret : null;
}

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function mapTeacherSummary(r) {
  return {
    id: r.id,
    empNo: r.emp_no || '',
    name: r.name || '',
    designation: r.designation || '',
    subject: r.subject || '',
    cadre: r.cadre || '',
    status: r.status || 'Active',
    hasPin: Boolean(r.has_pin),
    pinActive: Boolean(r.pin_active),
    pinUpdatedAt: r.pin_updated_at || null,
  };
}

export async function listTeachersWithPinStatus() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT t.id,
            t.emp_no,
            t.name,
            t.designation,
            t.subject,
            t.cadre,
            t.status,
            (tp.teacher_id IS NOT NULL) AS has_pin,
            COALESCE(tp.active, FALSE) AS pin_active,
            tp.updated_at AS pin_updated_at
     FROM teachers t
     LEFT JOIN teacher_pins tp ON tp.teacher_id = t.id
     ORDER BY t.sort_order, t.emp_no, t.id`
  );
  return rows.map(mapTeacherSummary);
}

export async function upsertTeacherPin({ teacherId, pin = '', active = true }) {
  const cleanId = String(teacherId || '').trim();
  if (!cleanId) throw new Error('Select a teacher from the staff register.');
  const cleanPin = typeof pin === 'string' ? pin.trim() : '';

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);

  const existingTeacher = await sql.query('SELECT id, name FROM teachers WHERE id = $1', [cleanId]);
  if (!existingTeacher.length) {
    throw new Error('Teacher record not found in the service register.');
  }

  if (!cleanPin) {
    const updated = await sql.query(
      `UPDATE teacher_pins
       SET active = $2,
           updated_at = NOW()
       WHERE teacher_id = $1
       RETURNING teacher_id`,
      [cleanId, Boolean(active)]
    );
    if (!updated.length) {
      throw new Error('Enter a PIN (at least 4 characters) to activate this teacher.');
    }
    return cleanId;
  }

  if (cleanPin.length < 4 || cleanPin.length > 128) {
    throw new Error('Teacher PIN must be at least 4 characters.');
  }

  const { salt, passwordHash } = await hashStaffPassword(cleanPin);
  await sql.query(
    `INSERT INTO teacher_pins (teacher_id, pin_salt, pin_hash, active, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (teacher_id) DO UPDATE SET
       pin_salt = EXCLUDED.pin_salt,
       pin_hash = EXCLUDED.pin_hash,
       active = EXCLUDED.active,
       updated_at = NOW()`,
    [cleanId, salt, passwordHash, Boolean(active)]
  );
  return cleanId;
}

export async function bulkIssueTeacherPins({
  mode = 'random4',
  commonPin = '',
  onlyMissing = false,
  onlyTeaching = false,
} = {}) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);

  const rows = await sql.query(
    `SELECT t.id, t.emp_no, t.name, t.cnic, t.designation, t.cadre, t.status,
            (tp.teacher_id IS NOT NULL) AS has_pin
     FROM teachers t
     LEFT JOIN teacher_pins tp ON tp.teacher_id = t.id
     WHERE COALESCE(t.status, 'Active') = 'Active'
     ORDER BY t.sort_order, t.emp_no, t.id`
  );

  const candidates = rows.filter((r) => {
    if (onlyMissing && r.has_pin) return false;
    if (onlyTeaching && r.cadre && r.cadre !== 'Teaching') return false;
    return Boolean((r.name || '').trim());
  });

  if (!candidates.length) {
    return { count: 0, skipped: 0, issued: [] };
  }

  if (mode === 'common') {
    const trimmedCommon = String(commonPin || '').trim();
    if (trimmedCommon.length < 4 || trimmedCommon.length > 128) {
      throw new Error('Common Teacher PIN must be at least 4 characters.');
    }
  }

  // Generate unique 4-digit PINs when mode === 'random4'
  const usedPins = new Set();
  const issued = [];
  let skipped = 0;

  for (const t of candidates) {
    let rawPin = '';
    if (mode === 'random4') {
      let candidatePin = String(randomInt(1000, 10000));
      for (let tries = 0; tries < 30 && usedPins.has(candidatePin); tries += 1) {
        candidatePin = String(randomInt(1000, 10000));
      }
      usedPins.add(candidatePin);
      rawPin = candidatePin;
    } else if (mode === 'pid_last4') {
      const digits = String(t.emp_no || '').replace(/\D/g, '');
      if (digits.length < 4) {
        skipped += 1;
        continue;
      }
      rawPin = digits.slice(-4);
    } else if (mode === 'cnic_last4') {
      const digits = String(t.cnic || '').replace(/\D/g, '');
      if (digits.length < 4) {
        skipped += 1;
        continue;
      }
      rawPin = digits.slice(-4);
    } else if (mode === 'common') {
      rawPin = String(commonPin || '').trim();
    } else {
      throw new Error('Unknown bulk PIN mode.');
    }

    const { salt, passwordHash } = await hashStaffPassword(rawPin);
    await sql.query(
      `INSERT INTO teacher_pins (teacher_id, pin_salt, pin_hash, active, updated_at)
       VALUES ($1, $2, $3, TRUE, NOW())
       ON CONFLICT (teacher_id) DO UPDATE SET
         pin_salt = EXCLUDED.pin_salt,
         pin_hash = EXCLUDED.pin_hash,
         active = TRUE,
         updated_at = NOW()`,
      [t.id, salt, passwordHash]
    );

    issued.push({
      teacherId: t.id,
      empNo: t.emp_no || '',
      name: t.name || '',
      designation: t.designation || '',
      pin: rawPin,
    });
  }

  return { count: issued.length, skipped, issued };
}

export async function deleteTeacherPin(teacherId) {
  const cleanId = String(teacherId || '').trim();
  if (!cleanId) return;
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  await sql.query('DELETE FROM teacher_pins WHERE teacher_id = $1', [cleanId]);
}

function normalizeIdentifier(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export async function verifyTeacherPin({ identifier = '', pin = '' } = {}) {
  const cleanPin = typeof pin === 'string' ? pin.trim() : '';
  if (cleanPin.length < 4 || cleanPin.length > 128) return { teacher: null };

  const cleanIdent = normalizeIdentifier(identifier);
  const identUpper = cleanIdent.toUpperCase();
  const identDigits = cleanIdent.replace(/\D/g, '');

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);

  const rows = await sql.query(
    `SELECT t.id, t.emp_no, t.name, t.designation, t.subject, t.cadre, t.status,
            tp.pin_salt, tp.pin_hash, tp.active
     FROM teacher_pins tp
     JOIN teachers t ON t.id = tp.teacher_id
     WHERE tp.active = TRUE
       AND COALESCE(t.status, 'Active') = 'Active'
     ORDER BY t.sort_order, t.id`
  );

  let pool = rows;
  if (cleanIdent) {
    pool = rows.filter((r) => {
      if (r.id === cleanIdent) return true;
      const emp = String(r.emp_no || '').trim();
      const empDigits = emp.replace(/\D/g, '');
      if (emp && (emp.toUpperCase() === identUpper || (identDigits.length >= 4 && empDigits === identDigits))) {
        return true;
      }
      const nm = String(r.name || '').trim().replace(/\s+/g, ' ').toUpperCase();
      if (nm && nm === identUpper) return true;
      return false;
    });
    if (!pool.length) {
      return { teacher: null };
    }
  }

  const matched = [];
  for (const row of pool) {
    const ok = await verifyPasswordHash(cleanPin, {
      password_salt: row.pin_salt,
      password_hash: row.pin_hash,
    });
    if (ok) {
      matched.push({
        id: row.id,
        empNo: row.emp_no || '',
        name: row.name || '',
        designation: row.designation || '',
        subject: row.subject || '',
        cadre: row.cadre || '',
      });
    }
  }

  if (matched.length === 1) {
    return { teacher: matched[0] };
  }
  if (matched.length > 1 && !cleanIdent) {
    return {
      teacher: null,
      ambiguous: true,
      message: 'Multiple teachers share this PIN — please also enter your Personal ID (PID) or full name.',
    };
  }
  if (matched.length > 1) {
    return { teacher: matched[0] };
  }
  return { teacher: null };
}

export function createTeacherSessionCookie(teacherId, secure) {
  const secret = sessionSecret();
  if (!secret) throw new Error('STAFF_SESSION_SECRET is not configured');
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const idPart = Buffer.from(String(teacherId), 'utf8').toString('base64url');
  const payload = `${expiresAt}.${randomBytes(16).toString('base64url')}.${idPart}`;
  const value = `${payload}.${sign(payload, secret)}`;
  return `${TEACHER_COOKIE}=${value}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function clearTeacherSessionCookie(secure) {
  return `${TEACHER_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function parseTeacherCookieId(request) {
  const secret = sessionSecret();
  if (!secret) return null;
  const token = request.cookies?.get?.(TEACHER_COOKIE)?.value;
  if (!token) return null;

  const [expiresAtText, nonce, idPart, signature, ...extra] = token.split('.');
  if (!expiresAtText || !nonce || !idPart || !signature || extra.length) return null;

  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + SESSION_SECONDS) {
    return null;
  }

  const expected = Buffer.from(sign(`${expiresAtText}.${nonce}.${idPart}`, secret));
  const supplied = Buffer.from(signature);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  try {
    return Buffer.from(idPart, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

export async function getActiveTeacherSession(request) {
  const teacherId = parseTeacherCookieId(request);
  if (!teacherId) return null;

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT t.id, t.emp_no, t.name, t.designation, t.subject, t.cadre, t.status, tp.active
     FROM teacher_pins tp
     JOIN teachers t ON t.id = tp.teacher_id
     WHERE tp.teacher_id = $1`,
    [teacherId]
  );
  const row = rows[0];
  if (!row || !row.active || (row.status || 'Active') !== 'Active') return null;

  return {
    id: row.id,
    empNo: row.emp_no || '',
    name: row.name || '',
    designation: row.designation || '',
    subject: row.subject || '',
    cadre: row.cadre || '',
  };
}

export async function fetchTeacherViewPayload(teacher) {
  const [state, register, geofence] = await Promise.all([
    fetchFullState(),
    fetchGeneralRegisterOnly(),
    getGeofenceSettings(),
  ]);
  return {
    teacher,
    cfg: state.cfg,
    db: state.db,
    register,
    geofence,
  };
}
