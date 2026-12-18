import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  DEF_CFG,
  ensureInitialized,
  getSql,
  getSubjectTotalMarks,
  setSubjectTotalMarks,
} from './db.js';
import { ensureOfficeSchema } from './office.js';
import { hashStaffPassword, verifyPasswordHash } from './staff-auth.js';
import { ALL_SUBJECTS, CLASSES, classesForSubject } from './subjects.js';
import { PASS_PCT, compareGrNo, passMarkOf } from './results.js';

const SUBJECT_COOKIE = 'gbhs_subject_session';
const SESSION_SECONDS = 8 * 60 * 60;

function sessionSecret() {
  const secret = process.env.STAFF_SESSION_SECRET;
  return secret && Buffer.byteLength(secret) >= 32 ? secret : null;
}

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function resolveAllowedClasses(subject, allowedRaw) {
  const valid = classesForSubject(subject);
  if (!allowedRaw || allowedRaw === '*') return valid;
  const parts = Array.isArray(allowedRaw)
    ? allowedRaw
    : String(allowedRaw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  const chosen = new Set(parts);
  const filtered = valid.filter((c) => chosen.has(c));
  return filtered.length > 0 ? filtered : valid;
}

function serializeAllowedClasses(subject, allowedInput) {
  const valid = classesForSubject(subject);
  if (!allowedInput || allowedInput === '*') return '*';
  const resolved = resolveAllowedClasses(subject, allowedInput);
  if (resolved.length === 0 || resolved.length === valid.length) return '*';
  return resolved.join(',');
}

function mapPinRow(r) {
  return {
    id: r.id,
    teacherName: r.teacher_name || '',
    subject: r.subject,
    allowedClasses: r.allowed_classes || '*',
    resolvedClasses: resolveAllowedClasses(r.subject, r.allowed_classes),
    active: Boolean(r.active),
    updatedAt: r.updated_at,
  };
}

export async function listSubjectTeacherPins() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT id, teacher_name, subject, allowed_classes, active, updated_at
     FROM subject_teacher_pins
     ORDER BY subject, teacher_name, id`
  );
  return rows.map(mapPinRow);
}

export async function upsertSubjectTeacherPin({
  id,
  teacherName = '',
  subject,
  allowedClasses = '*',
  pin = '',
  active = true,
}) {
  const cleanSubject = String(subject || '').trim();
  if (!ALL_SUBJECTS.includes(cleanSubject)) {
    throw new Error('Select a valid school subject.');
  }
  const cleanName = String(teacherName || '').trim().slice(0, 120);
  const storedClasses = serializeAllowedClasses(cleanSubject, allowedClasses);
  const cleanPin = typeof pin === 'string' ? pin.trim() : '';

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);

  if (id && !cleanPin) {
    const updated = await sql.query(
      `UPDATE subject_teacher_pins
       SET teacher_name = $2,
           subject = $3,
           allowed_classes = $4,
           active = $5,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [String(id), cleanName, cleanSubject, storedClasses, Boolean(active)]
    );
    if (!updated.length) throw new Error('Subject teacher PIN record not found.');
    return updated[0].id;
  }

  if (cleanPin.length < 4 || cleanPin.length > 128) {
    throw new Error('Subject Teacher PIN must be at least 4 characters.');
  }

  const recordId = id ? String(id) : `spin-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const { salt, passwordHash } = await hashStaffPassword(cleanPin);

  await sql.query(
    `INSERT INTO subject_teacher_pins (
       id, teacher_name, subject, allowed_classes, pin_salt, pin_hash, active, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (id) DO UPDATE SET
       teacher_name = EXCLUDED.teacher_name,
       subject = EXCLUDED.subject,
       allowed_classes = EXCLUDED.allowed_classes,
       pin_salt = EXCLUDED.pin_salt,
       pin_hash = EXCLUDED.pin_hash,
       active = EXCLUDED.active,
       updated_at = NOW()`,
    [recordId, cleanName, cleanSubject, storedClasses, salt, passwordHash, Boolean(active)]
  );

  return recordId;
}

export async function deleteSubjectTeacherPin(id) {
  if (!id) return;
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  await sql.query('DELETE FROM subject_teacher_pins WHERE id = $1', [String(id)]);
}

export async function verifySubjectTeacherPin(subject, pin) {
  const cleanSubject = String(subject || '').trim();
  if (!ALL_SUBJECTS.includes(cleanSubject)) return null;
  if (typeof pin !== 'string' || pin.trim().length < 4 || pin.length > 128) return null;

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT id, teacher_name, subject, allowed_classes, pin_salt, pin_hash
     FROM subject_teacher_pins
     WHERE subject = $1 AND active = TRUE
     ORDER BY updated_at DESC`,
    [cleanSubject]
  );

  const trimmed = pin.trim();
  for (const row of rows) {
    const ok = await verifyPasswordHash(trimmed, {
      password_salt: row.pin_salt,
      password_hash: row.pin_hash,
    });
    if (ok) {
      return {
        id: row.id,
        teacherName: row.teacher_name || '',
        subject: row.subject,
        allowedClasses: resolveAllowedClasses(row.subject, row.allowed_classes),
      };
    }
  }
  return null;
}

