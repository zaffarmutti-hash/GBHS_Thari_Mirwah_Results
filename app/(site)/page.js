import Link from 'next/link';
import { CAMPUS, NOTICES, PILLARS, PROGRAMMES, SCHOOL, STATS } from '../../lib/school';

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div>
            <div className="kicker">{SCHOOL.district} · Government school</div>
            <h1>{SCHOOL.name}, {SCHOOL.place}.</h1>
            <p className="lead">
              A boys’ high school for Classes VI–X: morning assembly, a full subject load, and an examination office that prints the result the family takes home.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-gold" href="/admissions">Admission enquiry</Link>
              <Link className="btn btn-ghost" href="/results">Look up a result</Link>
            </div>
          </div>
          <aside className="hero-panel">
            <h3>This year at a glance</h3>
            <div className="stat-grid">
              {STATS.map((s) => (
                <div className="stat" key={s.l}>
                  <b>{s.n}</b>
                  <span>{s.l}<br />{s.s}</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="section-head">
            <div>
              <div className="kicker">The school</div>
              <h2>Built for the boys of Thari Mirwah.</h2>
            </div>
            <p className="lede">
              {SCHOOL.mottoEn}. The day begins on the assembly ground and ends with homework, not with a slogan. Parents meet class teachers; the office keeps the register.
            </p>
          </div>
          <div className="cards-3">
            {PILLARS.map((p, i) => (
              <article className="site-card" key={p.t}>
                <div className="num">0{i + 1}</div>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band band-alt">
        <div className="wrap">
          <div className="section-head">
            <div>
              <div className="kicker">Academics</div>
              <h2>From middle school to matric.</h2>
            </div>
            <p><Link className="btn btn-line" href="/academics">Full subject lists</Link></p>
          </div>
          <div className="programmes">
            {PROGRAMMES.map((p) => (
              <article className="prog" key={p.band}>
                <div>
                  <div className="num">{p.years}</div>
                  <h3>{p.band}</h3>
                </div>
                <div>
                  <p>{p.lead}</p>
                  <div className="chips">{p.subjects.map((s) => <span className="site-chip" key={s}>{s}</span>)}</div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <div>
            <div className="kicker">Campus</div>
            <h2 style={{ fontFamily: 'var(--serif)', fontSize: 40, margin: '8px 0 12px' }}>Eleven sections, one ground.</h2>
            <p className="lede">VI-A through X-B share the same yard, laboratory block and office. {CAMPUS[0].d}</p>
            <p style={{ marginTop: 18 }}><Link className="btn btn-dark" href="/campus">See the campus</Link></p>
          </div>
          <div>
            <div className="kicker">Notices</div>
            {NOTICES.slice(0, 3).map((n) => (
              <article className="notice" key={n.t}>
                <div>
                  <span className="tag">{n.tag}</span>
                  <div style={{ marginTop: 8, color: 'var(--muted)' }}>{n.date}</div>
                </div>
                <div>
                  <h3 style={{ fontFamily: 'var(--serif)', margin: '0 0 6px' }}>{n.t}</h3>
                  <p style={{ margin: 0, color: 'var(--muted)' }}>{n.d}</p>
                </div>
              </article>
            ))}
            <p><Link href="/notices">All notices →</Link></p>
          </div>
        </div>
      </section>
    </>
  );
}
