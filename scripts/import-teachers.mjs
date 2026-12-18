import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';

const inputPath = process.argv[2];
if (!inputPath || !fs.existsSync(inputPath)) {
  console.error('Usage: node scripts/import-teachers.mjs <path-to-teachers.json>');
  console.error('Provide a JSON file exported from the staff spreadsheet (kept outside the repo).');
  process.exit(1);
}

const rawUrl = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '')
  .trim()
  .replace(/^['"]|['"]$/g, '');
if (!rawUrl) {
  console.error('Missing DATABASE_URL in environment (.env.local).');
  process.exit(1);
}

const directUrl = rawUrl.replace('-pooler.', '.');
const sql = neon(directUrl);

function parseName(teacher) {
  const raw = String(teacher || '').trim().replace(/\s+/g, ' ');
  const m = raw.match(/^(.*?)\s+s\/d\/o\s+(.*)$/i) || raw.match(/^(.*?)\s+s\/o\s+(.*)$/i) || raw.match(/^(.*?)\s+d\/o\s+(.*)$/i);
  if (!m) return { name: raw.toUpperCase(), father_name: '' };
  return { name: m[1].trim().toUpperCase(), father_name: m[2].trim().toUpperCase() };
}

function parseCnicPid(value) {
  const parts = String(value || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return { cnic: parts[0] || '', emp_no: parts[1] || '' };
}

function parseDates(value) {
  const raw = String(value || '');
  const dob = raw.match(/DOB:\s*(\d{4}-\d{2}-\d{2})/i);
  const doj = raw.match(/DOJ:\s*(\d{4}-\d{2}-\d{2})/i);
  return { date_of_birth: dob ? dob[1] : '', joining_date: doj ? doj[1] : '' };
}

async function main() {
  const rows = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  if (!Array.isArray(rows) || rows.length === 0) {
    console.error('Input JSON contains no rows.');
    process.exit(1);
  }

  await sql.query(`ALTER TABLE teachers ADD COLUMN IF NOT EXISTS cadre TEXT NOT NULL DEFAULT ''`);

  const records = rows.map((r) => {
    const sr = Number(r['S.No']) || 0;
    return {
      id: `t-sr${String(sr).padStart(3, '0')}`,
      sort_order: sr,
      ...parseName(r.Teacher),
      ...parseCnicPid(r['CNIC - PID']),
      designation: String(r.Designation || '').trim().toUpperCase(),
      cadre: String(r.Cadre || '').trim(),
      ...parseDates(r.Dates),
    };
  });

  const vals = [];
  const ph = records.map((rec, j) => {
    const b = j * 10;
    vals.push(
      rec.id,
      rec.sort_order,
      rec.emp_no,
      rec.name,
      rec.father_name,
      rec.cnic,
      rec.designation,
      rec.date_of_birth,
      rec.joining_date,
      rec.cadre
    );
    return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8}, $${b + 9}, $${b + 10})`;
  });

  await sql.query(
    `INSERT INTO teachers (id, sort_order, emp_no, name, father_name, cnic, designation, date_of_birth, joining_date, cadre)
     VALUES ${ph.join(', ')}
     ON CONFLICT (id) DO UPDATE SET
       sort_order = EXCLUDED.sort_order, emp_no = EXCLUDED.emp_no, name = EXCLUDED.name,
       father_name = EXCLUDED.father_name, cnic = EXCLUDED.cnic, designation = EXCLUDED.designation,
       date_of_birth = EXCLUDED.date_of_birth, joining_date = EXCLUDED.joining_date,
       cadre = EXCLUDED.cadre, updated_at = NOW()`,
    vals
  );

  const [{ count }] = await sql.query('SELECT COUNT(*)::int AS count FROM teachers');
  const [{ teaching }] = await sql.query(
    `SELECT COUNT(*)::int AS teaching FROM teachers WHERE cadre = 'Teaching'`
  );
  console.log(`Imported ${records.length} teacher records. Teachers table now has ${count} rows (${teaching} teaching).`);
}

main().catch((err) => {
  console.error('Teacher import failed:', err.message);
  process.exit(1);
});