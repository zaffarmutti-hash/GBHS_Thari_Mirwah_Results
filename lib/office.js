import fs from 'node:fs';
import path from 'node:path';
import { getSql, ensureInitialized } from './db.js';
import { SEMIS, blankGr, blankTeacher } from './office-fields.js';

function mapGr(r) {
  return blankGr({
    id: r.id,
    sr_no: Number(r.sr_no) || 0,
    docstatus: Number(r.docstatus) || 0,
    gr_no: r.gr_no || '',
    student_name: r.student_name || '',
    father_name: r.father_name || '',
    cnic_bform: r.cnic_bform || '',
    gender: r.gender || 'Male',
    religion: r.religion || 'Islam',
    guardian_cnic: r.guardian_cnic || '',
    semis_code: r.semis_code || SEMIS,
    class_section: r.class_section || '',
    student_class: r.student_class || '',
    dob: r.dob || '',
    contact_number: r.contact_number || '',
    mother_tongue: r.mother_tongue || '',
    admission_date: r.admission_date || '',
    leaving_date: r.leaving_date || '',
    status: r.status || 'Active',
    remarks: r.remarks || '',
    address: r.address || '',
    caste: r.caste || '',
    last_school: r.last_school || '',
    reason_leaving: r.reason_leaving || '',
  });
}

function mapTeacher(r) {
  return blankTeacher({
    id: r.id,
    sort_order: Number(r.sort_order) || 0,
    emp_no: r.emp_no || '',
    name: r.name || '',
    father_name: r.father_name || '',
    cnic: r.cnic || '',
    gender: r.gender || 'Male',
    designation: r.designation || '',
    bps: r.bps || '',
    subject: r.subject || '',
    qualification: r.qualification || '',
    date_of_birth: r.date_of_birth || '',
    joining_date: r.joining_date || '',
    contact: r.contact || '',
    status: r.status || 'Active',
    remarks: r.remarks || '',
    cadre: r.cadre || '',
  });
}

let officeSchemaPromise = null;

