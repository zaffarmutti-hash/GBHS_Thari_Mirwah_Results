'use client';

import { useEffect, useMemo, useState } from 'react';
import { downloadPdf } from '../lib/download-pdf';
import { CLASSES, subjectsFor } from '../lib/subjects';
import QrAttendanceScanner from './QrAttendanceScanner';

const LEVELS = ['VI', 'VII', 'VIII', 'IX', 'X'];
const JUNIOR_LEVELS = ['VI', 'VII', 'VIII'];

function weekdayOf(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
}

function defaultTimetableState() {
  const out = {};
  for (const lv of LEVELS) {
    out[lv] = subjectsFor(`${lv}-A`).map((sub, i) => ({
      classLevel: lv,
      subject: sub,
      sortOrder: i + 1,
      examDate: '',
      examTime: '09:00 AM - 12:00 PM',
      room: '',
    }));
  }
  return out;
}

export default function ExamSlipsManager({
  cls,
  studentsByClass,
  initialSubTab = 'slips',
  initialScanToken = '',
  initialScanSubject = '',
  onConsumedScanToken,
}) {
  const [subTab, setSubTab] = useState(initialScanToken ? 'scan' : initialSubTab);
  const [timetable, setTimetable] = useState(defaultTimetableState);
  const [level, setLevel] = useState(() => {
    const lv = String(cls || 'VI-A').split('-')[0].toUpperCase();
    return LEVELS.includes(lv) ? lv : 'VI';
  });
  const [ttSaving, setTtSaving] = useState(false);
  const [ttNotice, setTtNotice] = useState({ type: '', text: '' });
  const [startDateSeed, setStartDateSeed] = useState('');
  const [defaultTimeSeed, setDefaultTimeSeed] = useState('09:00 AM - 12:00 PM');
  const [pdfBusy, setPdfBusy] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (initialScanToken) setSubTab('scan');
  }, [initialScanToken]);

  useEffect(() => {
    const lv = String(cls || '').split('-')[0].toUpperCase();
    if (LEVELS.includes(lv)) setLevel(lv);
  }, [cls]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/exam-timetable', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.timetable) {
          setTimetable((prev) => ({ ...prev, ...d.timetable }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const classList = useMemo(() => studentsByClass?.[cls] || [], [studentsByClass, cls]);
  const classLevel = String(cls || 'VI-A').split('-')[0].toUpperCase();
  const classSubs = useMemo(() => subjectsFor(cls), [cls]);

  const filteredStudents = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return classList;
    return classList.filter((s) =>
      [s.seat, s.name, s.father].join(' ').toLowerCase().includes(needle)
    );
  }, [classList, q]);

  const juniorCounts = useMemo(
    () => ({
      VI: (studentsByClass?.['VI-A']?.length || 0) + (studentsByClass?.['VI-B']?.length || 0),
      VII: (studentsByClass?.['VII-A']?.length || 0) + (studentsByClass?.['VII-B']?.length || 0),
      VIII: (studentsByClass?.['VIII-A']?.length || 0) + (studentsByClass?.['VIII-B']?.length || 0),
    }),
    [studentsByClass]
  );

  const updateRow = (lv, subject, key, value) => {
    setTtNotice({ type: '', text: '' });
    setTimetable((prev) => ({
      ...prev,
      [lv]: (prev[lv] || []).map((r) => (r.subject === subject ? { ...r, [key]: value } : r)),
    }));
  };

  const persistTimetable = async (nextMap, okMessage = 'Saved timetable to Neon DB.') => {
    setTtSaving(true);
    setTtNotice({ type: '', text: '' });
    try {
      const entries = Object.values(nextMap).flat();
      const res = await fetch('/api/exam-timetable', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save timetable.');
      if (body.timetable) setTimetable(body.timetable);
      setTtNotice({ type: 'ok', text: okMessage });
    } catch (err) {
      setTtNotice({ type: 'err', text: err.message || 'Could not save timetable.' });
    } finally {
      setTtSaving(false);
    }
  };

  const autoFillSequentialDates = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateSeed)) {
      setTtNotice({ type: 'err', text: 'Pick a start date first to auto-fill exam dates.' });
      return;
    }
    const [y, m, d] = startDateSeed.split('-').map(Number);
    const cursor = new Date(Date.UTC(y, m - 1, d));
    const nextRows = (timetable[level] || []).map((row, idx) => {
      if (idx > 0) cursor.setUTCDate(cursor.getUTCDate() + 1);
      while (cursor.getUTCDay() === 0) {
        // Skip Sunday
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      const iso = cursor.toISOString().slice(0, 10);
      return {
        ...row,
        examDate: iso,
        examTime: defaultTimeSeed.trim() || row.examTime || '09:00 AM - 12:00 PM',
      };
    });
    const nextMap = { ...timetable, [level]: nextRows };
    setTimetable(nextMap);
    persistTimetable(nextMap, `Auto-filled and saved Class ${level} dates (Sundays skipped).`);
  };

  const copyAcrossJuniorClasses = () => {
    const srcRows = timetable[level] || [];
    const bySub = new Map(srcRows.map((r) => [r.subject, r]));
    const nextMap = { ...timetable };
    for (const lv of JUNIOR_LEVELS) {
      nextMap[lv] = (nextMap[lv] || []).map((r) => {
        const match = bySub.get(r.subject);
        return match
          ? { ...r, examDate: match.examDate, examTime: match.examTime, room: match.room }
          : r;
      });
    }
    setTimetable(nextMap);
    persistTimetable(nextMap, `Copied Class ${level} timetable across Classes VI, VII & VIII.`);
  };

  const downloadSlips = async ({ classes, studentIds, label }) => {
    setPdfBusy(label);
    try {
      await downloadPdf({
        url: '/api/documents',
        body: {
          kind: 'exam-slips',
          classes,
          ids: studentIds,
          classLabel: label,
        },
        fallbackName: `gbhs-exam-slips-${label}.pdf`,
      });
    } catch (err) {
      alert(err.message || 'Could not generate Exam Slips PDF.');
    } finally {
      setPdfBusy('');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="pills" style={{ marginBottom: 2 }}>
        <button
          type="button"
          className={'pill ' + (subTab === 'slips' ? 'on' : '')}
          onClick={() => setSubTab('slips')}
        >
          🎫 Exam Slips PDF ({cls})
        </button>
        <button
          type="button"
          className={'pill ' + (subTab === 'timetable' ? 'on' : '')}
          onClick={() => setSubTab('timetable')}
        >
          🗓️ Subject Timetable (VI–VIII &amp; IX–X)
        </button>
        <button
          type="button"
          className={'pill ' + (subTab === 'scan' ? 'on' : '')}
          onClick={() => setSubTab('scan')}
        >
          📷 Scan QR Attendance
        </button>
      </div>

      {subTab === 'slips' && (
        <>
          <p className="note">
            Each candidate&apos;s <b>Examination Admit Slip</b> (2 slips per A4 page) includes their student details, the complete <b>{classSubs.length}-subject timetable</b>, and <b>one single unique student QR code</b>. When an invigilator scans the QR, the system prompts for the subject according to the timetable.
            {pdfBusy && <span className="warn">Preparing {pdfBusy} Exam Slips PDF…</span>}
          </p>

          <div
            style={{
              background: '#fff',
              padding: 16,
              borderRadius: 14,
              boxShadow: '0 2px 10px rgba(20,40,90,.08)',
              borderTop: '4px solid #01411c',
              display: 'grid',
              gap: 10,
            }}
          >
            <b style={{ color: '#0b2447' }}>Quick Download — Classes VI, VII &amp; VIII Exam Slips (PDF)</b>
            <div className="row" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className="pri"
                disabled={!!pdfBusy}
                onClick={() => downloadSlips({ classes: [cls], label: cls })}
              >
                Download Class {cls} Slips ({classList.length})
              </button>
              <button
                type="button"
                disabled={!!pdfBusy}
                onClick={() => downloadSlips({ classes: ['VI-A', 'VI-B'], label: 'Class-VI' })}
              >
                All Class VI ({juniorCounts.VI} slips)
              </button>
              <button
                type="button"
                disabled={!!pdfBusy}
                onClick={() => downloadSlips({ classes: ['VII-A', 'VII-B'], label: 'Class-VII' })}
              >
                All Class VII ({juniorCounts.VII} slips)
              </button>
              <button
                type="button"
                disabled={!!pdfBusy}
                onClick={() => downloadSlips({ classes: ['VIII-A', 'VIII-B'], label: 'Class-VIII' })}
              >
                All Class VIII ({juniorCounts.VIII} slips)
              </button>
              <button type="button" onClick={() => setSubTab('timetable')}>
                🗓️ Edit {classLevel} Timetable
              </button>
              <button type="button" onClick={() => setSubTab('scan')}>
                📷 Open QR Attendance Scanner
              </button>
            </div>
            <small style={{ color: '#5a6580' }}>
              Active timetable for Class {classLevel}:{' '}
              {(timetable[classLevel] || [])
                .map((r) => `${r.subject} (${r.examDate || 'date pending'})`)
                .join(' · ')}
            </small>
          </div>

          <div className="row">
            <input
              placeholder={`Search student or seat no in ${cls}…`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ minWidth: 240 }}
            />
            <span style={{ fontSize: 13, color: '#5a6580' }}>
              Showing {filteredStudents.length} of {classList.length} candidates in <b>{cls}</b> ({classSubs.length} timetable papers · 1 unique QR per student)
            </span>
          </div>

          <div className="scroll" style={{ maxHeight: '60vh' }}>
            <table>
              <thead>
                <tr>
                  <th className="c">#</th>
                  <th>Seat No.</th>
                  <th>Name of candidate</th>
                  <th>Father&apos;s name</th>
                  <th className="c">Timetable &amp; QR</th>
                  <th className="c">Individual Slip</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6}>No students in {cls} match your search.</td>
                  </tr>
                ) : (
                  filteredStudents.map((s, idx) => (
                    <tr key={s.id}>
                      <td className="c">{idx + 1}</td>
                      <td><b>{s.seat || '—'}</b></td>
                      <td className="nm">{s.name}</td>
                      <td>{s.father || '—'}</td>
                      <td className="c">{classSubs.length} papers · 1 unique QR</td>
                      <td className="c">
                        <button
                          type="button"
                          disabled={!!pdfBusy}
                          onClick={() =>
                            downloadSlips({
                              classes: [cls],
                              studentIds: [s.id],
                              label: `${cls}-${s.seat || idx + 1}`,
                            })
                          }
                        >
                          Download Slip PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subTab === 'timetable' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <p className="note">
            Set the examination date, timing, and optional hall/room for each subject. These dates print directly in the <b>Exam Slips PDF</b> timetable table and guide subject selection when an invigilator scans a student&apos;s QR code.
          </p>

          <div className="pills" style={{ marginBottom: 0 }}>
            {LEVELS.map((lv) => (
              <button
                key={lv}
                type="button"
                className={'pill ' + (level === lv ? 'on' : '')}
                onClick={() => {
                  setLevel(lv);
                  setTtNotice({ type: '', text: '' });
                }}
              >
                Class {lv} ({(timetable[lv] || []).length} subjects)
              </button>
            ))}
          </div>

          <div
            className="row"
            style={{
              background: '#fff',
              padding: 12,
              borderRadius: 12,
              boxShadow: '0 2px 8px rgba(20,40,90,.06)',
              marginBottom: 0,
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <b>Quick fill from start date:</b>
              <input
                type="date"
                value={startDateSeed}
                onChange={(e) => setStartDateSeed(e.target.value)}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <span>Timing:</span>
              <input
                value={defaultTimeSeed}
                onChange={(e) => setDefaultTimeSeed(e.target.value)}
                style={{ width: 175 }}
              />
            </label>
            <button type="button" onClick={autoFillSequentialDates} disabled={ttSaving}>
              Auto-fill Class {level} dates (skip Sundays)
            </button>
            {JUNIOR_LEVELS.includes(level) && (
              <button type="button" onClick={copyAcrossJuniorClasses} disabled={ttSaving}>
                Copy Class {level} schedule to VI, VII &amp; VIII
              </button>
            )}
            <button
              type="button"
              className="pri"
              disabled={ttSaving}
              onClick={() => persistTimetable(timetable, `Saved Class ${level} timetable to Neon DB.`)}
            >
              {ttSaving ? 'Saving…' : 'Save Timetable'}
            </button>
          </div>

          {ttNotice.text && (
            <div
              className={ttNotice.type === 'ok' ? 'sync synced' : 'warn'}
              style={{ justifySelf: 'start' }}
            >
              {ttNotice.type === 'ok' ? `✓ ${ttNotice.text}` : `⚠ ${ttNotice.text}`}
            </div>
          )}

          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th className="c" style={{ width: 64 }}>Paper #</th>
                  <th>Subject (Class {level})</th>
                  <th style={{ width: 170 }}>Exam Date</th>
                  <th style={{ width: 120 }}>Day</th>
                  <th style={{ width: 210 }}>Paper Timing</th>
                  <th>Room / Examination Hall (optional)</th>
                </tr>
              </thead>
              <tbody>
                {(timetable[level] || []).map((row, idx) => (
                  <tr key={`${level}-${row.subject}`}>
                    <td className="c"><b>{idx + 1}</b></td>
                    <td><b>{row.subject}</b></td>
                    <td>
                      <input
                        type="date"
                        value={row.examDate || ''}
                        onChange={(e) => updateRow(level, row.subject, 'examDate', e.target.value)}
                      />
                    </td>
                    <td style={{ color: '#4a5570', fontWeight: 600 }}>
                      {weekdayOf(row.examDate)}
                    </td>
                    <td>
                      <input
                        value={row.examTime ?? ''}
                        placeholder="09:00 AM - 12:00 PM"
                        onChange={(e) => updateRow(level, row.subject, 'examTime', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        value={row.room ?? ''}
                        placeholder={`Class ${level} Exam Hall`}
                        onChange={(e) => updateRow(level, row.subject, 'room', e.target.value)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'scan' && (
        <QrAttendanceScanner
          selectedClass={cls}
          allowedClasses={CLASSES}
          initialScanToken={initialScanToken}
          initialScanSubject={initialScanSubject}
          onConsumedScanToken={onConsumedScanToken}
        />
      )}
    </div>
  );
}
