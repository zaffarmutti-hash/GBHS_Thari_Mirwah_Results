import {
  clearStaffSessionCookie,
  changeStaffPassword,
  createStaffSessionCookie,
  getStaffCredential,
  isStaffAuthConfigured,
  isStaffAuthenticated,
  isPasswordChangeRequiredSession,
  staffSession,
  verifyStaffPassword,
} from '../../../lib/staff-auth';

const MIN_PIN_LENGTH = 6;
const MAX_PIN_LENGTH = 128;

export const dynamic = 'force-dynamic';

function cookieIsSecure(request) {
  return new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production';
}

function unavailable(message) {
  return Response.json({ error: message }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}

function failed(label, err) {
  if (err?.code === 'NO_DB_URL') return unavailable('The staff database is not configured.');
  console.error(`${label} failed:`, err.message);
  return Response.json({ error: 'Could not complete the staff request.' }, { status: 500 });
}

export async function GET(request) {
  if (!isStaffAuthConfigured()) {
    return unavailable('STAFF_SESSION_SECRET must be set to a random value of at least 32 characters.');
  }
  try {
    if (!(await getStaffCredential())) {
      return unavailable('No staff account exists. Run npm run staff:setup to create one.');
    }
    const session = staffSession(request);
    return Response.json(
      { authenticated: Boolean(session), mustChange: session?.mustChange || false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return failed('Staff session check', err);
  }
}

export async function POST(request) {
  if (!isStaffAuthConfigured()) {
    return unavailable('STAFF_SESSION_SECRET must be set to a random value of at least 32 characters.');
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (typeof body?.password !== 'string' || body.password.length > 128) {
    return Response.json({ error: 'Enter a valid password.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const result = await verifyStaffPassword(body.password);
    if (!result.configured) {
      return unavailable('No staff account exists. Run npm run staff:setup to create one.');
    }
    if (!result.authenticated) {
      return Response.json(
        { error: 'Incorrect password.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return Response.json(
      { ok: true, mustChange: result.mustChange },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': createStaffSessionCookie(cookieIsSecure(request), result.mustChange),
        },
      }
    );
  } catch (err) {
    return failed('Staff sign-in', err);
  }
}

export async function PATCH(request) {
  if (!isStaffAuthConfigured()) {
    return unavailable('STAFF_SESSION_SECRET must be set to a random value of at least 32 characters.');
  }
  const forcedFirstLogin = isPasswordChangeRequiredSession(request);
  const authenticatedStaff = isStaffAuthenticated(request);
  if (!forcedFirstLogin && !authenticatedStaff) {
    return Response.json(
      { error: 'Sign in before changing the Portal PIN.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  if (
    typeof body?.password !== 'string' ||
    body.password.length < MIN_PIN_LENGTH ||
    body.password.length > MAX_PIN_LENGTH ||
    body.password !== body.confirmPassword
  ) {
    return Response.json(
      { error: `Enter matching PINs / passwords with at least ${MIN_PIN_LENGTH} characters.` },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    if (!forcedFirstLogin) {
      if (typeof body?.currentPassword !== 'string' || !body.currentPassword || body.currentPassword.length > MAX_PIN_LENGTH) {
        return Response.json(
          { error: 'Enter your current Portal PIN / password.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const check = await verifyStaffPassword(body.currentPassword);
      if (!check.configured) {
        return unavailable('No staff account exists. Run npm run staff:setup to create one.');
      }
      if (!check.authenticated) {
        return Response.json(
          { error: 'Current Portal PIN / password is incorrect.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      if (body.password === body.currentPassword) {
        return Response.json(
          { error: 'Choose a new Portal PIN / password different from the current one.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const changed = await changeStaffPassword(body.password, { requireMustChange: forcedFirstLogin });
    if (!changed) {
      return Response.json(
        { error: forcedFirstLogin ? 'The initial PIN has already been changed.' : 'Could not update Portal PIN.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return Response.json(
      { ok: true },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': createStaffSessionCookie(cookieIsSecure(request), false),
        },
      }
    );
  } catch (err) {
    return failed('Staff password change', err);
  }
}

export async function DELETE(request) {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': clearStaffSessionCookie(cookieIsSecure(request)),
      },
    }
  );
}
