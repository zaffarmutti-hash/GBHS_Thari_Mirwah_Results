import { DEF_CFG, ensureInitialized, getSql } from './db.js';
import { verifyDocToken } from './doc-verify.js';
import { ALL_SUBJECTS, CLASSES, subjectsFor } from './subjects.js';

export const CLASS_LEVELS = ['VI', 'VII', 'VIII', 'IX', 'X'];
export const JUNIOR_LEVELS = ['VI', 'VII', 'VIII'];
export const JUNIOR_CLASSES = CLASSES.filter((c) => JUNIOR_LEVELS.includes(levelOfClass(c)));

export function levelOfClass(cls) {
  return String(cls || '').trim().split('-')[0].toUpperCase();
}

export function subjectsForLevel(level) {
  const lv = String(level || '').trim().toUpperCase();
  if (!CLASS_LEVELS.includes(lv)) return [];
  return subjectsFor(`${lv}-A`);
}

export function todayPakistanIso() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatExamDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'As notified';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
  }
  return s;
}

let examSlipsSchemaPromise = null;

export async function ensureExamSlipsSchema() {
  if (!examSlipsSchemaPromise) {
    examSlipsSchemaPromise = (async () => {
      const sql = getSql(true);
      await sql.query(`
        CREATE TABLE IF NOT EXISTS exam_timetable (
          class_level TEXT NOT NULL,
          subject TEXT NOT NULL,
          sort_order SMALLINT NOT NULL DEFAULT 0,
          exam_date TEXT NOT NULL DEFAULT '',
          exam_time TEXT NOT NULL DEFAULT '09:00 AM - 12:00 PM',
          room TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (class_level, subject)
        )
      `);
      await sql.query(`
        CREATE TABLE IF NOT EXISTS exam_attendance (
          student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
          subject TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'P' CHECK (status IN ('P', 'A')),
          scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          scanned_by TEXT NOT NULL DEFAULT '',
          method TEXT NOT NULL DEFAULT 'qr',
          PRIMARY KEY (student_id, subject)
        )
      `);
      await sql.query(`
        CREATE INDEX IF NOT EXISTS idx_exam_attendance_subject
          ON exam_attendance (subject, status)
      `);
    })().catch((err) => {
      examSlipsSchemaPromise = null;
      throw err;
    });
  }
  return examSlipsSchemaPromise;
}

