'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { SCHOOL } from '../lib/school';
import { CLASSES, subjectLimits, subjectsFor } from '../lib/subjects';
import { applyClassRanks, classStats, computeStudentResult } from '../lib/results';
import { downloadPdf } from '../lib/download-pdf';
import GeneralRegister from './GeneralRegister';
import QrAttendanceScanner from './QrAttendanceScanner';

const medal = (n) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : '');

function ResultChip({ r }) {
  return (
    <span className={'chip ' + (r.result === 'PASS' ? 'pass' : r.result === 'FAIL' ? 'failc' : 'inc')}>
      {r.result === 'PASS' ? 'PASS' : r.result === 'FAIL' ? `FAIL (${r.fails.length})` : 'PENDING'}
    </span>
  );
}

export default function TeacherPortalDesk({
  initialData,
  initialTab = 'attendance',
  initialScanToken = '',
  initialScanSubject = '',
  onConsumedScanToken,
  onSignOut,
}) {
  const { teacher, cfg, db, register = [], geofence } = initialData;
  const [tab, setTab] = useState(initialScanToken ? 'attendance' : initialTab);
  const [cls, setCls] = useState('X-A');
  const [markView, setMarkView] = useState('marksheet'); // 'marksheet' | 'summary'
  const [awardSubject, setAwardSubject] = useState('');
  const [rosterQuery, setRosterQuery] = useState('');
  const [markQuery, setMarkQuery] = useState('');
  const [previewStudent, setPreviewStudent] = useState(null);
  const [pdfBusy, setPdfBusy] = useState('');
  const [autoOpenCam, setAutoOpenCam] = useState(false);

  const subs = useMemo(() => subjectsFor(cls), [cls]);
  const effectiveAwardSub = subs.includes(awardSubject) ? awardSubject : subs[0] || 'English';
  const list = useMemo(() => db?.students?.[cls] || [], [db, cls]);
  const classMarks = useMemo(() => db?.marks?.[cls] || {}, [db, cls]);

  const classMaxTotal = useMemo(
    () => subs.reduce((sum, sub) => sum + subjectLimits(cls, sub, cfg).max, 0),
    [cls, subs, cfg]
  );

  const results = useMemo(() => {
    const computed = list.map((stu) => computeStudentResult(stu, classMarks[stu.id] || {}, cls, cfg));
    return applyClassRanks(computed);
  }, [list, classMarks, cls, cfg]);

  const stats = useMemo(() => classStats(results), [results]);

  const filteredResults = useMemo(() => {
    const needle = markQuery.trim().toLowerCase();
    if (!needle) return results;
    return results.filter((r) =>
      [r.seat, r.name, r.father].join(' ').toLowerCase().includes(needle)
    );
  }, [results, markQuery]);

  const filteredRoster = useMemo(() => {
    const needle = rosterQuery.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((s) =>
      [s.seat, s.name, s.father].join(' ').toLowerCase().includes(needle)
    );
  }, [list, rosterQuery]);

  const downloadDoc = async (kind, rows, meta = {}) => {
    setPdfBusy(kind);
    try {
      await downloadPdf({
        url: '/api/documents',
        body: {
          kind,
          class: meta.class || cls,
          ids: Array.isArray(rows) ? rows.map((r) => r.id).filter(Boolean) : undefined,
          subject: meta.subject,
          classLabel: meta.classLabel,
          teacherName: meta.teacherName || teacher?.name || '',
          classes: meta.classes,
        },
        fallbackName: `gbhs-${kind}.pdf`,
      });
    } catch (err) {
      alert(err.message || 'Could not download PDF.');
    } finally {
      setPdfBusy('');
    }
  };

  const signOut = async () => {
    await fetch('/api/teacher-view', { method: 'DELETE' }).catch(() => {});
    onSignOut();
  };

  const launchWebScanner = () => {
    setTab('attendance');
    setAutoOpenCam(true);
  };

  return (
    <div className="portal-root">
      <div className="no-print">
        <div className="bar" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="logo"
              style={{ background: '#01411c', color: '#fff', border: '1px solid #1f6b45' }}
            >
              GB
            </div>
            <div>
              <h1 style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>Teacher Portal · {teacher.name}</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#e8f5ee',
                    color: '#01411c',
                    border: '1px solid #a8d5ba',
                    fontWeight: 800,
                  }}
                >
                  VIEW ONLY · Attendance Enabled
                </span>
              </h1>
              <small>
                {teacher.designation ? `${teacher.designation} · ` : ''}
                {teacher.empNo ? `PID ${teacher.empNo} · ` : ''}
                {cfg.school} · {cfg.exam}
              </small>
            </div>
          </div>

          <div
            className="sync-wrap"
            style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
          >
            {geofence?.enabled && (
              <span
                className="sync synced"
                title="Campus GPS geofencing is active for attendance marking"
              >
                📍 Campus Fence ({geofence.radiusMeters}m)
              </span>
            )}
            <button
              type="button"
              className="pri"
              onClick={launchWebScanner}
              style={{ background: '#01411c' }}
            >
              📷 Scan QR (Web Browser)
            </button>
            <Link
              href="/"
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#19376d',
                textDecoration: 'none',
                padding: '0 6px',
              }}
            >
              Website
            </Link>
            <button type="button" onClick={signOut}>
              Lock / Sign out
            </button>
          </div>
        </div>

        <div className="wrap">
          {/* Primary Teacher Navigation Tabs */}
          <div className="pills" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={'pill ' + (tab === 'attendance' ? 'on' : '')}
              onClick={() => setTab('attendance')}
            >
              📷 Web Browser QR &amp; Attendance
            </button>
            <button
              type="button"
              className={'pill ' + (tab === 'marksheets' ? 'on' : '')}
              onClick={() => setTab('marksheets')}
            >
              📊 Marksheets &amp; Results (All Classes)
            </button>
            <button
              type="button"
              className={'pill ' + (tab === 'rosters' ? 'on' : '')}
              onClick={() => setTab('rosters')}
            >
              👥 Class Rosters
            </button>
            <button
              type="button"
              className={'pill ' + (tab === 'gr' ? 'on' : '')}
              onClick={() => setTab('gr')}
            >
              📒 General Register (View Only)
            </button>
          </div>

          {/* Class selector bar for Marksheets & Rosters */}
          {(tab === 'marksheets' || tab === 'rosters') && (
            <div
              className="row"
              style={{
                background: '#fff',
                padding: '10px 14px',
                borderRadius: 12,
                boxShadow: '0 1px 6px rgba(20,40,90,.06)',
                marginBottom: 14,
              }}
            >
              <b style={{ fontSize: 13, color: '#0b2447', marginRight: 4 }}>Select Class:</b>
              {CLASSES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={'pill ' + (cls === c ? 'on' : '')}
                  onClick={() => setCls(c)}
                >
                  {c} ({(db?.students?.[c] || []).length})
                </button>
              ))}
            </div>
          )}

          {/* TAB 1: Web Browser QR Scanner & Attendance Generation */}
          {tab === 'attendance' && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="note" style={{ margin: 0 }}>
                <b>Web Browser QR Attendance Scanner:</b> Tap <b>Start Live Camera QR Scanner</b> below to scan student Exam Slip QRs directly inside your mobile or laptop browser (no app installation needed). When a student&apos;s single QR is scanned, choose today&apos;s paper from the class timetable to mark <b>PRESENT</b>, or download the official <b>Attendance Register PDF</b>.
              </div>
              <QrAttendanceScanner
                allowedClasses={CLASSES}
                selectedClass={cls}
                onSelectClass={setCls}
                autoStartCamera={autoOpenCam}
                onAutoStartHandled={() => setAutoOpenCam(false)}
                initialScanToken={initialScanToken}
                initialScanSubject={initialScanSubject}
                onConsumedScanToken={onConsumedScanToken}
              />
            </div>
          )}

          {/* TAB 2: View-Only Marksheets & Results across all classes */}
          {tab === 'marksheets' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="tiles">
                <div className="tile">
                  <span>Class {cls} Students</span>
                  <b>{stats.n}</b>
                </div>
                <div className="tile">
                  <span>Marks Completed</span>
                  <b>
                    {stats.done}
                    <i>/{stats.n}</i>
                  </b>
                </div>
                <div className="tile g">
                  <span>Passed</span>
                  <b>{stats.pass}</b>
                </div>
                <div className="tile r">
                  <span>Failed</span>
                  <b>{stats.fail}</b>
                </div>
                <div className="tile">
                  <span>Pass Rate</span>
                  <b>{stats.rate}%</b>
                </div>
                <div className="tile w">
                  <span>Class Topper</span>
                  <b className="sm">{stats.top ? `${stats.top.name} (${stats.top.total})` : '—'}</b>
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={'pill ' + (markView === 'marksheet' ? 'on' : '')}
                    onClick={() => setMarkView('marksheet')}
                  >
                    📋 Subject-wise Marksheet
                  </button>
                  <button
                    type="button"
                    className={'pill ' + (markView === 'summary' ? 'on' : '')}
                    onClick={() => setMarkView('summary')}
                  >
                    🏆 Positions &amp; Result Cards
                  </button>
                  <input
                    type="search"
                    placeholder={`Search seat or student in ${cls}…`}
                    value={markQuery}
                    onChange={(e) => setMarkQuery(e.target.value)}
                    style={{ minWidth: 210 }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="pri"
                    disabled={!!pdfBusy}
                    onClick={() => downloadDoc('sheet', undefined, { class: cls })}
                  >
                    {pdfBusy === 'sheet' ? 'Preparing…' : `📄 ${cls} Result Sheet PDF`}
                  </button>
                  <button
                    type="button"
                    disabled={!!pdfBusy}
                    onClick={() => downloadDoc('cards', undefined, { class: cls })}
                  >
                    {pdfBusy === 'cards' ? 'Preparing…' : `🪪 ${cls} Result Cards PDF`}
                  </button>
                  <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <select
                      value={effectiveAwardSub}
                      onChange={(e) => setAwardSubject(e.target.value)}
                      aria-label="Select subject award list"
                    >
                      {subs.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!!pdfBusy}
                      onClick={() =>
                        downloadDoc('subject-sheet', list, {
                          subject: effectiveAwardSub,
                          classes: [cls],
                          classLabel: cls,
                        })
                      }
                    >
                      {pdfBusy === 'subject-sheet' ? 'Preparing…' : 'Subject PDF'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="note" style={{ margin: 0 }}>
                🔒 <b>Read-Only View:</b> Marksheets are locked against accidental edits in Teacher View mode. Tap any student row to inspect their individual Result Card breakdown.
              </div>

              {markView === 'marksheet' ? (
                <div className="scroll" style={{ maxHeight: '64vh' }}>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Seat</th>
                        <th>Student Name</th>
                        {subs.map((s) => {
                          const sl = subjectLimits(cls, s, cfg);
                          return (
                            <th key={s} className="c">
                              {s}
                              <br />
                              <small>/{sl.max}</small>
                            </th>
                          );
                        })}
                        <th className="c">Total /{classMaxTotal}</th>
                        <th className="c">%</th>
                        <th className="c">Grade</th>
                        <th className="c">Pos</th>
                        <th className="c">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResults.length === 0 ? (
                        <tr>
                          <td colSpan={subs.length + 8}>No students match this search in Class {cls}.</td>
                        </tr>
                      ) : (
                        filteredResults.map((r, ri) => (
                          <tr
                            key={r.id}
                            className={r.result === 'FAIL' ? 'rf' : ''}
                            onClick={() => setPreviewStudent(r)}
                            style={{ cursor: 'pointer' }}
                            title="Click to preview student result card"
                          >
                            <td className="c">{ri + 1}</td>
                            <td>{r.seat || '—'}</td>
                            <td className="nm">
                              <b>{r.name || '—'}</b>
                              {r.father ? (
                                <small style={{ display: 'block', color: '#5a6580', fontWeight: 400 }}>
                                  S/O {r.father}
                                </small>
                              ) : null}
                            </td>
                            {r.papers.map((p) => (
                              <td
                                key={p.subject}
                                className="c"
                                style={{
                                  fontWeight: p.mark !== '' ? 700 : 400,
                                  color: p.mark === '' ? '#94a3b8' : p.fail ? '#c1121f' : '#0b2447',
                                }}
                              >
                                {p.mark === '' ? '—' : p.mark === 'A' ? 'Abs' : p.mark}
                              </td>
                            ))}
                            <td className="c">
                              <b>{r.total}</b>
                            </td>
                            <td className="c">{r.result === 'INCOMPLETE' ? '–' : r.pct.toFixed(1)}</td>
                            <td className="c">
                              <b>{r.grade}</b>
                            </td>
                            <td className="c">{r.rank ? `${medal(r.rank)} ${r.rank}`.trim() : '–'}</td>
                            <td className="c">
                              <ResultChip r={r} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="scroll" style={{ maxHeight: '64vh' }}>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Seat</th>
                        <th>Student</th>
                        <th>Father&apos;s Name</th>
                        <th className="c">Total / {classMaxTotal}</th>
                        <th className="c">%</th>
                        <th className="c">Grade</th>
                        <th className="c">Position</th>
                        <th className="c">Result</th>
                        <th>Failed Subjects</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResults.map((r, i) => (
                        <tr key={r.id} className={r.result === 'FAIL' ? 'rf' : ''}>
                          <td className="c">{i + 1}</td>
                          <td>{r.seat || '—'}</td>
                          <td className="nm">
                            <b>{r.name || '—'}</b>
                          </td>
                          <td>{r.father || '—'}</td>
                          <td className="c">
                            <b>{r.total}</b>
                          </td>
                          <td className="c">{r.result === 'INCOMPLETE' ? '–' : r.pct.toFixed(1)}</td>
                          <td className="c">
                            <b>{r.grade}</b>
                          </td>
                          <td className="c">{r.rank ? `${medal(r.rank)} ${r.rank}`.trim() : '–'}</td>
                          <td className="c">
                            <ResultChip r={r} />
                          </td>
                          <td>
                            {r.fails.map((f) => (
                              <span key={f} className="tag">
                                {f}
                              </span>
                            ))}
                          </td>
                          <td className="c">
                            <button type="button" onClick={() => setPreviewStudent(r)}>
                              View Card
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: View-Only Class Rosters */}
          {tab === 'rosters' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b style={{ color: '#0b2447' }}>
                    Class {cls} Examination Roster ({filteredRoster.length} / {list.length} students)
                  </b>
                  <input
                    type="search"
                    placeholder={`Search seat, name, father in ${cls}…`}
                    value={rosterQuery}
                    onChange={(e) => setRosterQuery(e.target.value)}
                    style={{ minWidth: 230 }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={!!pdfBusy}
                    onClick={() => downloadDoc('exam-slips', undefined, { class: cls })}
                  >
                    {pdfBusy === 'exam-slips' ? 'Preparing…' : `🎫 ${cls} Exam Slips PDF`}
                  </button>
                  <button
                    type="button"
                    disabled={!!pdfBusy}
                    onClick={() => downloadDoc('attendance-sheet', undefined, { classes: [cls], subject: '' })}
                  >
                    {pdfBusy === 'attendance-sheet' ? 'Preparing…' : `📋 ${cls} Attendance Matrix PDF`}
                  </button>
                </div>
              </div>

              <div className="scroll" style={{ maxHeight: '65vh' }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 56 }}>#</th>
                      <th style={{ width: 110 }}>Seat No.</th>
                      <th>Name of Student</th>
                      <th>Father&apos;s Name</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRoster.length === 0 ? (
                      <tr>
                        <td colSpan={4}>No students match this search in Class {cls}.</td>
                      </tr>
                    ) : (
                      filteredRoster.map((s, idx) => (
                        <tr key={s.id}>
                          <td className="c">{idx + 1}</td>
                          <td>
                            <b>{s.seat || '—'}</b>
                          </td>
                          <td>{s.name || '—'}</td>
                          <td>{s.father || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: View-Only General Register */}
          {tab === 'gr' && (
            <GeneralRegister
              rows={register}
              readOnly
              onPrint={(kind, rows) => downloadDoc(kind, rows)}
            />
          )}
        </div>
      </div>

      {/* Read-Only Individual Student Result Card Modal */}
      {previewStudent && (
        <div
          className="gr-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPreviewStudent(null);
          }}
        >
          <div className="gr-edit-modal" style={{ maxWidth: 560 }}>
            <div className="gr-modal-head">
              <div>
                <b>
                  {previewStudent.name || 'Student'} · Class {previewStudent.cls} (Seat{' '}
                  {previewStudent.seat || '—'})
                </b>
                <small>
                  {previewStudent.father ? `Father: ${previewStudent.father} · ` : ''}
                  {cfg.exam} (Read-Only Result Card)
                </small>
              </div>
              <button type="button" aria-label="Close" onClick={() => setPreviewStudent(null)}>
                ×
              </button>
            </div>

            <div style={{ padding: '4px 0' }}>
              <table style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th className="c">Max</th>
                    <th className="c">Pass</th>
                    <th className="c">Obtained</th>
                    <th className="c">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewStudent.papers.map((p) => (
                    <tr key={p.subject}>
                      <td>
                        <b>{p.subject}</b>
                      </td>
                      <td className="c">{p.max}</td>
                      <td className="c">{p.passMark}</td>
                      <td
                        className="c"
                        style={{
                          fontWeight: 700,
                          color: p.mark === '' ? '#64748b' : p.fail ? '#c1121f' : '#01411c',
                        }}
                      >
                        {p.mark === '' ? 'Not entered' : p.mark === 'A' ? 'Absent' : p.mark}
                      </td>
                      <td className="c">
                        {p.mark === '' ? (
                          <span className="chip inc">Pending</span>
                        ) : p.fail ? (
                          <span className="chip failc">Fail</span>
                        ) : (
                          <span className="chip pass">Pass</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  fontSize: 13.5,
                }}
              >
                <div>
                  Total: <b>{previewStudent.total} / {previewStudent.maxTotal}</b>
                </div>
                <div>
                  Percentage:{' '}
                  <b>
                    {previewStudent.result === 'INCOMPLETE'
                      ? '—'
                      : `${previewStudent.pct.toFixed(1)}%`}
                  </b>
                </div>
                <div>
                  Grade: <b>{previewStudent.grade}</b>
                </div>
                <div>
                  <ResultChip r={previewStudent} />
                </div>
              </div>
            </div>

            <div className="gr-modal-actions">
              <button
                type="button"
                className="pri"
                disabled={!!pdfBusy}
                onClick={() => downloadDoc('cards', [previewStudent], { class: previewStudent.cls })}
              >
                {pdfBusy === 'cards' ? 'Preparing PDF…' : 'Download Student Result Card (PDF)'}
              </button>
              <button type="button" onClick={() => setPreviewStudent(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
