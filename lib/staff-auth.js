import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { ensureInitialized, getSql } from './db.js';
import { ensureOfficeSchema } from './office.js';

const COOKIE_NAME = 'gbhs_staff_session';
const SESSION_SECONDS = 8 * 60 * 60;
const PASSWORD_KEY_LENGTH = 64;

function sessionSecret() {
  const secret = process.env.STAFF_SESSION_SECRET;
  return secret && Buffer.byteLength(secret) >= 32 ? secret : null;
}

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function isStaffAuthConfigured() {
  return sessionSecret() !== null;
}

function derivePasswordKey(password, salt) {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, PASSWORD_KEY_LENGTH, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function hashStaffPassword(password) {
  const salt = randomBytes(16).toString('base64url');
  const passwordHash = await derivePasswordKey(password, salt);
  return { salt, passwordHash: passwordHash.toString('base64url') };
}

export async function verifyPasswordHash(password, credential) {
  if (typeof password !== 'string' || !credential?.password_salt || !credential?.password_hash) {
    return false;
  }
  const expected = Buffer.from(credential.password_hash, 'base64url');
  if (expected.length !== PASSWORD_KEY_LENGTH) return false;
  const supplied = await derivePasswordKey(password, credential.password_salt);
  return timingSafeEqual(supplied, expected);
}

export async function getStaffCredential() {
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const rows = await sql.query(
    'SELECT password_salt, password_hash, must_change FROM staff_credentials WHERE id = 1'
  );
  return rows[0] || null;
}

export async function verifyStaffPassword(password) {
  const credential = await getStaffCredential();
  if (!credential) return { configured: false, authenticated: false };
  return {
    configured: true,
    authenticated: await verifyPasswordHash(password, credential),
    mustChange: Boolean(credential.must_change),
  };
}

export async function changeStaffPassword(password, { requireMustChange = true } = {}) {
  const { salt, passwordHash } = await hashStaffPassword(password);
  await ensureInitialized();
  await ensureOfficeSchema();
  const sql = getSql(false);
  const query = requireMustChange
    ? `UPDATE staff_credentials
       SET password_salt = $1, password_hash = $2, must_change = FALSE, updated_at = NOW()
       WHERE id = 1 AND must_change = TRUE
       RETURNING id`
    : `UPDATE staff_credentials
       SET password_salt = $1, password_hash = $2, must_change = FALSE, updated_at = NOW()
       WHERE id = 1
       RETURNING id`;
  const rows = await sql.query(query, [salt, passwordHash]);
  return rows.length > 0;
}

export function createStaffSessionCookie(secure, mustChange) {
  const secret = sessionSecret();
  if (!secret) throw new Error('Staff session secret is not configured');

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const changeFlag = mustChange ? '1' : '0';
  const payload = `${expiresAt}.${randomBytes(16).toString('base64url')}.${changeFlag}`;
  const value = `${payload}.${sign(payload, secret)}`;
  return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function clearStaffSessionCookie(secure) {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function staffSession(request) {
  const secret = sessionSecret();
  if (!secret) return null;
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [expiresAtText, nonce, changeFlag, signature, ...extra] = token.split('.');
  if (!expiresAtText || !nonce || !['0', '1'].includes(changeFlag) || !signature || extra.length) return null;

  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + SESSION_SECONDS) return null;

  const expected = Buffer.from(sign(`${expiresAtText}.${nonce}.${changeFlag}`, secret));
  const supplied = Buffer.from(signature);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  return { mustChange: changeFlag === '1' };
}

export function isStaffAuthenticated(request) {
  const session = staffSession(request);
  return Boolean(session && !session.mustChange);
}

export function isPasswordChangeRequiredSession(request) {
  return staffSession(request)?.mustChange === true;
}

export function unauthorizedStaffResponse() {
  return Response.json(
    { error: 'Staff authentication required.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}
