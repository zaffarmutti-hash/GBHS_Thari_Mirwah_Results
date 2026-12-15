import InquiryForm from '../../../components/InquiryForm';
import { SCHOOL } from '../../../lib/school';

export const metadata = { title: 'Contact' };

export default function ContactPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Contact</div>
          <h1>The office is open while the school is in session.</h1>
          <p className="lede">{SCHOOL.hours}. For results already declared, use seat-number lookup. For marks entry, staff use the portal.</p>
        </div>
      </section>
      <section className="band">
        <div className="wrap split">
          <div className="site-card">
            <h3>Address</h3>
            <p>{SCHOOL.address}</p>
            <p style={{ marginTop: 12 }}><b>Email</b><br />{SCHOOL.email}</p>
            <p style={{ marginTop: 12 }}><b>Hours</b><br />{SCHOOL.hours}</p>
            <p style={{ marginTop: 12 }}>Update the phone number in school settings when the office line is confirmed.</p>
          </div>
          <InquiryForm />
        </div>
      </section>
    </>
  );
}
