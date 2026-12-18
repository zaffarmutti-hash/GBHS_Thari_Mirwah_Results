import { resolveVerifiedDocument } from '../../../lib/doc-lookup';
import SlipVerifyAttendance from '../../../components/SlipVerifyAttendance';

export const metadata = { title: 'Verify document' };

export default async function VerifyPage({ searchParams }) {
  const params = await searchParams;
  const token = String(params?.t || '').trim();
  const result = token
    ? await resolveVerifiedDocument(token)
    : { ok: false, error: 'Scan a QR code from an official GBHS PDF, or open the link printed on the document.' };

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Verify</div>
          <h1>Official document verification.</h1>
          <p className="lede">
            QR codes on school leaving certificates, registers, lists, ID cards and result cards open this page. A valid code means the PDF was issued by GBHS Thari Mirwah.
          </p>
        </div>
      </section>
      <section className="band">
        <div className="wrap" style={{ maxWidth: 720 }}>
          {result.ok ? (
            <article className="site-card">
              <div className="kicker">Verified</div>
              <h2>{result.title}</h2>
              <p>{result.school} · SEMIS {result.semis}</p>
              <table className="result-table">
                <tbody>
                  {(result.fields || []).map(([k, v]) => (
                    <tr key={k}>
                      <th>{k}</th>
                      <td>{v || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {result.note && <p style={{ marginTop: 16 }}>{result.note}</p>}
              {result.slip && <SlipVerifyAttendance slip={result.slip} />}
            </article>
          ) : (
            <article className="site-card">
              <h2>Not verified</h2>
              <p>{result.error}</p>
            </article>
          )}
        </div>
      </section>
    </>
  );
}
