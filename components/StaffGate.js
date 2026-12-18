import Link from 'next/link';
import { SCHOOL } from '../lib/school';
import { ALL_SUBJECTS } from '../lib/subjects';

export default function StaffGate({
  password,
  setPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  loginMode = 'office',
  setLoginMode,
  loginSubject = 'Urdu',
  setLoginSubject,
  teacherIdentifier = '',
  setTeacherIdentifier,
  error,
  checking,
  mustChange,
  onUnlock,
  onUnlockSubject,
  onUnlockTeacher,
  onChangePassword,
}) {
  const isSubject = !mustChange && loginMode === 'subject';
  const isTeacher = !mustChange && loginMode === 'teacher';
  const handleSubmit = mustChange
    ? onChangePassword
    : isTeacher
      ? onUnlockTeacher
      : isSubject
        ? onUnlockSubject
        : onUnlock;

  return (
    <div className="portal-root">
      <div className="gate">
        <div className="gate-banner">
          <div className="gate-crest" aria-hidden>PK</div>
          <p className="gate-gov">{SCHOOL.province}</p>
          <p className="gate-dept">{SCHOOL.department}</p>
        </div>
        <form className="gate-card" onSubmit={handleSubmit}>
          <div className="gate-school">
            <b>{SCHOOL.name}</b>
            <span>{SCHOOL.place}, {SCHOOL.district}</span>
            <span>SEMIS {SCHOOL.semis}</span>
          </div>

          {!mustChange && setLoginMode && (
            <div className="pills" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={'pill ' + (loginMode === 'office' ? 'on' : '')}
                onClick={() => setLoginMode('office')}
              >
                Office / Admin
              </button>
              <button
                type="button"
                className={'pill ' + (loginMode === 'teacher' ? 'on' : '')}
                onClick={() => setLoginMode('teacher')}
              >
                Teacher (View &amp; QR)
              </button>
              <button
                type="button"
                className={'pill ' + (loginMode === 'subject' ? 'on' : '')}
                onClick={() => setLoginMode('subject')}
              >
                Subject Marks
              </button>
            </div>
          )}

          <h1>
            {mustChange
              ? 'Change your Portal PIN'
              : isTeacher
                ? 'Teacher View & QR Attendance'
                : isSubject
                  ? 'Subject Teacher Marks'
                  : 'Secured staff portal'}
          </h1>
          <p>
            {mustChange
              ? 'First sign-in requires changing the temporary PIN. Set a new Portal PIN or password (at least 6 characters) before continuing to school records.'
              : isTeacher
                ? 'Sign in with your Personal ID (PID) and Teacher PIN for view-only access to all classes, marksheets, and General Register — plus Web Browser QR scanning to mark and download exam attendance.'
                : isSubject
                  ? 'Select your subject and enter your Subject Teacher PIN. You can set the paper total; passing is always 33% of that total. Students appear in GR / seat ascending order.'
                  : 'General Register, teachers’ service records, identity cards, and examination office. Authorised school staff only.'}
          </p>
          {checking ? (
            <p>Checking session…</p>
          ) : mustChange ? (
            <>
              <label>
                New Portal PIN / password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoFocus
                  required
                />
              </label>
              <label>
                Confirm new Portal PIN / password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new PIN / password"
                  required
                />
              </label>
              {error && <div className="warn">⚠ {error}</div>}
              <button className="pri" type="submit">Save new PIN and continue</button>
            </>
          ) : isTeacher ? (
            <>
              <label>
                Personal ID (PID) or Full Name
                <input
                  type="text"
                  autoComplete="username"
                  maxLength={120}
                  value={teacherIdentifier}
                  onChange={(e) => setTeacherIdentifier && setTeacherIdentifier(e.target.value)}
                  placeholder="e.g. 10304477 or ANSAR ALI"
                  autoFocus={!teacherIdentifier}
                />
              </label>
              <label>
                Teacher PIN
                <input
                  type="password"
                  autoComplete="current-password"
                  minLength={4}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your Teacher PIN"
                  autoFocus={Boolean(teacherIdentifier)}
                  required
                />
              </label>
              {error && <div className="warn">⚠ {error}</div>}
              <button className="pri" type="submit">
                Open Teacher Portal &amp; Browser QR Scanner
              </button>
              <p className="hint">
                View-only mode: marksheets, class rosters, and General Register cannot be edited. Live web browser QR scanning and attendance PDF downloads are enabled.
              </p>
            </>
          ) : isSubject ? (
            <>
              <label>
                Subject
                <select
                  style={{ width: '100%', margin: '8px 0 14px' }}
                  value={loginSubject}
                  onChange={(e) => setLoginSubject && setLoginSubject(e.target.value)}
                >
                  {ALL_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Subject Teacher PIN
                <input
                  type="password"
                  autoComplete="current-password"
                  minLength={4}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={`Enter ${loginSubject} teacher PIN`}
                  autoFocus
                  required
                />
              </label>
              {error && <div className="warn">⚠ {error}</div>}
              <button className="pri" type="submit">Open {loginSubject} marks sheet</button>
              <p className="hint">Subject PINs are issued by the Examination Office under Subject PINs. You will only see and edit {loginSubject} marks.</p>
            </>
          ) : (
            <>
              <label>
                Portal PIN / password
                <input
                  type="password"
                  autoComplete="current-password"
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  required
                />
              </label>
              {error && <div className="warn">⚠ {error}</div>}
              <button className="pri" type="submit">Unlock office</button>
              <p className="hint">Your session expires after 8 hours or when you lock the portal. You can change the Portal PIN anytime under Settings / Backup.</p>
            </>
          )}
          <p className="gate-legal">Unauthorised use of school records is prohibited. Keep passwords and student data confidential.</p>
          <Link className="site-link" href="/">← Back to school website</Link>
        </form>
      </div>
    </div>
  );
}