export async function ensureOfficeSchema() {
  if (!officeSchemaPromise) {
    officeSchemaPromise = (async () => {
      const sql = getSql(true);
      await sql.query(`
        CREATE TABLE IF NOT EXISTS general_register (
          id TEXT PRIMARY KEY,
          sr_no INTEGER NOT NULL DEFAULT 0,
          docstatus SMALLINT NOT NULL DEFAULT 1,
          gr_no TEXT NOT NULL DEFAULT '',
          student_name TEXT NOT NULL DEFAULT '',
          father_name TEXT NOT NULL DEFAULT '',
          cnic_bform TEXT NOT NULL DEFAULT '',
          gender TEXT NOT NULL DEFAULT 'Male',
          religion TEXT NOT NULL DEFAULT 'Islam',
          guardian_cnic TEXT NOT NULL DEFAULT '',
          semis_code TEXT NOT NULL DEFAULT '${SEMIS}',
          class_section TEXT NOT NULL DEFAULT 'A',
          student_class TEXT NOT NULL DEFAULT '',
          dob TEXT NOT NULL DEFAULT '',
          contact_number TEXT NOT NULL DEFAULT '',
          mother_tongue TEXT NOT NULL DEFAULT '',
          admission_date TEXT NOT NULL DEFAULT '',
          leaving_date TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Active',
          remarks TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          caste TEXT NOT NULL DEFAULT '',
          last_school TEXT NOT NULL DEFAULT '',
          reason_leaving TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await sql.query('CREATE INDEX IF NOT EXISTS idx_gr_no ON general_register (gr_no)');
      await sql.query('CREATE INDEX IF NOT EXISTS idx_gr_class ON general_register (student_class, class_section)');
      await sql.query('CREATE INDEX IF NOT EXISTS idx_gr_sr ON general_register (sr_no)');
      await sql.query(`
        UPDATE general_register
        SET student_name = UPPER(BTRIM(REGEXP_REPLACE(student_name, '\\s+', ' ', 'g'))),
            father_name = UPPER(BTRIM(REGEXP_REPLACE(father_name, '\\s+', ' ', 'g')))
      `);
      await sql.query(`
        WITH sequenced AS (
          SELECT id,
                 ROW_NUMBER() OVER (
                   ORDER BY
                     NULLIF(regexp_replace(COALESCE(gr_no, ''), '[^0-9]', '', 'g'), '')::bigint NULLS LAST,
                     gr_no,
                     id
                 ) AS rn
          FROM general_register
        )
        UPDATE general_register g
        SET sr_no = sequenced.rn
        FROM sequenced
        WHERE g.id = sequenced.id
      `);
      await sql.query(`
        UPDATE general_register
        SET
          student_class = 'Alumni',
          status = 'Alumni',
          class_section = ''
        WHERE
          UPPER(COALESCE(student_class, '')) LIKE '%XI%'
          OR UPPER(COALESCE(student_class, '')) LIKE '%XII%'
      `);
      await sql.query(`
        UPDATE general_register
        SET student_class = CASE
          WHEN UPPER(COALESCE(student_class, '')) LIKE '%VIII%' THEN 'VIII'
          WHEN UPPER(COALESCE(student_class, '')) LIKE '%VII%' THEN 'VII'
          WHEN UPPER(COALESCE(student_class, '')) LIKE '%IX%' THEN 'IX'
          WHEN UPPER(COALESCE(student_class, '')) LIKE '%X%' THEN 'X'
          WHEN UPPER(COALESCE(student_class, '')) LIKE '%VI%' THEN 'VI'
          ELSE student_class
        END
        WHERE UPPER(COALESCE(student_class, '')) NOT LIKE '%XI%'
          AND UPPER(COALESCE(student_class, '')) NOT LIKE '%XII%'
          AND UPPER(COALESCE(student_class, '')) NOT LIKE '%ALUMNI%'
          AND UPPER(COALESCE(student_class, '')) NOT LIKE '%ARCHIVED%'
      `);
      for (const col of ['address', 'caste', 'last_school', 'reason_leaving', 'leaving_date', 'status', 'remarks']) {
        const def = col === 'status' ? "'Active'" : "''";
        await sql.query(`ALTER TABLE general_register ADD COLUMN IF NOT EXISTS ${col} TEXT NOT NULL DEFAULT ${def}`);
      }
      await sql.query(`
        CREATE TABLE IF NOT EXISTS teachers (
          id TEXT PRIMARY KEY,
          sort_order INTEGER NOT NULL DEFAULT 0,
          emp_no TEXT NOT NULL DEFAULT '',
          name TEXT NOT NULL DEFAULT '',
          father_name TEXT NOT NULL DEFAULT '',
          cnic TEXT NOT NULL DEFAULT '',
          gender TEXT NOT NULL DEFAULT 'Male',
          designation TEXT NOT NULL DEFAULT '',
          bps TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL DEFAULT '',
          qualification TEXT NOT NULL DEFAULT '',
          date_of_birth TEXT NOT NULL DEFAULT '',
          joining_date TEXT NOT NULL DEFAULT '',
          contact TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Active',
          remarks TEXT NOT NULL DEFAULT '',
          cadre TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await sql.query(`ALTER TABLE teachers ADD COLUMN IF NOT EXISTS cadre TEXT NOT NULL DEFAULT ''`);
      await sql.query('CREATE INDEX IF NOT EXISTS idx_teachers_order ON teachers (sort_order, id)');
      await sql.query(fs.readFileSync(path.join(process.cwd(), 'db', 'teacher-leaves.sql'), 'utf8'));
      await sql.query(`
        CREATE TABLE IF NOT EXISTS staff_credentials (
          id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
          password_salt TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          must_change BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await sql.query(`
        CREATE TABLE IF NOT EXISTS subject_teacher_pins (
          id TEXT PRIMARY KEY,
          teacher_name TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL,
          allowed_classes TEXT NOT NULL DEFAULT '*',
          pin_salt TEXT NOT NULL,
          pin_hash TEXT NOT NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await sql.query('CREATE INDEX IF NOT EXISTS idx_subject_pins_subject ON subject_teacher_pins (subject, active)');
      await sql.query(`
        CREATE TABLE IF NOT EXISTS teacher_pins (
          teacher_id TEXT PRIMARY KEY REFERENCES teachers(id) ON DELETE CASCADE,
          pin_salt TEXT NOT NULL,
          pin_hash TEXT NOT NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await sql.query('ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS geofence_enabled BOOLEAN NOT NULL DEFAULT FALSE');
      await sql.query('ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS geofence_lat DOUBLE PRECISION');
      await sql.query('ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS geofence_lng DOUBLE PRECISION');
      await sql.query('ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS geofence_radius_m INTEGER NOT NULL DEFAULT 250');
      await sql.query("ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS geofence_scope TEXT NOT NULL DEFAULT 'attendance'");

      const [{ grCount }] = await sql.query('SELECT COUNT(*)::int AS "grCount" FROM general_register');
      if (grCount === 0) {
        const seedPath = path.join(process.cwd(), 'lib', 'gr-seed.json');
        if (fs.existsSync(seedPath)) {
          const grRows = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
          for (let i = 0; i < grRows.length; i += 200) {
            const chunk = grRows.slice(i, i + 200);
            const vals = [];
            const ph = chunk.map((row, j) => {
              const tuple = grVals(row);
              const b = j * 24;
              vals.push(...tuple);
              const marks = tuple.map((_, k) => `$${b + k + 1}`);
              return `(${marks.join(', ')}, NOW())`;
            });
            await sql.query(`${GR_INSERT} ${ph.join(', ')} ON CONFLICT (id) DO NOTHING`, vals);
          }
        }
      }
    })().catch((err) => {
      officeSchemaPromise = null;
      throw err;
    });
  }
  return officeSchemaPromise;
}

export async function fetchGeneralRegisterOnly() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const register = await sql.query(
    `SELECT id, sr_no, docstatus, gr_no, student_name, father_name, cnic_bform, gender, religion,
            guardian_cnic, semis_code, class_section, student_class, dob, contact_number, mother_tongue,
            admission_date, leaving_date, status, remarks, address, caste, last_school, reason_leaving
     FROM general_register
     ORDER BY
       NULLIF(regexp_replace(COALESCE(gr_no, ''), '[^0-9]', '', 'g'), '')::bigint NULLS LAST,
       gr_no,
       id`
  );
  return register.map(mapGr);
}

export async function fetchOffice() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const [register, teachers] = await sql.transaction(
    (txn) => [
      txn.query(
        `SELECT id, sr_no, docstatus, gr_no, student_name, father_name, cnic_bform, gender, religion,
                guardian_cnic, semis_code, class_section, student_class, dob, contact_number, mother_tongue,
                admission_date, leaving_date, status, remarks, address, caste, last_school, reason_leaving
         FROM general_register
         ORDER BY
           NULLIF(regexp_replace(COALESCE(gr_no, ''), '[^0-9]', '', 'g'), '')::bigint NULLS LAST,
           gr_no,
           id`
      ),
      txn.query(
        `SELECT id, sort_order, emp_no, name, father_name, cnic, gender, designation, bps, subject,
                qualification, date_of_birth, joining_date, contact, status, remarks, cadre
         FROM teachers
         ORDER BY sort_order, emp_no, id`
      ),
    ],
    { readOnly: true }
  );
  return {
    register: register.map(mapGr),
    teachers: teachers.map(mapTeacher),
  };
}

const GR_COLS = `id, sr_no, docstatus, gr_no, student_name, father_name, cnic_bform, gender, religion,
                guardian_cnic, semis_code, class_section, student_class, dob, contact_number, mother_tongue,
                admission_date, leaving_date, status, remarks, address, caste, last_school, reason_leaving`;

const TEACHER_COLS = `id, sort_order, emp_no, name, father_name, cnic, gender, designation, bps, subject,
                qualification, date_of_birth, joining_date, contact, status, remarks, cadre`;

function orderByIds(rows, ids, mapFn) {
  const mapped = rows.map(mapFn);
  if (!ids?.length) return mapped;
  const byId = new Map(mapped.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export async function fetchRegisterByIds(ids) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const list = Array.isArray(ids)
    ? [...new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 2000)
    : [];
  const rows = list.length
    ? await sql.query(`SELECT ${GR_COLS} FROM general_register WHERE id = ANY($1::text[])`, [list])
    : await sql.query(
        `SELECT ${GR_COLS} FROM general_register
         ORDER BY
           NULLIF(regexp_replace(COALESCE(gr_no, ''), '[^0-9]', '', 'g'), '')::bigint NULLS LAST,
           gr_no,
           id`
      );
  return orderByIds(rows, list, mapGr);
}

export async function fetchTeachersByIds(ids) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const list = Array.isArray(ids)
    ? [...new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 2000)
    : [];
  const rows = list.length
    ? await sql.query(`SELECT ${TEACHER_COLS} FROM teachers WHERE id = ANY($1::text[])`, [list])
    : await sql.query(`SELECT ${TEACHER_COLS} FROM teachers ORDER BY sort_order, emp_no, id`);
  return orderByIds(rows, list, mapTeacher);
}

function grVals(s) {
  const r = blankGr(s);
  return [
    String(r.id),
    Number.isFinite(Number(r.sr_no)) ? Number(r.sr_no) : 0,
    Number.isFinite(Number(r.docstatus)) ? Number(r.docstatus) : 1,
    String(r.gr_no ?? ''),
    String(r.student_name ?? ''),
    String(r.father_name ?? ''),
    String(r.cnic_bform ?? ''),
    String(r.gender ?? 'Male'),
    String(r.religion ?? 'Islam'),
    String(r.guardian_cnic ?? ''),
    String(r.semis_code || SEMIS),
    String(r.class_section ?? ''),
    String(r.student_class ?? ''),
    String(r.dob ?? ''),
    String(r.contact_number ?? ''),
    String(r.mother_tongue ?? ''),
    String(r.admission_date ?? ''),
    String(r.leaving_date ?? ''),
    String(r.status || 'Active'),
    String(r.remarks ?? ''),
    String(r.address ?? ''),
    String(r.caste ?? ''),
    String(r.last_school ?? ''),
    String(r.reason_leaving ?? ''),
  ];
}

function teacherVals(s) {
  const r = blankTeacher(s);
  return [
    String(r.id),
    Number.isFinite(Number(r.sort_order)) ? Number(r.sort_order) : 0,
    String(r.emp_no ?? ''),
    String(r.name ?? ''),
    String(r.father_name ?? ''),
    String(r.cnic ?? ''),
    String(r.gender ?? 'Male'),
    String(r.designation ?? ''),
    String(r.bps ?? ''),
    String(r.subject ?? ''),
    String(r.qualification ?? ''),
    String(r.date_of_birth ?? ''),
    String(r.joining_date ?? ''),
    String(r.contact ?? ''),
    String(r.status || 'Active'),
    String(r.remarks ?? ''),
    String(r.cadre ?? ''),
  ];
}

const GR_INSERT = `INSERT INTO general_register (
  id, sr_no, docstatus, gr_no, student_name, father_name, cnic_bform, gender, religion,
  guardian_cnic, semis_code, class_section, student_class, dob, contact_number, mother_tongue,
  admission_date, leaving_date, status, remarks, address, caste, last_school, reason_leaving, updated_at
) VALUES`;

const GR_CONFLICT = ` ON CONFLICT (id) DO UPDATE SET
  sr_no = EXCLUDED.sr_no, docstatus = EXCLUDED.docstatus, gr_no = EXCLUDED.gr_no,
  student_name = EXCLUDED.student_name, father_name = EXCLUDED.father_name, cnic_bform = EXCLUDED.cnic_bform,
  gender = EXCLUDED.gender, religion = EXCLUDED.religion, guardian_cnic = EXCLUDED.guardian_cnic,
  semis_code = EXCLUDED.semis_code, class_section = EXCLUDED.class_section, student_class = EXCLUDED.student_class,
  dob = EXCLUDED.dob, contact_number = EXCLUDED.contact_number, mother_tongue = EXCLUDED.mother_tongue,
  admission_date = EXCLUDED.admission_date, leaving_date = EXCLUDED.leaving_date, status = EXCLUDED.status,
  remarks = EXCLUDED.remarks, address = EXCLUDED.address, caste = EXCLUDED.caste,
  last_school = EXCLUDED.last_school, reason_leaving = EXCLUDED.reason_leaving, updated_at = NOW()`;

const T_INSERT = `INSERT INTO teachers (
  id, sort_order, emp_no, name, father_name, cnic, gender, designation, bps, subject,
  qualification, date_of_birth, joining_date, contact, status, remarks, cadre, updated_at
) VALUES`;

const T_CONFLICT = ` ON CONFLICT (id) DO UPDATE SET
  sort_order = EXCLUDED.sort_order, emp_no = EXCLUDED.emp_no, name = EXCLUDED.name,
  father_name = EXCLUDED.father_name, cnic = EXCLUDED.cnic, gender = EXCLUDED.gender,
  designation = EXCLUDED.designation, bps = EXCLUDED.bps, subject = EXCLUDED.subject,
  qualification = EXCLUDED.qualification, date_of_birth = EXCLUDED.date_of_birth,
  joining_date = EXCLUDED.joining_date, contact = EXCLUDED.contact, status = EXCLUDED.status,
  remarks = EXCLUDED.remarks, cadre = EXCLUDED.cadre, updated_at = NOW()`;

function chunkInsert(queries, txn, rows, width, valFn, insertSql, conflictSql) {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const vals = [];
    const ph = chunk.map((row, j) => {
      const tuple = valFn(row);
      const b = j * width;
      vals.push(...tuple);
      const marks = tuple.map((_, k) => `$${b + k + 1}`);
      return `(${marks.join(', ')}, NOW())`;
    });
    queries.push(txn.query(`${insertSql} ${ph.join(', ')}${conflictSql}`, vals));
  }
}

export async function applyOfficePatch(patch = {}) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const {
    upsertRegister = [],
    deleteRegister = [],
    upsertTeachers = [],
    deleteTeachers = [],
  } = patch;
  const hasWork =
    upsertRegister.length || deleteRegister.length || upsertTeachers.length || deleteTeachers.length;
  if (!hasWork) return;

  const sql = getSql(false);
  await sql.transaction((txn) => {
    const queries = [];
    if (deleteRegister.length) {
      queries.push(txn.query('DELETE FROM general_register WHERE id = ANY($1::text[])', [deleteRegister]));
    }
    if (upsertRegister.length) {
      chunkInsert(queries, txn, upsertRegister, 24, grVals, GR_INSERT, GR_CONFLICT);
    }
    if (deleteTeachers.length) {
      queries.push(txn.query('DELETE FROM teachers WHERE id = ANY($1::text[])', [deleteTeachers]));
    }
    if (upsertTeachers.length) {
      chunkInsert(queries, txn, upsertTeachers, 17, teacherVals, T_INSERT, T_CONFLICT);
    }
    return queries;
  });
}

export async function replaceRegister(rows) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const list = Array.isArray(rows) ? rows : [];
  const sql = getSql(false);
  await sql.transaction((txn) => {
    const queries = [txn.query('DELETE FROM general_register')];
    if (list.length) chunkInsert(queries, txn, list, 24, grVals, GR_INSERT, '');
    return queries;
  });
}

export async function replaceTeachers(rows) {
  await ensureInitialized();
  await ensureOfficeSchema();
  const list = Array.isArray(rows) ? rows : [];
  const sql = getSql(false);
  await sql.transaction((txn) => {
    const queries = [txn.query('DELETE FROM teachers WHERE NOT (id = ANY($1::text[]))', [list.map((r) => r.id)])];
    if (list.length) chunkInsert(queries, txn, list, 17, teacherVals, T_INSERT, T_CONFLICT);
    return queries;
  });
}
