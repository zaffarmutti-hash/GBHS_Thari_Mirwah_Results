import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSql } from '../lib/db.js';
import { hashStaffPassword } from '../lib/staff-auth.js';

async function main() {
  if (!process.env.STAFF_SESSION_SECRET || Buffer.byteLength(process.env.STAFF_SESSION_SECRET) < 32) {
    throw new Error('Set STAFF_SESSION_SECRET to a random value of at least 32 characters in .env.local first.');
  }
  const sql = getSql(true);
  await sql.query(`
    CREATE TABLE IF NOT EXISTS staff_credentials (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      must_change BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const existing = await sql.query('SELECT id FROM staff_credentials WHERE id = 1');
  if (existing.length) {
    throw new Error('Staff account already exists; refusing to replace its password.');
  }

  const password = randomBytes(32).toString('base64url');
  const passwordFile = path.join(
    os.tmpdir(),
    `gbhs-initial-staff-password-${Date.now()}-${randomBytes(6).toString('hex')}.txt`
  );
  fs.writeFileSync(passwordFile, `${password}\n`, { flag: 'wx', mode: 0o600 });

  let inserted;
  try {
    const { salt, passwordHash } = await hashStaffPassword(password);
    inserted = await sql.query(
      `INSERT INTO staff_credentials (id, password_salt, password_hash, must_change)
       VALUES (1, $1, $2, TRUE)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [salt, passwordHash]
    );
  } catch (err) {
    fs.rmSync(passwordFile, { force: true });
    throw err;
  }

  if (!inserted.length) {
    fs.rmSync(passwordFile, { force: true });
    throw new Error('Staff account was created by another setup process; no password was changed.');
  }

  console.log(`Initial staff password saved to: ${passwordFile}`);
  console.log('Open the file, sign in once, and change the password before accessing records.');
}

main().catch((err) => {
  console.error('Staff setup failed:', err.message);
  process.exitCode = 1;
});
