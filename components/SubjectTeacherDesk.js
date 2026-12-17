'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SCHOOL } from '../lib/school';
import SingleSubjectEntry from './SingleSubjectEntry';

export default function SubjectTeacherDesk({ initialData, onSignOut }) {
  const { teacher, cfg, students } = initialData;
  const [marks, setMarks] = useState(initialData.marks || {});
  const [sync, setSync] = useState('synced'); // 'synced' | 'saving' | 'loading' | 'error'
  const [syncMsg, setSyncMsg] = useState('');
  const [printRows, setPrintRows] = useState([]);
  const [printMeta, setPrintMeta] = useState({ subject: teacher.subject, classLabel: '', teacherName: teacher.teacherName });
  const [printDate, setPrintDate] = useState('');

  const pendingRef = useRef(new Map());
  const timerRef = useRef(null);
  const inflightRef = useRef(false);

  const max = Math.min(100, Math.max(1, Math.floor(Number(cfg.max)) || 100));
  const passMark = Math.ceil((max * (Number(cfg.pass) || 33)) / 100);

  const flushMarks = useCallback(async (keepalive = false) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingRef.current.size === 0) return;
    if (inflightRef.current && !keepalive) {
      timerRef.current = setTimeout(() => flushMarks(false), 250);
      return;
    }

    const batch = Array.from(pendingRef.current.values());
    pendingRef.current = new Map();
    inflightRef.current = true;
    setSync('saving');

    try {
      const res = await fetch('/api/subject-marks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upsertMarks: batch }),
        keepalive,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSyncMsg(err?.error || 'Could not save marks');
        throw new Error(`HTTP ${res.status}`);
      }
      inflightRef.current = false;
      setSyncMsg('');
      if (pendingRef.current.size > 0) {
        timerRef.current = setTimeout(() => flushMarks(false), 150);
      } else {
        setSync('synced');
      }
    } catch {
      inflightRef.current = false;
      batch.forEach((item) => {
        if (!pendingRef.current.has(item.studentId)) {
          pendingRef.current.set(item.studentId, item);
        }
      });
      setSync('error');
    }
  }, []);

  const scheduleSave = useCallback(
    (delay = 350) => {
      setSync('saving');
      if (timerRef.current) clearTimeout(timerRef.current);
      if (delay <= 0) flushMarks(false);
      else timerRef.current = setTimeout(() => flushMarks(false), delay);
    },
    [flushMarks]
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushMarks(true);
    };
    const onPageHide = () => flushMarks(true);
    window.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushMarks]);

  const getMark = useCallback((stu) => marks[stu.id] ?? '', [marks]);

  const onSaveMark = useCallback(
    (stu, val) => {
      setMarks((prev) => ({ ...prev, [stu.id]: val }));
      pendingRef.current.set(stu.id, { studentId: stu.id, mark: val });
      scheduleSave(350);
    },
    [scheduleSave]
  );

  const handlePrint = (rows, meta) => {
    setPrintRows(rows);
    setPrintMeta(meta);
    setPrintDate(
      new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
    );
    setTimeout(() => window.print(), 200);
  };

  const signOut = async () => {
    await flushMarks(false);
    await fetch('/api/subject-marks', { method: 'DELETE' }).catch(() => {});
    onSignOut();
  };

  return (
    <div className="portal-root">
      <div className="no-print">
        <div className="bar">
          <div
            className="logo"
            style={{ background: '#01411c', color: '#fff', border: '1px solid #1f6b45' }}
          >
            GB
          </div>
          <div>
            <h1>
              Subject Marks Desk · {teacher.subject}
              {teacher.teacherName ? ` (${teacher.teacherName})` : ''}
            </h1>
            <small>
              {cfg.school} · {cfg.exam} · SEMIS {SCHOOL.semis}
            </small>
          </div>
          <div className="sync-wrap" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {sync === 'error' ? (
              <button
                type="button"
                className="sync err"
                onClick={() => flushMarks(false)}
              >
                ⚠ {syncMsg || 'Sync failed'} · Retry
              </button>
            ) : (
              <span className={'sync ' + sync}>
                {sync === 'saving' ? '↻ Saving to Neon DB…' : '● Saved in Neon DB'}
              </span>
            )}
            <Link href="/" style={{ fontSize: 13, fontWeight: 600, color: '#19376d', textDecoration: 'none', padding: '0 6px' }}>
              Website
            </Link>
            <button type="button" onClick={signOut}>
              Lock / Sign out
            </button>
          </div>
        </div>

        <div className="wrap">
          <SingleSubjectEntry
            subject={teacher.subject}
            allowedClasses={teacher.allowedClasses}
            students={students}
            getMark={getMark}
            onSaveMark={onSaveMark}
            max={max}
            passMark={passMark}
            teacherName={teacher.teacherName}
            onPrintAwardList={handlePrint}
          />
        </div>
      </div>

      <div className="print-only">
        <div className="sheet">
          <h2>{cfg.school}</h2>
          <h3>
            {cfg.exam} — Subject Award List ({printMeta.subject || teacher.subject})
          </h3>
          <div className="meta">
            <span><b>Subject:</b> {printMeta.subject || teacher.subject}</span>
            <span><b>Classes:</b> {printMeta.classLabel || teacher.allowedClasses.join(', ')}</span>
            {teacher.teacherName && <span><b>Subject Teacher:</b> {teacher.teacherName}</span>}
            <span><b>Max marks:</b> {max}</span>
            <span><b>Pass marks:</b> {passMark} ({cfg.pass}%)</span>
            <span><b>Date:</b> {printDate}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th className="c">S.No</th>
                <th>Class</th>
                <th>Seat No.</th>
                <th>Name of student</th>
                <th>Father&apos;s name</th>
                <th className="c">Obtained / {max}</th>
                <th className="c">Status</th>
              </tr>
            </thead>
            <tbody>
              {printRows.map((stu, i) => {
                const v = marks[stu.id] ?? '';
                const pending = v === '';
                const bad = !pending && (v === 'A' || Number(v) < passMark);
                return (
                  <tr key={stu.id}>
                    <td className="c">{i + 1}</td>
                    <td>{stu.cls}</td>
                    <td>{stu.seat}</td>
                    <td>{stu.name}</td>
                    <td>{stu.father}</td>
                    <td className={'c ' + (bad ? 'pf' : '')}>
                      <b>{v === 'A' ? 'Absent' : v}</b>
                    </td>
                    <td className="c">{pending ? '' : bad ? 'Fail' : 'Pass'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="sig">
            <span>Subject Teacher{teacher.teacherName ? ` (${teacher.teacherName})` : ''}</span>
            <span>Examination In-charge</span>
            <span>Head Master</span>
          </div>
        </div>
      </div>
    </div>
  );
}
