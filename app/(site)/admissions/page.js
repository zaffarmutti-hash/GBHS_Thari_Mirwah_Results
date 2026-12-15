import InquiryForm from '../../../components/InquiryForm';
import { STEPS } from '../../../lib/school';

export const metadata = { title: 'Admissions' };

export default function AdmissionsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Admissions</div>
          <h1>Bring the boy, the papers, and a parent.</h1>
          <p className="lede">
            Admissions for Classes VI–X are handled in the headmaster’s office during school hours. Seats in a section are limited. Send a message below if you cannot visit today.
          </p>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <div className="steps">
            {STEPS.map((s) => (
              <article className="step" key={s.n}>
                <b>{s.n}</b>
                <div>
                  <h3 style={{ fontFamily: 'var(--serif)', margin: 0 }}>{s.t}</h3>
                  <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>{s.d}</p>
                </div>
              </article>
            ))}
          </div>
          <InquiryForm />
        </div>
      </section>
    </>
  );
}
