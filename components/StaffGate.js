import Link from 'next/link';
import { SCHOOL } from '../lib/school';

export default function StaffGate({
  password,
  setPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  error,
  checking,
  mustChange,
  onUnlock,
  onChangePassword,
}) {
  return (
    <div className="portal-root">
      <div className="gate">
        <div className="gate-banner">
          <div className="gate-crest" aria-hidden>PK</div>
          <p className="gate-gov">{SCHOOL.province}</p>
          <p className="gate-dept">{SCHOOL.department}</p>
        </div>
        <form className="gate-card" onSubmit={mustChange ? onChangePassword : onUnlock}>
          <div className="gate-school">
            <b>{SCHOOL.name}</b>
            <span>{SCHOOL.place}, {SCHOOL.district}</span>
            <span>SEMIS {SCHOOL.semis}</span>
          </div>
          <h1>{mustChange ? 'Change your Portal PIN' : 'Secured staff portal'}</h1>
          <p>
            {mustChange
              ? 'First sign-in requires changing the temporary PIN. Set a new Portal PIN or password (at least 6 characters) before continuing to school records.'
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
