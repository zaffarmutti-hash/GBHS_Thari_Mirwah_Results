import { PROGRAMMES } from '../../../lib/school';

export const metadata = { title: 'Academics' };

export default function AcademicsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Academics</div>
          <h1>The same subjects the board will ask for.</h1>
          <p className="lede">
            Middle school keeps a wide table. Classes IX and X narrow to the science group, with language papers that change by year — Sindhi and Islamiat in IX, Urdu and Pakistan Studies in X.
          </p>
        </div>
      </section>
      <section className="band">
        <div className="wrap programmes">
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
          <article className="site-card">
            <h3>Assessment</h3>
            <p>
              Each examination is marked out of 100 unless the office sets otherwise. Pass mark follows school policy (default 33%). Grades run A-1 through E, with F below pass. Absent is recorded as A. Complete results print as class sheets (landscape) and individual cards (two per page) from the staff portal.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
