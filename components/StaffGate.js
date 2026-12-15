import Link from 'next/link';
import { SCHOOL } from '../lib/school';

export default function StaffGate({ pin, setPin, pinErr, checking, onUnlock }) {
  return (
    <div className="portal-root">
      <div className="gate">
        <div className="gate-banner">
          <div className="gate-crest" aria-hidden>PK</div>
          <p className="gate-gov">{SCHOOL.province}</p>
          <p className="gate-dept">{SCHOOL.department}</p>
        </div>
        <form className="gate-card" onSubmit={onUnlock}>
          <div className="gate-school">
            <b>{SCHOOL.name}</b>
            <span>{SCHOOL.place}, {SCHOOL.district}</span>
            <span>SEMIS {SCHOOL.semis}</span>
          </div>
          <h1>Secured staff portal</h1>
          <p>General Register, teachers’ service records, identity cards, and examination office. Authorised school staff only.</p>
          {checking ? (
            <p>Checking session…</p>
          ) : (
            <>
              <label>
                Staff PIN
                <input
                  type="password"
                  autoComplete="current-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  autoFocus
                />
              </label>
              {pinErr && <div className="warn">⚠ {pinErr}</div>}
              <button className="pri" type="submit">Unlock office</button>
              <p className="hint">Your session expires after 8 hours or when you lock the portal. Contact the school administrator if you cannot sign in.</p>
            </>
          )}
          <p className="gate-legal">Unauthorised use of school records is prohibited. Keep PINs and student data inside the office.</p>
          <Link className="site-link" href="/">← Back to school website</Link>
        </form>
      </div>
    </div>
  );
}
