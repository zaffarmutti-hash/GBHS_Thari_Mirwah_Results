import { createHmac, timingSafeEqual } from 'node:crypto';

function secret() {
  const value = process.env.STAFF_SESSION_SECRET;
  if (!value || Buffer.byteLength(value) < 32) return null;
  return value;
}

export function signDocPayload(obj) {
  const key = secret();
  if (!key) throw new Error('STAFF_SESSION_SECRET is required to sign official documents.');
  const payload = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const sig = createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyDocToken(token) {
  const key = secret();
  if (!key || typeof token !== 'string' || token.length < 20 || token.length > 4000) return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra) return null;
  const expected = createHmac('sha256', key).update(payload).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

export function publicOrigin(request) {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (raw) {
    const url = raw.startsWith('http') ? raw : `https://${raw}`;
    return url.replace(/\/$/, '');
  }
  return new URL(request.url).origin;
}

export function verifyLink(origin, payload) {
  return `${String(origin).replace(/\/$/, '')}/verify?t=${signDocPayload(payload)}`;
}
