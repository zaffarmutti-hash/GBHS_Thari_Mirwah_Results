'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

const AUTO_KEY = 'gbhs-qr-automark';

export default function SlipVerifyAttendance({ slip }) {
  const [actor, setActor] = useState(null); // null | { authenticated, role, subject, label }
  const [status, setStatus] = useState(slip.attendance);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [autoMark, setAutoMark] = useState(false);

  const markPresent = useCallback(async () => {
    setBusy(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await fetch('/api/exam-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: slip.token, expectedSubject: slip.subject }),
      });
      const body = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: body.error || 'Could not mark attendance.' });
        return;
      }
      setStatus({
        status: 'P',
        scannedAt: body.record?.scannedAt || new Date().toISOString(),
        scannedBy: body.record?.scannedBy || '',
      });
      setMsg({
        type: 'ok',
        text: body.alreadyMarked
          ? `Already marked PRESENT for ${slip.subject}.`
          : `Marked PRESENT: ${slip.name} (${slip.cls} · Seat ${slip.seat}) for ${slip.subject}!`,
      });
    } catch {
      setMsg({ type: 'err', text: 'Network error while marking attendance.' });
    } finally {
      setBusy(false);
    }
  }, [slip]);

  useEffect(() => {
    let savedAuto = false;
    try {
      savedAuto = localStorage.getItem(AUTO_KEY) === '1';
      setAutoMark(savedAuto);
    } catch {}

    let cancelled = false;
    fetch('/api/exam-attendance?check=1', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setActor(d);
        const canMark =
          d?.authenticated &&
          (d.role === 'staff' || (d.role === 'subject' && d.subject === slip.subject));
        if (canMark && savedAuto && status?.status !== 'P') {
          markPresent();
        }
      })
      .catch(() => {
        if (!cancelled) setActor({ authenticated: false });
      });
    return () => {
      cancelled = true;
    };
  }, [slip.subject, status?.status, markPresent]);

  const toggleAuto = (checked) => {
    setAutoMark(checked);
    try {
      localStorage.setItem(AUTO_KEY, checked ? '1' : '0');
    } catch {}
  };

  if (!actor) return null;

  const canMark =
    actor.authenticated &&
    (actor.role === 'staff' || (actor.role === 'subject' && actor.subject === slip.subject));

  const wrongSubjectTeacher =
    actor.authenticated && actor.role === 'subject' && actor.subject !== slip.subject;

  const portalScanHref = `/portal?scan=${encodeURIComponent(slip.token)}&subject=${encodeURIComponent(slip.subject)}`;

  return (
    <div
      style={{
        marginTop: 18,
        padding: 16,
        borderRadius: 12,
        background: '#f4f9f5',
        border: '1px solid #bcd9c5',
        display: 'grid',
        gap: 10,
      }}
    >
      <b style={{ color: '#01411c' }}>Invigilator Exam Attendance ({slip.subject})</b>

      {canMark ? (
        <>
          <div style={{ fontSize: 13, color: '#2b3a4a' }}>
            Signed in as <b>{actor.label}</b>.
          </div>
          {status?.status === 'P' ? (
            <div style={{ color: '#0c7a3b', fontWeight: 700 }}>
              ✓ Candidate is marked PRESENT for {slip.subject}
              {status.scannedAt ? ` (${new Date(status.scannedAt).toLocaleTimeString('en-GB')})` : ''}.
            </div>
          ) : (
            <button
              type="button"
              onClick={markPresent}
              disabled={busy}
              style={{
                background: '#01411c',
                color: '#fff',
                border: 0,
                borderRadius: 8,
                padding: '10px 16px',
                fontWeight: 700,
                cursor: 'pointer',
                justifySelf: 'start',
              }}
            >
              {busy ? 'Marking Present…' : `✓ Mark Present for ${slip.subject}`}
            </button>
          )}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: '#33415c' }}>
            <input
              type="checkbox"
              checked={autoMark}
              onChange={(e) => toggleAuto(e.target.checked)}
            />
            Auto-mark Present immediately whenever I open an Exam Slip QR on this device
          </label>
          <div>
            <Link href="/portal" style={{ color: '#19376d', fontWeight: 700, fontSize: 13 }}>
              Open continuous camera QR scanner in Portal →
            </Link>
          </div>
        </>
      ) : wrongSubjectTeacher ? (
        <div style={{ color: '#c1121f', fontWeight: 600, fontSize: 13.5 }}>
          ⚠ You are signed in for <b>{actor.subject}</b>, while this QR box is for <b>{slip.subject}</b>. Scan the <b>{actor.subject}</b> QR box on the student&apos;s slip.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          <span style={{ fontSize: 13.5, color: '#33415c' }}>
            Office staff and {slip.subject} teachers can sign in once to mark this student Present and continue scanning the exam hall:
          </span>
          <Link
            href={portalScanHref}
            style={{
              display: 'inline-block',
              background: '#0b2447',
              color: '#fff',
              textDecoration: 'none',
              padding: '9px 15px',
              borderRadius: 8,
              fontWeight: 700,
              justifySelf: 'start',
            }}
          >
            Sign in &amp; Mark Present ({slip.subject}) →
          </Link>
        </div>
      )}

      {msg.text && (
        <div
          style={{
            padding: '6px 12px',
            borderRadius: 8,
            fontWeight: 700,
            fontSize: 13,
            background: msg.type === 'ok' ? '#e8f8ef' : '#fff1f0',
            color: msg.type === 'ok' ? '#0c7a3b' : '#c1121f',
          }}
        >
          {msg.text}
        </div>
      )}
    </div>
  );
}
