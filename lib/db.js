import { neon } from '@neondatabase/serverless';
import seed from './seed.js';
import { ALL_SUBJECTS, CLASSES } from './subjects.js';
import {
  PASS_PCT,
  applyClassRanks,
  clampTotalMarks,
  compareGrNo,
  computeStudentResult,
  examLimits,
  passMarkOf,
} from './results.js';
import { subjectsFor } from './subjects.js';

export const DEF_CFG = {
  school: 'Government Boys High School, Thari Mirwah',
  exam: 'Mid Term Examination 2026-27',
  max: 100,
  pass: PASS_PCT,
};

const SEAT_ORDER_SQL = `
  NULLIF(regexp_replace(COALESCE(seat, ''), '[^0-9]', '', 'g'), '')::bigint NULLS LAST,
  seat,
  id
`;

function cleanEnvUrl(raw) {
  return (raw || '').trim().replace(/^['"]|['"]$/g, '');
}

export function hasDbUrl() {
  return Boolean(
    cleanEnvUrl(
      process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL
    )
  );
}

export function getSql(direct = false) {
  const pooled = cleanEnvUrl(
    process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL
  );
  const unpooled = cleanEnvUrl(
    process.env.DATABASE_URL_UNPOOLED ||
      process.env.POSTGRES_URL_NON_POOLING ||
      process.env.NEON_DATABASE_URL_UNPOOLED ||
      pooled
  );
  const url = direct ? unpooled.replace('-pooler.', '.') : pooled;
  if (!url) {
    const err = new Error('DATABASE_URL is not set in Environment Variables');
    err.code = 'NO_DB_URL';
    throw err;
  }
  return neon(url);
}

let subjectSettingsPromise = null;

export async function ensureSubjectSettingsTable() {
  if (!subjectSettingsPromise) {
    subjectSettingsPromise = (async () => {
      const sql = getSql(false);
      await sql.query(`
        CREATE TABLE IF NOT EXISTS subject_settings (
          subject TEXT PRIMARY KEY,
          max_marks SMALLINT NOT NULL DEFAULT 100,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    })().catch((err) => {
      subjectSettingsPromise = null;
      throw err;
    });
  }
  return subjectSettingsPromise;
}

export async function getSubjectMaxMap() {
  await ensureInitialized();
  await ensureSubjectSettingsTable();
  const sql = getSql(false);
  const rows = await sql.query('SELECT subject, max_marks FROM subject_settings');
  const map = {};
  for (const r of rows) {
    if (ALL_SUBJECTS.includes(r.subject)) {
      map[r.subject] = clampTotalMarks(r.max_marks);
    }
  }
  return map;
}

export async function getSubjectTotalMarks(subject, fallback = DEF_CFG.max) {
  await ensureInitialized();
  await ensureSubjectSettingsTable();
  const clean = String(subject || '').trim();
  if (!ALL_SUBJECTS.includes(clean)) return clampTotalMarks(fallback);
  const sql = getSql(false);
  const rows = await sql.query(
    'SELECT max_marks FROM subject_settings WHERE subject = $1',
    [clean]
  );
  if (rows[0]) return clampTotalMarks(rows[0].max_marks);
  return clampTotalMarks(fallback);
}

export async function setSubjectTotalMarks(subject, maxMarks) {
  const clean = String(subject || '').trim();
  if (!ALL_SUBJECTS.includes(clean)) {
    throw new Error('Select a valid school subject.');
  }
  const max = clampTotalMarks(maxMarks);
  await ensureInitialized();
  await ensureSubjectSettingsTable();
  const sql = getSql(false);
  await sql.query(
    `INSERT INTO subject_settings (subject, max_marks, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (subject) DO UPDATE SET
       max_marks = EXCLUDED.max_marks,
       updated_at = NOW()`,
    [clean, max]
  );
  return max;
}

let initPromise = null;

export async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const sql = getSql(false);
      try {
        const [{ count }] = await sql.query('SELECT COUNT(*)::int AS count FROM students');
        if (count > 0) return;
      } catch {
        // Table may not exist yet on a newly created branch; apply schema via direct connection
        const directSql = getSql(true);
        await directSql.query(`
          CREATE TABLE IF NOT EXISTS app_settings (
            id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
            school TEXT NOT NULL DEFAULT 'Government Boys High School, Thari Mirwah',
            exam TEXT NOT NULL DEFAULT 'Mid Term Examination 2026-27',
            max_marks SMALLINT NOT NULL DEFAULT 100,
            pass_pct SMALLINT NOT NULL DEFAULT 33,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await directSql.query(`
          CREATE TABLE IF NOT EXISTS students (
            id TEXT PRIMARY KEY,
            class_name TEXT NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            seat TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL DEFAULT '',
            father TEXT NOT NULL DEFAULT '' ,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await directSql.query(`
          CREATE INDEX IF NOT EXISTS idx_students_class_order
            ON students (class_name, sort_order, id)
        `);
        await directSql.query(`
          CREATE TABLE IF NOT EXISTS marks (
            student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            subject TEXT NOT NULL,
            mark TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (student_id, subject)
          )
        `);
        await directSql.query(`
          CREATE TABLE IF NOT EXISTS inquiries (
            id BIGSERIAL PRIMARY KEY,
            name TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            class_interest TEXT NOT NULL DEFAULT '',
            message TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
      }

      const { ensureOfficeSchema } = await import('./office.js');
      await ensureOfficeSchema();
      await ensureSubjectSettingsTable();

      // Seed default settings and initial roster if students table is empty
      const [{ count }] = await sql.query('SELECT COUNT(*)::int AS count FROM students');
      if (count === 0) {
        const rows = [];
        for (const [cls, list] of Object.entries(seed)) {
          list.forEach((stu, idx) => {
            rows.push({
              id: `${cls}-${idx}`,
              cls,
              sortOrder: idx,
              seat: stu.seat || '',
              name: stu.name || '',
              father: stu.father || '',
            });
          });
        }
        await sql.transaction((txn) => {
          const queries = [
            txn.query(
              `INSERT INTO app_settings (id, school, exam, max_marks, pass_pct)
               VALUES (1, $1, $2, $3, $4)
               ON CONFLICT (id) DO NOTHING`,
              [DEF_CFG.school, DEF_CFG.exam, DEF_CFG.max, DEF_CFG.pass]
            ),
          ];
          for (let i = 0; i < rows.length; i += 500) {
            const chunk = rows.slice(i, i + 500);
            const vals = [];
            const ph = chunk.map((r, j) => {
              const b = j * 6;
              vals.push(r.id, r.cls, r.sortOrder, r.seat, r.name, r.father);
              return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6})`;
            });
            queries.push(
              txn.query(
                `INSERT INTO students (id, class_name, sort_order, seat, name, father)
                 VALUES ${ph.join(', ')}
                 ON CONFLICT (id) DO NOTHING`,
                vals
              )
            );
          }
          return queries;
        });
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function fetchFullState() {
  await ensureInitialized();
  const sql = getSql(false);

  const [cfgRows, stuRows, markRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      txn.query(
        `SELECT id, class_name, seat, name, father FROM students
         ORDER BY class_name, ${SEAT_ORDER_SQL}`
      ),
      txn.query(
        `SELECT s.class_name, m.student_id, m.subject, m.mark
         FROM marks m
         JOIN students s ON s.id = m.student_id`
      ),
    ],
    { readOnly: true }
  );

  const students = Object.fromEntries(CLASSES.map((c) => [c, []]));
  for (const r of stuRows) {
    if (!students[r.class_name]) students[r.class_name] = [];
    students[r.class_name].push({
      id: r.id,
      seat: r.seat,
      name: r.name,
      father: r.father,
    });
  }
  for (const list of Object.values(students)) {
    list.sort((a, b) => compareGrNo(a.seat, b.seat));
  }

  const marks = {};
  for (const r of markRows) {
    if (!marks[r.class_name]) marks[r.class_name] = {};
    if (!marks[r.class_name][r.student_id]) marks[r.class_name][r.student_id] = {};
    marks[r.class_name][r.student_id][r.subject] = r.mark;
  }

  const c = cfgRows[0];
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: Number(c.max_marks) || 100,
        pass: PASS_PCT,
      }
    : { ...DEF_CFG };

  const subjectMaxMap = await getSubjectMaxMap();

  return {
    db: { students, marks },
    cfg,
    subjectMaxMap,
    meta: { studentCount: stuRows.length, markCount: markRows.length },
  };
}

export async function applyPatch(patch = {}) {
  await ensureInitialized();
  const sql = getSql(false);

  const {
    cfg,
    deleteStudents = [],
    upsertStudents = [],
    clearClassMarks = [],
    upsertMarks = [],
    subjectMax = null,
  } = patch;

  if (subjectMax?.subject) {
    await setSubjectTotalMarks(subjectMax.subject, subjectMax.max);
  }

  const hasWork =
    cfg ||
    deleteStudents.length > 0 ||
    upsertStudents.length > 0 ||
    clearClassMarks.length > 0 ||
    upsertMarks.length > 0;

  if (!hasWork) return;

  await sql.transaction((txn) => {
    const queries = [];

    if (cfg) {
      const maxVal = clampTotalMarks(cfg.max);
      queries.push(
        txn.query(
          `INSERT INTO app_settings (id, school, exam, max_marks, pass_pct, updated_at)
           VALUES (1, $1, $2, $3, $4, NOW())
           ON CONFLICT (id) DO UPDATE SET
             school = EXCLUDED.school,
             exam = EXCLUDED.exam,
             max_marks = EXCLUDED.max_marks,
             pass_pct = EXCLUDED.pass_pct,
             updated_at = NOW()`,
          [String(cfg.school ?? DEF_CFG.school), String(cfg.exam ?? DEF_CFG.exam), maxVal, PASS_PCT]
        )
      );
    }

    if (deleteStudents.length > 0) {
      queries.push(
        txn.query('DELETE FROM students WHERE id = ANY($1::text[])', [deleteStudents])
      );
    }

    if (upsertStudents.length > 0) {
      for (let i = 0; i < upsertStudents.length; i += 500) {
        const chunk = upsertStudents.slice(i, i + 500);
        const vals = [];
        const ph = chunk.map((s, j) => {
          const b = j * 6;
          vals.push(
            String(s.id),
            String(s.cls),
            Number.isFinite(Number(s.sortOrder)) ? Number(s.sortOrder) : 0,
            String(s.seat ?? ''),
            String(s.name ?? ''),
            String(s.father ?? '')
          );
          return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, NOW())`;
        });
        queries.push(
          txn.query(
            `INSERT INTO students (id, class_name, sort_order, seat, name, father, updated_at)
             VALUES ${ph.join(', ')}
             ON CONFLICT (id) DO UPDATE SET
               class_name = EXCLUDED.class_name,
               sort_order = EXCLUDED.sort_order,
               seat = EXCLUDED.seat,
               name = EXCLUDED.name,
               father = EXCLUDED.father,
               updated_at = NOW()`,
            vals
          )
        );
      }
    }

    if (clearClassMarks.length > 0) {
      queries.push(
        txn.query(
          `DELETE FROM marks
           WHERE student_id IN (SELECT id FROM students WHERE class_name = ANY($1::text[]))`,
          [clearClassMarks]
        )
      );
    }

    if (upsertMarks.length > 0) {
      const toSet = upsertMarks.filter((m) => m.mark !== '' && m.mark !== null && m.mark !== undefined);
      const toDel = upsertMarks.filter((m) => m.mark === '' || m.mark === null || m.mark === undefined);

      for (let i = 0; i < toSet.length; i += 500) {
        const chunk = toSet.slice(i, i + 500);
        const vals = [];
        const ph = chunk.map((m, j) => {
          const b = j * 3;
          vals.push(String(m.studentId), String(m.subject), String(m.mark));
          return `($${b + 1}, $${b + 2}, $${b + 3})`;
        });
        queries.push(
          txn.query(
            `INSERT INTO marks (student_id, subject, mark, updated_at)
             SELECT v.student_id, v.subject, v.mark, NOW()
             FROM (VALUES ${ph.join(', ')}) AS v(student_id, subject, mark)
             WHERE EXISTS (SELECT 1 FROM students s WHERE s.id = v.student_id)
             ON CONFLICT (student_id, subject) DO UPDATE SET
               mark = EXCLUDED.mark,
               updated_at = NOW()`,
            vals
          )
        );
      }

      for (let i = 0; i < toDel.length; i += 500) {
        const chunk = toDel.slice(i, i + 500);
        const vals = [];
        const ph = chunk.map((m, j) => {
          const b = j * 2;
          vals.push(String(m.studentId), String(m.subject));
          return `($${b + 1}, $${b + 2})`;
        });
        queries.push(
          txn.query(`DELETE FROM marks WHERE (student_id, subject) IN (${ph.join(', ')})`, vals)
        );
      }
    }

    return queries;
  });
}

export async function replaceFullState({ db, cfg }) {
  await ensureInitialized();
  const sql = getSql(false);

  const studentRows = [];
  for (const [cls, list] of Object.entries(db?.students || {})) {
    if (!Array.isArray(list)) continue;
    list.forEach((s, idx) => {
      studentRows.push({
        id: String(s.id || `${cls}-${idx}`),
        cls: String(cls),
        sortOrder: idx,
        seat: String(s.seat ?? ''),
        name: String(s.name ?? ''),
        father: String(s.father ?? ''),
      });
    });
  }

  const validIds = new Set(studentRows.map((s) => s.id));
  const markRows = [];
  for (const clsMarks of Object.values(db?.marks || {})) {
    if (!clsMarks || typeof clsMarks !== 'object') continue;
    for (const [studentId, subMap] of Object.entries(clsMarks)) {
      if (!validIds.has(studentId) || !subMap || typeof subMap !== 'object') continue;
      for (const [subject, mark] of Object.entries(subMap)) {
        if (mark !== '' && mark !== null && mark !== undefined) {
          markRows.push({ studentId, subject: String(subject), mark: String(mark) });
        }
      }
    }
  }

  const mergedCfg = { ...DEF_CFG, ...(cfg || {}), pass: PASS_PCT };
  const maxVal = clampTotalMarks(mergedCfg.max);

  await sql.transaction((txn) => {
    const queries = [
      txn.query(
        `INSERT INTO app_settings (id, school, exam, max_marks, pass_pct, updated_at)
         VALUES (1, $1, $2, $3, $4, NOW())
         ON CONFLICT (id) DO UPDATE SET
           school = EXCLUDED.school,
           exam = EXCLUDED.exam,
           max_marks = EXCLUDED.max_marks,
           pass_pct = EXCLUDED.pass_pct,
           updated_at = NOW()`,
        [String(mergedCfg.school), String(mergedCfg.exam), maxVal, PASS_PCT]
      ),
      txn.query('DELETE FROM marks'),
      txn.query('DELETE FROM students'),
    ];

    for (let i = 0; i < studentRows.length; i += 500) {
      const chunk = studentRows.slice(i, i + 500);
      const vals = [];
      const ph = chunk.map((s, j) => {
        const b = j * 6;
        vals.push(s.id, s.cls, s.sortOrder, s.seat, s.name, s.father);
        return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, NOW())`;
      });
      queries.push(
        txn.query(
          `INSERT INTO students (id, class_name, sort_order, seat, name, father, updated_at)
           VALUES ${ph.join(', ')}`,
          vals
        )
      );
    }

    for (let i = 0; i < markRows.length; i += 500) {
      const chunk = markRows.slice(i, i + 500);
      const vals = [];
      const ph = chunk.map((m, j) => {
        const b = j * 3;
        vals.push(m.studentId, m.subject, m.mark);
        return `($${b + 1}, $${b + 2}, $${b + 3}, NOW())`;
      });
      queries.push(
        txn.query(
          `INSERT INTO marks (student_id, subject, mark, updated_at)
           VALUES ${ph.join(', ')}`,
          vals
        )
      );
    }

    return queries;
  });
}

export async function fetchStudentResult({ cls, seat }) {
  await ensureInitialized();
  const sql = getSql(false);
  const className = String(cls || '').trim();
  const seatNo = String(seat || '').trim();
  if (!className || !seatNo) return null;

  const [cfgRows, stuRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      txn.query(
        `SELECT id, class_name, seat, name, father
         FROM students
         WHERE class_name = $1
           AND TRIM(seat) <> ''
           AND (
             LOWER(TRIM(seat)) = LOWER($2)
             OR (TRIM(seat) ~ '^\\d+$' AND $2 ~ '^\\d+$' AND LTRIM(TRIM(seat), '0') = LTRIM($2, '0'))
           )
         LIMIT 1`,
        [className, seatNo]
      ),
    ],
    { readOnly: true }
  );

  const student = stuRows[0];
  if (!student) return null;

  const markRows = await sql.query('SELECT subject, mark FROM marks WHERE student_id = $1', [student.id]);
  const markMap = {};
  for (const r of markRows) markMap[r.subject] = r.mark;

  const c = cfgRows[0];
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: Number(c.max_marks) || 100,
        pass: Number(c.pass_pct) || 33,
      }
    : { ...DEF_CFG };

  const subjectMaxMap = await getSubjectMaxMap();
  const computed = computeStudentResult(
    { id: student.id, seat: student.seat, name: student.name, father: student.father },
    markMap,
    student.class_name,
    cfg,
    subjectMaxMap
  );

  return { cfg, result: computed };
}

export async function fetchClassExam(cls) {
  await ensureInitialized();
  const sql = getSql(false);
  const className = String(cls || '').trim();
  if (!CLASSES.includes(className)) return null;

  const [cfgRows, stuRows, markRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      txn.query(
        `SELECT id, class_name, seat, name, father
         FROM students
         WHERE class_name = $1
         ORDER BY ${SEAT_ORDER_SQL}`,
        [className]
      ),
      txn.query(
        `SELECT m.student_id, m.subject, m.mark
         FROM marks m
         JOIN students s ON s.id = m.student_id
         WHERE s.class_name = $1`,
        [className]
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
        pass: PASS_PCT,
      }
    : { ...DEF_CFG };

  const marksByStudent = {};
  for (const r of markRows) {
    if (!marksByStudent[r.student_id]) marksByStudent[r.student_id] = {};
    marksByStudent[r.student_id][r.subject] = r.mark;
  }

  const subjectMaxMap = await getSubjectMaxMap();
  const rows = applyClassRanks(
    stuRows.map((s) =>
      computeStudentResult(
        { id: s.id, seat: s.seat, name: s.name, father: s.father },
        marksByStudent[s.id] || {},
        className,
        cfg,
        subjectMaxMap
      )
    )
  );

  return {
    cfg,
    cls: className,
    subjects: subjectsFor(className),
    ...examLimits(cfg),
    rows,
  };
}

export async function fetchSubjectAwardList({ subject, studentIds, classes }) {
  await ensureInitialized();
  const sql = getSql(false);
  const sub = String(subject || '').trim();
  const allowed = (Array.isArray(classes) && classes.length ? classes : CLASSES).filter((c) =>
    CLASSES.includes(c)
  );
  if (!sub || !allowed.length) {
    return { cfg: { ...DEF_CFG }, rows: [], max: 100, passMark: passMarkOf(100), passPct: PASS_PCT };
  }

  const idList = Array.isArray(studentIds)
    ? [...new Set(studentIds.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 2000)
    : [];

  const [cfgRows, stuRows] = await sql.transaction(
    (txn) => [
      txn.query('SELECT school, exam, max_marks, pass_pct FROM app_settings WHERE id = 1'),
      idList.length
        ? txn.query(
            `SELECT id, class_name, sort_order, seat, name, father
             FROM students
             WHERE id = ANY($1::text[])
               AND class_name = ANY($2::text[])`,
            [idList, allowed]
          )
        : txn.query(
            `SELECT id, class_name, sort_order, seat, name, father
             FROM students
             WHERE class_name = ANY($1::text[])
             ORDER BY class_name, ${SEAT_ORDER_SQL}`,
            [allowed]
          ),
    ],
    { readOnly: true }
  );

  const rank = new Map(CLASSES.map((c, i) => [c, i]));
  let students = stuRows.map((r) => ({
    id: r.id,
    cls: r.class_name,
    sortOrder: Number(r.sort_order) || 0,
    seat: r.seat || '',
    name: r.name || '',
    father: r.father || '',
  }));
  if (idList.length) {
    const map = new Map(students.map((s) => [s.id, s]));
    students = idList.map((id) => map.get(id)).filter(Boolean);
  } else {
    students.sort((a, b) => {
      const ca = rank.get(a.cls) ?? 999;
      const cb = rank.get(b.cls) ?? 999;
      if (ca !== cb) return ca - cb;
      return compareGrNo(a.seat, b.seat) || a.sortOrder - b.sortOrder;
    });
  }

  const ids = students.map((s) => s.id);
  const markRows = ids.length
    ? await sql.query(
        'SELECT student_id, mark FROM marks WHERE subject = $1 AND student_id = ANY($2::text[])',
        [sub, ids]
      )
    : [];
  const markMap = {};
  for (const r of markRows) markMap[r.student_id] = r.mark;

  const c = cfgRows[0];
  const cfg = c
    ? {
        school: c.school,
        exam: c.exam,
        max: Number(c.max_marks) || 100,
        pass: PASS_PCT,
      }
    : { ...DEF_CFG };
  const max = await getSubjectTotalMarks(sub, cfg.max);
  const passMark = passMarkOf(max);
  const passPct = PASS_PCT;

  const rows = students.map((s) => {
    const v = markMap[s.id] ?? '';
    const pending = v === '';
    const bad = !pending && (v === 'A' || Number(v) < passMark);
    return {
      ...s,
      mark: v,
      pending,
      fail: bad,
      status: pending ? '' : bad ? 'Fail' : 'Pass',
    };
  });

  return { cfg, subject: sub, rows, max, passMark, passPct };
}

export async function saveInquiry({ name, phone, email, classInterest, message }) {
  await ensureInitialized();
  const sql = getSql(false);
  const vals = [
    String(name || '').slice(0, 120),
    String(phone || '').slice(0, 40),
    String(email || '').slice(0, 120),
    String(classInterest || '').slice(0, 40),
    String(message || '').slice(0, 2000),
  ];
  try {
    await sql.query(
      `INSERT INTO inquiries (name, phone, email, class_interest, message)
       VALUES ($1, $2, $3, $4, $5)`,
      vals
    );
  } catch (err) {
    if (!String(err?.message || '').toLowerCase().includes('inquir')) throw err;
    const directSql = getSql(true);
    await directSql.query(`
      CREATE TABLE IF NOT EXISTS inquiries (
        id BIGSERIAL PRIMARY KEY,
        name TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        class_interest TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await sql.query(
      `INSERT INTO inquiries (name, phone, email, class_interest, message)
       VALUES ($1, $2, $3, $4, $5)`,
      vals
    );
  }
}

export async function listInquiries() {
  await ensureInitialized();
  const sql = getSql(false);
  try {
    return await sql.query(
      `SELECT id, name, phone, email, class_interest, message, created_at
       FROM inquiries
       ORDER BY created_at DESC
       LIMIT 80`
    );
  } catch {
    return [];
  }
}
