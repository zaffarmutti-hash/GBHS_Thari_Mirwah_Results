import { NOTICES } from '../../../lib/school';

export const metadata = { title: 'Notices' };

export default function NoticesPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Notices</div>
          <h1>What the school is doing this term.</h1>
          <p className="lede">Date sheets, parent meetings and admission notes. Printed circulars in the office still count as the official copy.</p>
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          {NOTICES.map((n) => (
            <article className="notice" key={n.t}>
              <div>
                <span className="tag">{n.tag}</span>
                <div style={{ marginTop: 8, color: 'var(--muted)' }}>{n.date}</div>
              </div>
              <div>
                <h3 style={{ fontFamily: 'var(--serif)', margin: '0 0 6px', fontSize: 26 }}>{n.t}</h3>
                <p style={{ margin: 0, color: 'var(--muted)' }}>{n.d}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
