'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SCHOOL } from '../lib/school';
import { downloadPdf } from '../lib/download-pdf';
import QrAttendanceScanner from './QrAttendanceScanner';
import SingleSubjectEntry from './SingleSubjectEntry';

export default function SubjectTeacherDesk({
  initialData,
  onSignOut,
  initialScanToken = '',
  onConsumedScanToken,
}) {
  const { teacher, cfg, students } = initialData;
  const [marks, setMarks] = useState(initialData.marks || {});
  const [deskTab, setDeskTab] = useState(initialScanToken ? 'attendance' : 'marks');
  const [sync, setSync] = useState('synced'); // 'synced' | 'saving' | 'loading' | 'error'
  const [syncMsg, setSyncMsg] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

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

  const handlePrint = async (rows, meta) => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await flushMarks(false);
      for (let i = 0; i < 30 && (inflightRef.current || pendingRef.current.size > 0); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await downloadPdf({
        url: '/api/documents',
        body: {
          kind: 'subject-sheet',
          ids: rows.map((row) => row.id).filter(Boolean),
          subject: meta.subject || teacher.subject,
          classLabel: meta.classLabel || teacher.allowedClasses.join(', '),
          teacherName: meta.teacherName || teacher.teacherName,
        },
        fallbackName: `gbhs-award-list-${(meta.subject || teacher.subject).replace(/\s+/g, '-')}.pdf`,
      });
    } catch (err) {
      alert(err.message || 'Could not download the subject award-list PDF.');
    } finally {
      setPdfBusy(false);
    }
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
          <div className="pills" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={'pill ' + (deskTab === 'marks' ? 'on' : '')}
              onClick={() => setDeskTab('marks')}
            >
              ✏️ Marks Entry ({teacher.subject})
            </button>
            <button
              type="button"
              className={'pill ' + (deskTab === 'attendance' ? 'on' : '')}
              onClick={() => setDeskTab('attendance')}
            >
              📷 QR Exam Attendance ({teacher.subject})
            </button>
          </div>

          {deskTab === 'attendance' ? (
            <QrAttendanceScanner
              lockedSubject={teacher.subject}
              allowedClasses={teacher.allowedClasses}
              initialScanToken={initialScanToken}
              onConsumedScanToken={onConsumedScanToken}
            />
          ) : (
            <SingleSubjectEntry
              subject={teacher.subject}
              allowedClasses={teacher.allowedClasses}
              students={students}
              getMark={getMark}
              onSaveMark={onSaveMark}
              max={max}
              passMark={passMark}
              passPct={Number(cfg.pass) || 33}
              teacherName={teacher.teacherName}
              onPrintAwardList={handlePrint}
              pdfBusy={pdfBusy}
            />
          )}
        </div>
      </div>

    </div>
  );
}
