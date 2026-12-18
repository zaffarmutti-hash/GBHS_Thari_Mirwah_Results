import test from 'node:test';
import assert from 'node:assert/strict';

process.env.STAFF_SESSION_SECRET ||= 'test-secret-for-gbhs-thari-mirwah-results-2026-27-key';

const {
  haversineMeters,
  normalizeGeofenceSettings,
  evaluateGeofence,
} = await import('../lib/geofence.js');

const {
  createTeacherSessionCookie,
  clearTeacherSessionCookie,
  parseTeacherCookieId,
} = await import('../lib/teacher-auth.js');

const { isStaffAuthenticated } = await import('../lib/staff-auth.js');
const { POST: postTeacherPins, DELETE: deleteTeacherPins } = await import('../app/api/teacher-pins/route.js');
const { PUT: putGeofence } = await import('../app/api/geofence/route.js');

function fakeRequestWithCookies(cookieMap = {}, body = {}) {
  return {
    url: 'https://gbhsmirwahresult.vercel.app/api/test',
    cookies: {
      get(name) {
        return cookieMap[name] ? { name, value: cookieMap[name] } : undefined;
      },
    },
    async json() {
      return body;
    },
  };
}

test('Teacher session HMAC cookie signs, parses, rejects tampering, and clears cleanly', () => {
  const header = createTeacherSessionCookie('t-sr002', true);
  assert.match(header, /^gbhs_teacher_session=[^;]+; Path=\/; Max-Age=28800; HttpOnly; SameSite=Strict; Secure$/);

  const rawValue = header.split(';')[0].split('=')[1];
  const req = fakeRequestWithCookies({ gbhs_teacher_session: rawValue });
  assert.equal(parseTeacherCookieId(req), 't-sr002');

  // Tampered signature must return null
  const tampered = rawValue.slice(0, -3) + 'xyz';
  const badReq = fakeRequestWithCookies({ gbhs_teacher_session: tampered });
  assert.equal(parseTeacherCookieId(badReq), null);

  const cleared = clearTeacherSessionCookie(true);
  assert.match(cleared, /Max-Age=0/);
});

test('Teacher PIN cookie never grants Office Staff write privileges', async () => {
  const header = createTeacherSessionCookie('t-sr002', true);
  const rawValue = header.split(';')[0].split('=')[1];
  const req = fakeRequestWithCookies(
    { gbhs_teacher_session: rawValue },
    { enabled: false }
  );

  // isStaffAuthenticated guards PATCH/PUT on /api/state, /api/office, /api/exam-timetable, /api/teacher-pins, /api/geofence
  assert.equal(isStaffAuthenticated(req), false);

  const r1 = await postTeacherPins(req);
  assert.equal(r1.status, 401);

  const r2 = await deleteTeacherPins(req);
  assert.equal(r2.status, 401);

  const r3 = await putGeofence(req);
  assert.equal(r3.status, 401);
});

test('Campus GPS geofencing Haversine distance and scope checks behave accurately', () => {
  // Approximate Thari Mirwah coordinates
  const campus = { lat: 27.0685, lng: 68.4042 };

  // Same point => 0 meters
  assert.equal(Math.round(haversineMeters(campus.lat, campus.lng, campus.lat, campus.lng)), 0);

  // Disabled geofence allows without coordinates
  const offCfg = normalizeGeofenceSettings({ enabled: false, ...campus, radiusMeters: 250 });
  assert.equal(evaluateGeofence(offCfg, null, 'attendance').allowed, true);

  // Enabled for attendance only: login allowed without GPS, attendance requires GPS
  const attCfg = normalizeGeofenceSettings({
    enabled: true,
    ...campus,
    radiusMeters: 250,
    scope: 'attendance',
  });
  assert.equal(evaluateGeofence(attCfg, null, 'login').allowed, true);

  const missingGeo = evaluateGeofence(attCfg, null, 'attendance');
  assert.equal(missingGeo.allowed, false);
  assert.equal(missingGeo.code, 'GEOFENCE_REQUIRED');

  // ~90m north (~0.00081 deg latitude) => INSIDE 250m radius
  const insideCheck = evaluateGeofence(
    attCfg,
    { lat: campus.lat + 0.00081, lng: campus.lng, accuracy: 15 },
    'attendance'
  );
  assert.equal(insideCheck.allowed, true);
  assert.ok(insideCheck.distanceMeters >= 80 && insideCheck.distanceMeters <= 105);

  // ~1.5 km away (~0.0135 deg latitude) => OUTSIDE 250m radius
  const outsideCheck = evaluateGeofence(
    attCfg,
    { lat: campus.lat + 0.0135, lng: campus.lng, accuracy: 20 },
    'attendance'
  );
  assert.equal(outsideCheck.allowed, false);
  assert.equal(outsideCheck.code, 'OUTSIDE_GEOFENCE');
  assert.ok(outsideCheck.distanceMeters > 1400);

  // Scope === 'both' also enforces geofence on login
  const bothCfg = normalizeGeofenceSettings({
    enabled: true,
    ...campus,
    radiusMeters: 250,
    scope: 'both',
  });
  const blockedLogin = evaluateGeofence(bothCfg, null, 'login');
  assert.equal(blockedLogin.allowed, false);
  assert.equal(blockedLogin.code, 'GEOFENCE_REQUIRED');
});
