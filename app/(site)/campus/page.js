import { CAMPUS, SCHOOL } from '../../../lib/school';

export const metadata = { title: 'Campus' };

export default function CampusPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Campus</div>
          <h1>Ground, rooms, lab, field.</h1>
          <p className="lede">{SCHOOL.address}. Visitors report to the office first. {SCHOOL.hours}.</p>
        </div>
      </section>
      <section className="band">
        <div className="wrap campus-grid">
          {CAMPUS.map((c) => (
            <article className="campus-card" key={c.t}>
              <h3>{c.t}</h3>
              <p>{c.d}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