export async function fetchTimetable() {
  await ensureInitialized();
  await ensureExamSlipsSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    `SELECT class_level, subject, sort_order, exam_date, exam_time, room
     FROM exam_timetable
     ORDER BY class_level, sort_order, subject`
  );

  const byKey = new Map();
  for (const r of rows) {
    byKey.set(`${r.class_level}::${r.subject}`, r);
  }

  const timetable = {};
  for (const lv of CLASS_LEVELS) {
    const subs = subjectsForLevel(lv);
    timetable[lv] = subs
      .map((sub, idx) => {
        const found = byKey.get(`${lv}::${sub}`);
        return {
          classLevel: lv,
          subject: sub,
          sortOrder: found ? Number(found.sort_order) || idx + 1 : idx + 1,
          examDate: found?.exam_date || '',
          examTime: found?.exam_time || '09:00 AM - 12:00 PM',
          room: found?.room || '',
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return timetable;
}

export async function saveTimetable(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return fetchTimetable();
  await ensureInitialized();
  await ensureExamSlipsSchema();

  const validRows = [];
  for (const item of entries) {
    const lv = String(item?.classLevel || '').trim().toUpperCase();
    const sub = String(item?.subject || '').trim();
    if (!CLASS_LEVELS.includes(lv)) continue;
    const allowedSubs = subjectsForLevel(lv);
    if (!allowedSubs.includes(sub)) continue;
    validRows.push({
      classLevel: lv,
      subject: sub,
      sortOrder: Number.isFinite(Number(item?.sortOrder))
        ? Math.max(0, Math.min(99, Math.floor(Number(item.sortOrder))))
        : allowedSubs.indexOf(sub) + 1,
      examDate: String(item?.examDate ?? '').trim().slice(0, 40),
      examTime: String(item?.examTime ?? '09:00 AM - 12:00 PM').trim().slice(0, 60),
      room: String(item?.room ?? '').trim().slice(0, 60),
    });
  }

  if (validRows.length > 0) {
    const sql = getSql(false);
    const vals = [];
    const ph = validRows.map((r, i) => {
      const b = i * 6;
      vals.push(r.classLevel, r.subject, r.sortOrder, r.examDate, r.examTime, r.room);
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, NOW())`;
    });
    await sql.query(
      `INSERT INTO exam_timetable (class_level, subject, sort_order, exam_date, exam_time, room, updated_at)
       VALUES ${ph.join(', ')}
       ON CONFLICT (class_level, subject) DO UPDATE SET
         sort_order = EXCLUDED.sort_order,
         exam_date = EXCLUDED.exam_date,
         exam_time = EXCLUDED.exam_time,
         room = EXCLUDED.room,
         updated_at = NOW()`,
      vals
    );
  }

  return fetchTimetable();
}

export function extractRawToken(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  try {
    if (text.startsWith('http://') || text.startsWith('https://') || text.includes('?t=') || text.includes('?scan=')) {
      const u = new URL(text.startsWith('http') ? text : `https://gbhs.local${text.startsWith('/') ? '' : '/'}${text}`);
      const t = u.searchParams.get('t') || u.searchParams.get('scan');
      if (t) return t.trim();
    }
  } catch {}
  const match = text.match(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/);
  return match ? match[0] : text;
}

export function parseSlipQrToken(rawInput) {
  const token = extractRawToken(rawInput);
  const payload = verifyDocToken(token);
  if (!payload || payload.k !== 'slip' || !payload.id) {
    return null;
  }
  return {
    token,
    studentId: String(payload.id),
    cls: String(payload.c || ''),
    seat: String(payload.s || ''),
    subject: payload.sub ? String(payload.sub) : '',
    issued: String(payload.d || ''),
  };
}

function buildStudentSchedule({ cls, timetableMap, attendanceMap, todayIso }) {
  const lv = levelOfClass(cls);
  const subs = subjectsFor(cls);
  const levelRows = Array.isArray(timetableMap?.[lv]) ? timetableMap[lv] : [];
  const bySub = new Map(levelRows.map((r) => [r.subject, r]));

  const schedule = subs
    .map((sub, idx) => {
      const found = bySub.get(sub);
      const examDate = found?.examDate || '';
      const att = attendanceMap?.[sub] || null;
      return {
        subject: sub,
        sortOrder: found ? Number(found.sortOrder) || idx + 1 : idx + 1,
        examDate,
        examDateFormatted: formatExamDate(examDate),
        examTime: found?.examTime || '09:00 AM - 12:00 PM',
        room: found?.room || '',
        isToday: Boolean(examDate && examDate === todayIso),
        attendance: att,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const todayUnmarked = schedule.find((s) => s.isToday && s.attendance?.status !== 'P');
  const todayAny = schedule.find((s) => s.isToday);
  const upcomingUnmarked = schedule
    .filter((s) => s.examDate && s.examDate >= todayIso && s.attendance?.status !== 'P')
    .sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
  const firstUnmarked = schedule.find((s) => s.attendance?.status !== 'P');

  const suggestedSubject =
    todayUnmarked?.subject ||
    todayAny?.subject ||
    upcomingUnmarked?.subject ||
    firstUnmarked?.subject ||
    schedule[0]?.subject ||
    '';

  return { schedule, suggestedSubject };
}

export async function inspectExamSlipQr({ rawInput, allowedClasses = null }) {
  const parsed = parseSlipQrToken(rawInput);
  if (!parsed) {
    const err = new Error('This QR code is not a valid GBHS Examination Admit Slip.');
    err.code = 'INVALID_QR';
    throw err;
  }

  await ensureInitialized();
  await ensureExamSlipsSchema();
  const [timetableMap, stuRows, attRows] = await Promise.all([
    fetchTimetable(),
    getSql(false).query('SELECT id, class_name, seat, name, father FROM students WHERE id = $1', [
      parsed.studentId,
    ]),
    getSql(false).query(
      'SELECT subject, status, scanned_at, scanned_by, method FROM exam_attendance WHERE student_id = $1',
      [parsed.studentId]
    ),
  ]);

  const student = stuRows[0];
  if (!student) {
    const err = new Error('Student on this Exam Slip was not found in the active examination roster.');
    err.code = 'NOT_FOUND';
    throw err;
  }

  if (Array.isArray(allowedClasses) && !allowedClasses.includes(student.class_name)) {
    const err = new Error(`Your account is not assigned to class ${student.class_name}.`);
    err.code = 'FORBIDDEN_CLASS';
    throw err;
  }

  const attendanceMap = {};
  for (const r of attRows) {
    attendanceMap[r.subject] = {
      status: r.status,
      scannedAt: r.scanned_at,
      scannedBy: r.scanned_by || '',
      method: r.method || 'qr',
    };
  }

  const todayIso = todayPakistanIso();
  const { schedule, suggestedSubject } = buildStudentSchedule({
    cls: student.class_name,
    timetableMap,
    attendanceMap,
    todayIso,
  });

  return {
    token: parsed.token,
    legacySubject: parsed.subject || '',
    todayIso,
    student: {
      studentId: student.id,
      cls: student.class_name,
      seat: student.seat || '',
      name: student.name || '',
      father: student.father || '',
    },
    schedule,
    suggestedSubject:
      parsed.subject && subjectsFor(student.class_name).includes(parsed.subject)
        ? parsed.subject
        : suggestedSubject,
  };
}

export async function scanExamSlipQr({
  rawInput,
  actorLabel = 'Office Staff',
  subject = '',
  expectedSubject = '',
  allowedClasses = null,
}) {
  const parsed = parseSlipQrToken(rawInput);
  if (!parsed) {
    const err = new Error('This QR code is not a valid GBHS Examination Admit Slip.');
    err.code = 'INVALID_QR';
    throw err;
  }

  const requestedSubject = String(subject || expectedSubject || '').trim();

  // Backward-compat: if a legacy per-subject QR had a subject baked in and an invigilator locked another subject
  if (parsed.subject && requestedSubject && parsed.subject !== requestedSubject) {
    const err = new Error(
      `Wrong subject QR: scanned ${parsed.subject}, expected ${requestedSubject}.`
    );
    err.code = 'WRONG_SUBJECT';
    err.scannedSubject = parsed.subject;
    err.expectedSubject = requestedSubject;
    throw err;
  }

  const targetSubject = requestedSubject || parsed.subject;
  if (!targetSubject) {
    const inspected = await inspectExamSlipQr({ rawInput, allowedClasses });
    return {
      needsSubject: true,
      ...inspected,
    };
  }

  await ensureInitialized();
  await ensureExamSlipsSchema();
  const sql = getSql(false);

  const stuRows = await sql.query(
    'SELECT id, class_name, seat, name, father FROM students WHERE id = $1',
    [parsed.studentId]
  );
  const student = stuRows[0];
  if (!student) {
    const err = new Error('Student on this Exam Slip was not found in the active examination roster.');
    err.code = 'NOT_FOUND';
    throw err;
  }

  const validSubs = subjectsFor(student.class_name);
  if (!validSubs.includes(targetSubject)) {
    const err = new Error(`${targetSubject} is not an examination subject for class ${student.class_name}.`);
    err.code = 'INVALID_SUBJECT';
    throw err;
  }

  if (Array.isArray(allowedClasses) && !allowedClasses.includes(student.class_name)) {
    const err = new Error(`Your account is not assigned to class ${student.class_name}.`);
    err.code = 'FORBIDDEN_CLASS';
    throw err;
  }

  const existingRows = await sql.query(
    `SELECT status, scanned_at, scanned_by, method
     FROM exam_attendance
     WHERE student_id = $1 AND subject = $2`,
    [student.id, targetSubject]
  );
  const existing = existingRows[0];

  if (existing && existing.status === 'P') {
    return {
      needsSubject: false,
      alreadyMarked: true,
      record: {
        studentId: student.id,
        cls: student.class_name,
        seat: student.seat || '',
        name: student.name || '',
        father: student.father || '',
        subject: targetSubject,
        status: 'P',
        scannedAt: existing.scanned_at,
        scannedBy: existing.scanned_by || actorLabel,
        method: existing.method || 'qr',
      },
    };
  }

  const savedRows = await sql.query(
    `INSERT INTO exam_attendance (student_id, subject, status, scanned_at, scanned_by, method)
     VALUES ($1, $2, 'P', NOW(), $3, 'qr')
     ON CONFLICT (student_id, subject) DO UPDATE SET
       status = 'P',
       scanned_at = NOW(),
       scanned_by = EXCLUDED.scanned_by,
       method = 'qr'
     RETURNING scanned_at`,
    [student.id, targetSubject, String(actorLabel || 'Staff').slice(0, 120)]
  );

  return {
    needsSubject: false,
    alreadyMarked: false,
    record: {
      studentId: student.id,
      cls: student.class_name,
      seat: student.seat || '',
      name: student.name || '',
      father: student.father || '',
      subject: targetSubject,
      status: 'P',
      scannedAt: savedRows[0]?.scanned_at || new Date().toISOString(),
      scannedBy: actorLabel,
      method: 'qr',
    },
  };
}

export async function fetchExamAttendance({ classes = CLASSES, subject = '' } = {}) {
  await ensureInitialized();
  await ensureExamSlipsSchema();
  const sql = getSql(false);

  const cleanClasses = (Array.isArray(classes) ? classes : CLASSES).filter((c) => CLASSES.includes(c));
  const targetClasses = cleanClasses.length ? cleanClasses : CLASSES;
  const cleanSub = String(subject || '').trim();

  const [cfgRows, stuRows, attRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      txn.query(
        `SELECT id, class_name, sort_order, seat, name, father
         FROM students
         WHERE class_name = ANY($1::text[])
         ORDER BY sort_order, id`,
        [targetClasses]
      ),
      cleanSub
        ? txn.query(
            `SELECT a.student_id, a.subject, a.status, a.scanned_at, a.scanned_by, a.method
             FROM exam_attendance a
             JOIN students s ON s.id = a.student_id
             WHERE s.class_name = ANY($1::text[])
               AND a.subject = $2`,
            [targetClasses, cleanSub]
          )
        : txn.query(
            `SELECT a.student_id, a.subject, a.status, a.scanned_at, a.scanned_by, a.method
             FROM exam_attendance a
             JOIN students s ON s.id = a.student_id
             WHERE s.class_name = ANY($1::text[])`,
            [targetClasses]
          ),
    ],
    { readOnly: true }
  );

  const c = cfgRows[0];
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: Number(c.max_marks) || 100,
        pass: Number(c.pass_pct) || 33,
      }
    : { ...DEF_CFG };

  const classRank = new Map(CLASSES.map((cls, idx) => [cls, idx]));
  const students = stuRows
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
      return a.sortOrder - b.sortOrder;
    });

  const attendance = {};
  for (const r of attRows) {
    if (!attendance[r.student_id]) attendance[r.student_id] = {};
    attendance[r.student_id][r.subject] = {
      status: r.status,
      scannedAt: r.scanned_at,
      scannedBy: r.scanned_by || '',
      method: r.method || 'qr',
    };
  }

  return { cfg, classes: targetClasses, students, attendance };
}

export async function updateExamAttendanceEntries({
  entries = [],
  actorLabel = 'Office Staff',
  allowedSubjects = null,
  allowedClasses = null,
}) {
  if (!Array.isArray(entries) || entries.length === 0) return;

  await ensureInitialized();
  await ensureExamSlipsSchema();
  const sql = getSql(false);

  const candidateIds = Array.from(
    new Set(entries.map((e) => String(e?.studentId || '').trim()).filter(Boolean))
  );
  if (!candidateIds.length) return;

  const stuRows = await sql.query(
    'SELECT id, class_name FROM students WHERE id = ANY($1::text[])',
    [candidateIds]
  );
  const stuClassMap = new Map(stuRows.map((r) => [r.id, r.class_name]));

  const toDelete = [];
  const toUpsert = [];

  for (const item of entries) {
    const sid = String(item?.studentId || '').trim();
    const sub = String(item?.subject || '').trim();
    const st = String(item?.status ?? '').trim().toUpperCase();
    const cls = stuClassMap.get(sid);
    if (!cls) continue;
    if (Array.isArray(allowedClasses) && !allowedClasses.includes(cls)) continue;
    if (Array.isArray(allowedSubjects) && !allowedSubjects.includes(sub)) continue;
    if (!ALL_SUBJECTS.includes(sub) || !subjectsFor(cls).includes(sub)) continue;

    if (st === '') {
      toDelete.push([sid, sub]);
    } else if (st === 'P' || st === 'A') {
      toUpsert.push({ studentId: sid, subject: sub, status: st });
    }
  }

  if (!toDelete.length && !toUpsert.length) return;

  await sql.transaction((txn) => {
    const queries = [];
    for (const [sid, sub] of toDelete) {
      queries.push(
        txn.query('DELETE FROM exam_attendance WHERE student_id = $1 AND subject = $2', [sid, sub])
      );
    }
    for (let i = 0; i < toUpsert.length; i += 200) {
      const chunk = toUpsert.slice(i, i + 200);
      const vals = [];
      const ph = chunk.map((r, j) => {
        const b = j * 4;
        vals.push(r.studentId, r.subject, r.status, String(actorLabel || 'Staff').slice(0, 120));
        return `($${b + 1}, $${b + 2}, $${b + 3}, NOW(), $${b + 4}, 'manual')`;
      });
      queries.push(
        txn.query(
          `INSERT INTO exam_attendance (student_id, subject, status, scanned_at, scanned_by, method)
           VALUES ${ph.join(', ')}
           ON CONFLICT (student_id, subject) DO UPDATE SET
             status = EXCLUDED.status,
             scanned_at = NOW(),
             scanned_by = EXCLUDED.scanned_by,
             method = 'manual'`,
          vals
        )
      );
    }
    return queries;
  });
}

export async function fetchExamSlipStudents({ classes = [], studentIds = [] } = {}) {
  await ensureInitialized();
  const timetable = await fetchTimetable();
  const sql = getSql(false);

  const cleanClasses = (Array.isArray(classes) ? classes : []).filter((c) => CLASSES.includes(c));
  const cleanIds = (Array.isArray(studentIds) ? studentIds : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean);

  const [cfgRows, stuRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      cleanIds.length
        ? txn.query(
            `SELECT id, class_name, sort_order, seat, name, father
             FROM students
             WHERE id = ANY($1::text[])
             ORDER BY sort_order, id`,
            [cleanIds]
          )
        : txn.query(
            `SELECT id, class_name, sort_order, seat, name, father
             FROM students
             WHERE class_name = ANY($1::text[])
             ORDER BY sort_order, id`,
            [cleanClasses.length ? cleanClasses : JUNIOR_CLASSES]
          ),
    ],
    { readOnly: true }
  );

  const c = cfgRows[0];
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: Number(c.max_marks) || 100,
        pass: Number(c.pass_pct) || 33,
      }
    : { ...DEF_CFG };

  const classRank = new Map(CLASSES.map((cls, idx) => [cls, idx]));
  const students = stuRows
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
      return a.sortOrder - b.sortOrder;
    });

  return { cfg, timetable, students };
}

