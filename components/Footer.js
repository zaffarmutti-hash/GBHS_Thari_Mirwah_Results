import Link from 'next/link';
import { SCHOOL } from '../lib/school';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap foot-grid">
        <div>
          <h4>{SCHOOL.full}</h4>
          <p>{SCHOOL.mottoEn}. A government boys high school for Classes VI–X in {SCHOOL.place}, {SCHOOL.district}.</p>
        </div>
        <div>
          <h4>Visit</h4>
          <p>{SCHOOL.address}</p>
          <p>{SCHOOL.hours}</p>
        </div>
        <div>
          <h4>School</h4>
          <p><Link href="/academics">Academics</Link></p>
          <p><Link href="/results">Look up a result</Link></p>
          <p><Link href="/contact">Office & contact</Link></p>
          <p><Link href="/portal">Staff portal</Link></p>
        </div>
      </div>
      <div className="wrap legal">© {new Date().getFullYear()} {SCHOOL.full}. Result records are issued by the examination office.</div>
    </footer>
  );
}
