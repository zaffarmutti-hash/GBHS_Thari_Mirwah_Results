import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';
import seed from '../lib/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const rawUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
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
    console.log(`Seeded ${placeholders.length} students into Neon Postgres.`);
  } else {
    console.log(`Database already has ${count} students — preserving existing records.`);
  }

  const perClass = await sql.query(
    `SELECT class_name, COUNT(*)::int AS count
     FROM students
     GROUP BY class_name
     ORDER BY class_name`
  );
  console.log('Students in database by class:');
  for (const row of perClass) {
    console.log(`  ${row.class_name}: ${row.count}`);
  }
  const [{ total }] = await sql.query('SELECT COUNT(*)::int AS total FROM students');
  console.log(`Total students in Neon database: ${total}`);
}

main().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