export function createSubjectSessionCookie(teacherId, secure) {
  const secret = sessionSecret();
  if (!secret) throw new Error('STAFF_SESSION_SECRET is not configured');
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const idPart = Buffer.from(String(teacherId), 'utf8').toString('base64url');
  const payload = `${expiresAt}.${randomBytes(16).toString('base64url')}.${idPart}`;
  const value = `${payload}.${sign(payload, secret)}`;
  return `${SUBJECT_COOKIE}=${value}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function clearSubjectSessionCookie(secure) {
  return `${SUBJECT_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

function parseSubjectCookieId(request) {
  const secret = sessionSecret();
  if (!secret) return null;
  const token = request.cookies.get(SUBJECT_COOKIE)?.value;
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

export async function getActiveSubjectSession(request) {
  const teacherId = parseSubjectCookieId(request);
  if (!teacherId) return null;

  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT id, teacher_name, subject, allowed_classes, active
     FROM subject_teacher_pins
     WHERE id = $1`,
    [teacherId]
  );
  const row = rows[0];
  if (!row || !row.active || !ALL_SUBJECTS.includes(row.subject)) return null;
  return {
    id: row.id,
    teacherName: row.teacher_name || '',
    subject: row.subject,
    allowedClasses: resolveAllowedClasses(row.subject, row.allowed_classes),
  };
}

export async function fetchSubjectDeskData(teacher) {
  await ensureInitialized();
  const sql = getSql(false);
  const allowed = teacher.allowedClasses;

  const [cfgRows, studentRows, markRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      txn.query(
        `SELECT id, class_name, sort_order, seat, name, father
         FROM students
         WHERE class_name = ANY($1::text[])
         ORDER BY class_name, id`,
        [allowed]
      ),
      txn.query(
        `SELECT m.student_id, m.mark
         FROM marks m
         JOIN students s ON s.id = m.student_id
         WHERE m.subject = $1
           AND s.class_name = ANY($2::text[])`,
        [teacher.subject, allowed]
      ),
    ],
    { readOnly: true }
  );

  const c = cfgRows[0];
  const fallbackMax = Number(c?.max_marks) || DEF_CFG.max;
  const subjectMax = await getSubjectTotalMarks(teacher.subject, fallbackMax);
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: subjectMax,
        pass: PASS_PCT,
      }
    : { ...DEF_CFG, max: subjectMax, pass: PASS_PCT };

  const classRank = new Map(CLASSES.map((cls, idx) => [cls, idx]));
  const students = studentRows
    .map((r) => ({
      id: r.id,
      cls: r.class_name,
      sortOrder: Number(r.sort_order) || 0,
      seat: r.seat || '',
      name: r.name || '',
      father: r.father || '',
    }))
    .sort((a, b) => {
      const ca = classRank.get(a.cls) ?? 999;
      const cb = classRank.get(b.cls) ?? 999;
      if (ca !== cb) return ca - cb;
      return compareGrNo(a.seat, b.seat) || a.sortOrder - b.sortOrder;
    });

  const marks = {};
  for (const r of markRows) {
    marks[r.student_id] = r.mark;
  }

  return {
    teacher,
    cfg,
    students,
    marks,
    passMark: passMarkOf(subjectMax),
  };
}

function sanitizeMark(raw, max) {
  const t = String(raw ?? '').trim().toUpperCase();
  if (t === '') return '';
  if (t === 'A') return 'A';
  if (!/^\d+$/.test(t)) return null;
  const n = Math.min(max, Math.max(0, Math.floor(Number(t))));
  return String(n);
}

export async function saveSubjectTeacherMax(teacher, maxMarks) {
  return setSubjectTotalMarks(teacher.subject, maxMarks);
}

export async function saveSubjectTeacherMarks(teacher, upsertMarks = []) {
  if (!Array.isArray(upsertMarks) || upsertMarks.length === 0) return;

  await ensureInitialized();
  const sql = getSql(false);

  const cfgRows = await sql.query('SELECT max_marks FROM app_settings WHERE id = 1');
  const fallback = Number(cfgRows[0]?.max_marks) || DEF_CFG.max;
  const max = await getSubjectTotalMarks(teacher.subject, fallback);

  const candidateIds = Array.from(
    new Set(
      upsertMarks
        .map((m) => String(m?.studentId || '').trim())
        .filter(Boolean)
    )
  );
  if (!candidateIds.length) return;

  const allowedRows = await sql.query(
    `SELECT id FROM students
     WHERE id = ANY($1::text[])
       AND class_name = ANY($2::text[])`,
    [candidateIds, teacher.allowedClasses]
  );
  const allowedIdSet = new Set(allowedRows.map((r) => r.id));

  const toDelete = [];
  const toUpsert = [];

  for (const item of upsertMarks) {
    const sid = String(item?.studentId || '').trim();
    if (!allowedIdSet.has(sid)) continue;
    const clean = sanitizeMark(item?.mark, max);
    if (clean === null) continue;
    if (clean === '') {
      toDelete.push(sid);
    } else {
      toUpsert.push({ studentId: sid, mark: clean });
    }
  }

  if (!toDelete.length && !toUpsert.length) return;

  await sql.transaction((txn) => {
    const queries = [];
    if (toDelete.length) {
      queries.push(
        txn.query(
          'DELETE FROM marks WHERE subject = $1 AND student_id = ANY($2::text[])',
          [teacher.subject, toDelete]
        )
      );
    }
    for (let i = 0; i < toUpsert.length; i += 250) {
      const chunk = toUpsert.slice(i, i + 250);
      const vals = [];
      const ph = chunk.map((m, j) => {
        const b = j * 3;
        vals.push(m.studentId, teacher.subject, m.mark);
        return `($${b + 1}, $${b + 2}, $${b + 3}, NOW())`;
      });
      queries.push(
        txn.query(
          `INSERT INTO marks (student_id, subject, mark, updated_at)
           VALUES ${ph.join(', ')}
           ON CONFLICT (student_id, subject) DO UPDATE
             SET mark = EXCLUDED.mark,
                 updated_at = NOW()`,
          vals
        )
      );
    }
    return queries;
  });
}
