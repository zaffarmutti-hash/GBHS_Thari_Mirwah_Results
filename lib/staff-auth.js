import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'gbhs_staff_session';
const SESSION_SECONDS = 8 * 60 * 60;

function configuration() {
  const pin = process.env.STAFF_PIN;
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!pin || pin.length < 12 || !secret || Buffer.byteLength(secret) < 32) return null;
  return { pin, secret };
}

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function isStaffAuthConfigured() {
  return configuration() !== null;
}

export function verifyStaffPin(pin) {
  const config = configuration();
  if (!config || typeof pin !== 'string' || pin.length > 128) return false;
  const supplied = createHmac('sha256', config.secret).update(pin).digest();
  const expected = createHmac('sha256', config.secret).update(config.pin).digest();
  return timingSafeEqual(supplied, expected);
}

export function createStaffSessionCookie(secure) {
  const config = configuration();
  if (!config) throw new Error('Staff authentication is not configured');

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = `${expiresAt}.${randomBytes(16).toString('base64url')}`;
  const value = `${payload}.${sign(payload, config.secret)}`;
  return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function clearStaffSessionCookie(secure) {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function isStaffAuthenticated(request) {
  const config = configuration();
  if (!config) return false;

  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return false;

  const [expiresAtText, nonce, signature, ...extra] = token.split('.');
  if (!expiresAtText || !nonce || !signature || extra.length) return false;

  const expiresAt = Number(expiresAtText);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + SESSION_SECONDS) return false;

  const expected = Buffer.from(sign(`${expiresAtText}.${nonce}`, config.secret));
  const supplied = Buffer.from(signature);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function unauthorizedStaffResponse() {
  return Response.json(
    { error: 'Staff authentication required.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}
