'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { fetchWithGeofenceRetry } from '../lib/client-geo';

const AUTO_KEY = 'gbhs-qr-automark-subject-pin';

export default function SlipVerifyAttendance({ slip }) {
  const initialSchedule = useMemo(() => (Array.isArray(slip.schedule) ? slip.schedule : []), [slip.schedule]);
  const [actor, setActor] = useState(null); // null | { authenticated, role, subject, label }
  const [schedule, setSchedule] = useState(initialSchedule);
  const [selectedSubject, setSelectedSubject] = useState(
    slip.suggestedSubject || initialSchedule[0]?.subject || ''
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [autoMarkSubjectPin, setAutoMarkSubjectPin] = useState(false);

  const markPresentFor = useCallback(
    async (subjectToMark) => {
      const sub = String(subjectToMark || '').trim();
      if (!sub) {
        setMsg({ type: 'err', text: 'Select a subject from the timetable first.' });
        return;
      }
      setBusy(true);
      setMsg({ type: '', text: '' });
      try {
        const { res, body } = await fetchWithGeofenceRetry('/api/exam-attendance', {
          method: 'POST',
          payload: { token: slip.token, subject: sub },
        });
        if (!res.ok) {
          setMsg({ type: 'err', text: body.error || 'Could not mark attendance.' });
          return;
        }
        const nowIso = body.record?.scannedAt || new Date().toISOString();
        const whoLbl = body.record?.scannedBy || '';
        setSchedule((prev) =>
          prev.map((item) =>
            item.subject === sub
              ? {
                  ...item,
                  attendance: { status: 'P', scannedAt: nowIso, scannedBy: whoLbl, method: 'qr' },
                }
              : item
          )
        );
        setMsg({
          type: 'ok',
          text: body.alreadyMarked
            ? `Already marked PRESENT for ${sub}.`
            : `✓ Marked PRESENT: ${slip.name} (${slip.cls} · Seat ${slip.seat}) for ${sub}!`,
        });
            } catch (err) {
        setMsg({ type: 'err', text: err?.message || 'Network error while marking attendance.' });
      } finally {
        setBusy(false);
      }
    },
    [slip]
  );

  useEffect(() => {
    let savedAuto = false;
    try {
      savedAuto = localStorage.getItem(AUTO_KEY) === '1';
      setAutoMarkSubjectPin(savedAuto);
    } catch {}

    let cancelled = false;
    fetch('/api/exam-attendance?check=1', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setActor(d);
        if (d?.authenticated && d.role === 'subject' && d.subject) {
          const validForStudent = initialSchedule.some((s) => s.subject === d.subject);
          if (validForStudent) {
            setSelectedSubject(d.subject);
            const existing = initialSchedule.find((s) => s.subject === d.subject)?.attendance;
            if (savedAuto && existing?.status !== 'P') {
              markPresentFor(d.subject);
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setActor({ authenticated: false });
      });
    return () => {
      cancelled = true;
    };
  }, [initialSchedule, markPresentFor]);

  const toggleAuto = (checked) => {
    setAutoMarkSubjectPin(checked);
    try {
      localStorage.setItem(AUTO_KEY, checked ? '1' : '0');
    } catch {}
  };

  const selectedItem = schedule.find((s) => s.subject === selectedSubject) || null;
  const subjectTeacherInvalid =
    actor?.authenticated &&
    actor.role === 'subject' &&
    !schedule.some((s) => s.subject === actor.subject);

  const canMark =
    actor?.authenticated &&
    (actor.role === 'staff' ||
      actor.role === 'teacher' ||
      (actor.role === 'subject' && !subjectTeacherInvalid));

  const portalScanHref = selectedSubject
    ? `/portal?scan=${encodeURIComponent(slip.token)}&subject=${encodeURIComponent(selectedSubject)}`
    : `/portal?scan=${encodeURIComponent(slip.token)}`;

  return (
    <div style={{ marginTop: 18, display: 'grid', gap: 16 }}>
      {/* Subject Timetable & Attendance Status Table */}
      <div>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, color: '#0b2447' }}>
          Subject Timetable &amp; Attendance ({slip.cls})
        </h3>
        <table className="result-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Subject</th>
              <th>Date &amp; Timing</th>
              <th>Attendance</th>
            </tr>
          </thead>
          <tbody>
            {schedule.map((item, idx) => {
              const st = item.attendance?.status || '';
              return (
                <tr
                  key={item.subject}
                  style={item.isToday ? { background: '#eefaf2' } : undefined}
                >
                  <td>{idx + 1}</td>
                  <td>
                    <b>{item.subject}</b>
                    {item.isToday && (
                      <span
                        style={{
                          marginLeft: 6,
                          padding: '1px 7px',
                          borderRadius: 999,
                          background: '#01411c',
                          color: '#fff',
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                      >
                        TODAY
                      </span>
                    )}
                  </td>
                  <td style={{ fontSize: 13 }}>
                    {item.examDateFormatted} · {item.examTime}
                  </td>
                  <td>
                    {st === 'P' ? (
                      <b style={{ color: '#0c7a3b' }}>
                        ✓ PRESENT
                        {item.attendance?.scannedAt
                          ? ` (${new Date(item.attendance.scannedAt).toLocaleTimeString('en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })})`
                          : ''}
                      </b>
                    ) : st === 'A' ? (
                      <b style={{ color: '#c1121f' }}>ABSENT</b>
                    ) : (
                      <span style={{ color: '#6b7690' }}>Not marked</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Invigilator Subject Selection & Mark Present Box */}
      {actor && (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            background: '#f4f9f5',
            border: '1px solid #bcd9c5',
            display: 'grid',
            gap: 12,
          }}
        >
          <b style={{ color: '#01411c', fontSize: 15 }}>
            Invigilator Attendance — Select Subject Paper
          </b>

          {subjectTeacherInvalid ? (
            <div style={{ color: '#c1121f', fontWeight: 600, fontSize: 13.5 }}>
              ⚠ You are signed in as <b>{actor.subject}</b> teacher, and <b>{actor.subject}</b> is not a subject in Class <b>{slip.cls}</b>.
            </div>
          ) : (
            <>
              {actor.role !== 'subject' && (
                <div style={{ display: 'grid', gap: 6 }}>
                  <span style={{ fontSize: 13, color: '#33415c', fontWeight: 600 }}>
                    Choose today&apos;s paper according to the Class {slip.cls} timetable:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {schedule.map((item, idx) => {
                      const active = selectedSubject === item.subject;
                      const isPresent = item.attendance?.status === 'P';
                      return (
                        <button
                          key={item.subject}
                          type="button"
                          onClick={() => {
                            setSelectedSubject(item.subject);
                            setMsg({ type: '', text: '' });
                          }}
                          style={{
                            padding: '7px 11px',
                            borderRadius: 9,
                            border: active ? '2px solid #01411c' : '1px solid #bfd2c5',
                            background: active ? '#01411c' : isPresent ? '#e8f8ef' : '#fff',
                            color: active ? '#fff' : '#0b2447',
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          {idx + 1}. {item.subject}
                          {item.isToday ? ' · TODAY' : item.examDate ? ` · ${item.examDateFormatted}` : ''}
                          {isPresent ? ' ✓' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {canMark ? (
                <>
                  <div style={{ fontSize: 13, color: '#2b3a4a' }}>
                    Signed in as <b>{actor.label}</b> · Selected paper:{' '}
                    <b>{selectedSubject || '—'}</b>
                    {selectedItem?.examDate ? ` (${selectedItem.examDateFormatted})` : ''}
                  </div>

                  {selectedItem?.attendance?.status === 'P' ? (
                    <div style={{ color: '#0c7a3b', fontWeight: 700 }}>
                      ✓ {slip.name} is already marked PRESENT for {selectedSubject}.
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markPresentFor(selectedSubject)}
                      disabled={busy || !selectedSubject}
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
                      {busy ? 'Marking Present…' : `✓ Mark Present for ${selectedSubject}`}
                    </button>
                  )}

                  {actor.role === 'subject' && (
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: '#33415c' }}>
                      <input
                        type="checkbox"
                        checked={autoMarkSubjectPin}
                        onChange={(e) => toggleAuto(e.target.checked)}
                      />
                      Auto-mark Present for {actor.subject} whenever I open an Exam Slip QR on this phone
                    </label>
                  )}

                  <div>
                    <Link href="/portal" style={{ color: '#19376d', fontWeight: 700, fontSize: 13 }}>
                      Open continuous camera QR scanner in Portal →
                    </Link>
                  </div>
                </>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  <span style={{ fontSize: 13.5, color: '#33415c' }}>
                    Sign in once with your Teacher PIN, Subject PIN, or Office PIN to mark this candidate Present:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <Link
                      href={`${portalScanHref}&mode=teacher`}
                      style={{
                        display: 'inline-block',
                        background: '#01411c',
                        color: '#fff',
                        textDecoration: 'none',
                        padding: '9px 15px',
                        borderRadius: 8,
                        fontWeight: 700,
                      }}
                    >
                      Sign in with Teacher PIN &amp; Mark Present{selectedSubject ? ` (${selectedSubject})` : ''} →
                    </Link>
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
                      }}
                    >
                      Office / Subject Login →
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}

          {msg.text && (
            <div
              style={{
                padding: '7px 12px',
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
      )}
    </div>
  );
}
