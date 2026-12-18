'use client';
import { useState } from 'react';
import { CLASSES } from '../lib/subjects';
import { downloadPdf } from '../lib/download-pdf';

export default function ResultLookup() {
  const [cls, setCls] = useState('X-A');
  const [seat, setSeat] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const search = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setData(null);
    try {
      const res = await fetch(`/api/result?class=${encodeURIComponent(cls)}&seat=${encodeURIComponent(seat.trim())}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Not found');
      setData(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const r = data?.result;
  const badge = !r ? '' : r.result === 'PASS' ? 'pass' : r.result === 'FAIL' ? 'fail' : 'inc';
  const label = !r ? '' : r.result === 'INCOMPLETE' ? 'PENDING' : r.result;

  const downloadResultPdf = async () => {
    if (!r || pdfBusy) return;
    setPdfBusy(true);
    try {
      await downloadPdf({
        url: `/api/result/pdf?class=${encodeURIComponent(r.cls)}&seat=${encodeURIComponent(r.seat || '')}`,
        method: 'GET',
        fallbackName: `gbhs-result-card-${r.cls}-${r.seat || 'student'}.pdf`,
      });
    } catch (err) {
      setError(err.message || 'Could not download the result card PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div>
      <form className="form no-print" onSubmit={search} style={{ marginBottom: 22 }}>
        <label>Class
          <select value={cls} onChange={(e) => setCls(e.target.value)}>
            {CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Seat number
          <input value={seat} onChange={(e) => setSeat(e.target.value)} placeholder="e.g. 901" required />
        </label>
        {error && <div className="err-msg">{error}</div>}
        <button className="btn btn-gold" disabled={busy} type="submit">{busy ? 'Searching…' : 'Show result card'}</button>
      </form>

      {r && (
        <article className="result-card">
          <header>
            <div>
              <div className="kicker">{data.cfg.exam}</div>
              <h2>{data.cfg.school}</h2>
            </div>
            <span className={'badge ' + badge}>{label}</span>
          </header>
          <div className="meta-row">
            <div><span>Student</span><b>{r.name}</b></div>
            <div><span>Father</span><b>{r.father || '—'}</b></div>
            <div><span>Class</span><b>{r.cls}</b></div>
            <div><span>Seat</span><b>{r.seat || '—'}</b></div>
          </div>
          <table className="result-table">
            <thead>
              <tr><th>Subject</th><th>Max</th><th>Obtained</th><th>Status</th></tr>
            </thead>
            <tbody>
              {r.papers.map((p) => (
                <tr key={p.subject}>
                  <td>{p.subject}</td>
                  <td>{p.max ?? data.cfg.max}</td>
                  <td className={p.fail ? 'fail-mark' : ''}>{p.mark === 'A' ? 'Absent' : p.mark || '—'}</td>
                  <td>{p.mark === '' ? 'Pending' : p.fail ? 'Fail' : 'Pass'}</td>
                </tr>
              ))}
              <tr>
                <td><b>Total</b></td>
                <td><b>{r.maxTotal}</b></td>
                <td><b>{r.total} / {r.maxTotal}</b></td>
                <td></td>
              </tr>
            </tbody>
          </table>
          <div className="meta-row">
            <div><span>Percentage</span><b>{r.result === 'INCOMPLETE' ? '—' : r.pct.toFixed(1) + '%'}</b></div>
            <div><span>Grade</span><b>{r.grade}</b></div>
            <div><span>Remarks</span><b>{r.remark || 'Awaiting complete marks'}</b></div>
            <div><span>Failed in</span><b>{r.fails.length ? r.fails.join(', ') : '—'}</b></div>
          </div>
          <p className="no-print" style={{ marginTop: 16 }}>
            <button className="btn btn-line" type="button" disabled={pdfBusy} onClick={downloadResultPdf}>
              {pdfBusy ? 'Preparing PDF…' : 'Download result card (PDF)'}
            </button>
          </p>
        </article>
      )}
    </div>
  );
}
