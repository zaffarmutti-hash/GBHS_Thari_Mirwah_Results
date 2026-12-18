import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';
import seed from '../lib/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const rawUrl = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '')
  .trim()
  .replace(/^['"]|['"]$/g, '');
if (!rawUrl) {
  console.error('Missing DATABASE_URL in environment (.env.local).');
  process.exit(1);
}

// Use direct (unpooled) endpoint for DDL migrations per Neon best practices
const directUrl = rawUrl.replace('-pooler.', '.');
const sql = neon(directUrl);

async function main() {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const statements = schemaSql
    .split(';')
    .map((s) => s.replace(/--.*$/gm, '').trim())
    .filter(Boolean);

  console.log(`Applying schema (${statements.length} statements) via direct connection...`);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  await sql.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'teacher-leaves.sql'), 'utf8'));
  const examSlipsSql = fs
    .readFileSync(path.join(__dirname, '..', 'db', 'exam-slips.sql'), 'utf8')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of examSlipsSql) {
    await sql.query(stmt);
  }

  await sql.query(
    `INSERT INTO app_settings (id, school, exam, max_marks, pass_pct)
     VALUES (1, $1, $2, $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    ['Government Boys High School, Thari Mirwah', 'Mid Term Examination 2026-27', 100, 33]
  );

  const [{ count }] = await sql.query('SELECT COUNT(*)::int AS count FROM students');
  if (count === 0) {
    const values = [];
    const placeholders = [];
    let p = 1;
    for (const [cls, list] of Object.entries(seed)) {
      list.forEach((stu, idx) => {
        placeholders.push(`($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++})`);
        values.push(`${cls}-${idx}`, cls, idx, stu.seat || '', stu.name || '', stu.father || '');
      });
    }

    if (placeholders.length > 0) {
      await sql.query(
        `INSERT INTO students (id, class_name, sort_order, seat, name, father)
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (id) DO NOTHING`,
        values
      );
    }
    console.log(`Seeded ${placeholders.length} exam roster students into Neon Postgres.`);
  } else {
    console.log(`Exam roster already has ${count} students — preserving existing records.`);
  }

  // Seed General Register (1,536 records) if empty
  const grSeedPath = path.join(__dirname, '..', 'lib', 'gr-seed.json');
  if (fs.existsSync(grSeedPath)) {
    const [{ grCount }] = await sql.query('SELECT COUNT(*)::int AS "grCount" FROM general_register');
    if (grCount === 0) {
      const grRows = JSON.parse(fs.readFileSync(grSeedPath, 'utf8'))
        .map((r) => ({
          ...r,
          student_name: String(r.student_name || '').trim().replace(/\s+/g, ' ').toUpperCase(),
          father_name: String(r.father_name || '').trim().replace(/\s+/g, ' ').toUpperCase(),
          student_class:
            /\b(?:XI|XII)\b/i.test(String(r.student_class || ''))
              ? 'Alumni'
              : String(r.student_class || '').toUpperCase().includes('VIII') ? 'VIII'
                : String(r.student_class || '').toUpperCase().includes('VII') ? 'VII'
                  : String(r.student_class || '').toUpperCase().includes('IX') ? 'IX'
                    : String(r.student_class || '').toUpperCase().includes(' VI') ? 'VI'
                      : String(r.student_class || '').toUpperCase().includes('X') ? 'X'
                        : '',
          status:
            /\b(?:XI|XII)\b/i.test(String(r.student_class || ''))
              ? 'Alumni'
              : r.status || 'Active',
          class_section:
            /\b(?:XI|XII)\b/i.test(String(r.student_class || '')) ? '' : r.class_section || '',
        }))
        .sort((a, b) =>
          (Number(a.sr_no) || 0) - (Number(b.sr_no) || 0) ||
          String(a.gr_no || '').localeCompare(String(b.gr_no || ''), undefined, { numeric: true })
        )
        .map((r, i) => ({ ...r, sr_no: i + 1 }));
      const chunkSize = 250;
      for (let i = 0; i < grRows.length; i += chunkSize) {
        const chunk = grRows.slice(i, i + chunkSize);
        const vals = [];
        const ph = chunk.map((r, j) => {
          const b = j * 17;
          vals.push(
            r.id,
            r.sr_no,
            r.docstatus,
            r.gr_no,
            r.student_name,
            r.father_name,
            r.cnic_bform,
            r.gender,
            r.religion,
            r.guardian_cnic,
            r.semis_code,
            r.class_section,
            r.student_class,
            r.dob,
            r.contact_number,
            r.mother_tongue,
            r.admission_date
          );
          return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8}, $${b + 9}, $${b + 10}, $${b + 11}, $${b + 12}, $${b + 13}, $${b + 14}, $${b + 15}, $${b + 16}, $${b + 17})`;
        });
        await sql.query(
          `INSERT INTO general_register (
             id, sr_no, docstatus, gr_no, student_name, father_name, cnic_bform,
             gender, religion, guardian_cnic, semis_code, class_section, student_class,
             dob, contact_number, mother_tongue, admission_date
           )
           VALUES ${ph.join(', ')}
           ON CONFLICT (id) DO NOTHING`,
          vals
        );
      }
      console.log(`Seeded ${grRows.length} General Register student records into Neon Postgres.`);
      await sql.query(`
        UPDATE general_register
        SET status = 'Alumni', class_section = ''
        WHERE student_class = 'Alumni'
      `);
      await sql.query(`
        UPDATE general_register
        SET student_class = 'VI'
        WHERE UPPER(COALESCE(student_class, '')) LIKE '%VI%'
      `);
    } else {
      console.log(`General Register already has ${grCount} records — preserving existing records.`);
    }
  }

  const [{ totalStu }] = await sql.query('SELECT COUNT(*)::int AS "totalStu" FROM students');
  const [{ totalGr }] = await sql.query('SELECT COUNT(*)::int AS "totalGr" FROM general_register');
  console.log(`Summary -> Exam Roster: ${totalStu} students | General Register: ${totalGr} students`);
}

main().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