export async function lookupSlipVerification(payload) {
  await ensureInitialized();
  await ensureExamSlipsSchema();
  const sql = getSql(false);

  const [timetableMap, [cfgRows, stuRows, attRows]] = await Promise.all([
    fetchTimetable(),
    sql.transaction(
      (txn) => [
        txn.query('SELECT school, exam FROM app_settings WHERE id = 1'),
        txn.query('SELECT id, class_name, seat, name, father FROM students WHERE id = $1', [
          String(payload.id || ''),
        ]),
        txn.query(
          'SELECT subject, status, scanned_at, scanned_by, method FROM exam_attendance WHERE student_id = $1',
          [String(payload.id || '')]
        ),
      ],
      { readOnly: true }
    ),
  ]);

  const student = stuRows[0];
  if (!student) return null;

  const attendanceMap = {};
  for (const r of attRows) {
    attendanceMap[r.subject] = {
      status: r.status,
      scannedAt: r.scanned_at,
      scannedBy: r.scanned_by || '',
      method: r.method || 'qr',
    };
  }

  const todayIso = todayPakistanIso();
  const { schedule, suggestedSubject } = buildStudentSchedule({
    cls: student.class_name,
    timetableMap,
    attendanceMap,
    todayIso,
  });

  const legacySub = payload.sub && subjectsFor(student.class_name).includes(String(payload.sub))
    ? String(payload.sub)
    : '';

  return {
    exam: cfgRows[0]?.exam || DEF_CFG.exam,
    todayIso,
    student: {
      id: student.id,
      cls: student.class_name,
      seat: student.seat || '',
      name: student.name || '',
      father: student.father || '',
    },
    legacySubject: legacySub,
    schedule,
    suggestedSubject: legacySub || suggestedSubject,
  };
}
