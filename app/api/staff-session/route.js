import {
  clearStaffSessionCookie,
  createStaffSessionCookie,
  isStaffAuthConfigured,
  isStaffAuthenticated,
  verifyStaffPin,
} from '../../../lib/staff-auth';

export const dynamic = 'force-dynamic';

function cookieIsSecure(request) {
  return new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production';
}

export async function GET(request) {
  if (!isStaffAuthConfigured()) {
    return Response.json(
      { error: 'Staff authentication is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return Response.json(
    { authenticated: isStaffAuthenticated(request) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request) {
  if (!isStaffAuthConfigured()) {
    return Response.json(
      { error: 'Staff authentication is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  if (!verifyStaffPin(body?.pin)) {
    return Response.json(
      { error: 'Incorrect staff PIN.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': createStaffSessionCookie(cookieIsSecure(request)),
      },
    }
  );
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
