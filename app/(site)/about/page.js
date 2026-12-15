import { LEADERSHIP, SCHOOL } from '../../../lib/school';

export const metadata = { title: 'About' };

export default function AboutPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / About</div>
          <h1>A government boys high school, still a neighbourhood school.</h1>
          <p className="lede">
            {SCHOOL.full} stands in {SCHOOL.place}, {SCHOOL.district}. Boys enter at Class VI and leave after matric, carrying a result card issued by this office — not a brochure.
          </p>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <div className="prose">
            <h2>What we are for</h2>
            <p>
              The school exists so the boys of Thari Mirwah can complete a full middle-to-matric education without leaving home. English, Urdu, Sindhi, mathematics, science and Islamiat are taught in the same building as assembly, sport and the examination register.
            </p>
            <p className="quote">“{SCHOOL.motto}” — {SCHOOL.mottoEn}.</p>
            <p>
              We do not pretend to be a private academy. We are a government high school: class teachers, a headmaster’s office, a date sheet, and parents who know where to come when a boy is absent.
            </p>
          </div>
          <div>
            {LEADERSHIP.map((p) => (
              <article className="step" key={p.role}>
                <b>•</b>
                <div>
                  <h3 style={{ fontFamily: 'var(--serif)', margin: 0 }}>{p.role}</h3>
                  <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>{p.focus}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
