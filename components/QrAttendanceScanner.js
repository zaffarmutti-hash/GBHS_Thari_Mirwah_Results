'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { fetchWithGeofenceRetry } from '../lib/client-geo';
import { downloadPdf } from '../lib/download-pdf';
import { ALL_SUBJECTS, CLASSES, classesForSubject, subjectsFor } from '../lib/subjects';

const JUNIOR_CLASSES = ['VI-A', 'VI-B', 'VII-A', 'VII-B', 'VIII-A', 'VIII-B'];

function todayLocalIso() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function playTone(ok = true) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(ok ? 880 : 240, ctx.currentTime);
    if (ok) osc.frequency.setValueAtTime(1175, ctx.currentTime + 0.07);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (ok ? 0.18 : 0.26));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.19 : 0.27));
    setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {}
}

export default function QrAttendanceScanner({
  lockedSubject = '',
  allowedClasses = null,
  selectedClass = 'VI-A',
  onSelectClass,
  autoStartCamera = false,
  onAutoStartHandled,
  initialScanToken = '',
  initialScanSubject = '',
  onConsumedScanToken,
}) {
  const effectiveAllowedClasses = useMemo(
    () => (Array.isArray(allowedClasses) && allowedClasses.length ? allowedClasses : JUNIOR_CLASSES),
    [allowedClasses]
  );

  const [scopeMode, setScopeMode] = useState(lockedSubject ? 'all-allowed' : 'single-class');
  const [cls, setCls] = useState(
    effectiveAllowedClasses.includes(selectedClass) ? selectedClass : effectiveAllowedClasses[0]
  );
  // By default for Office Staff, ask which subject from the student's timetable when scanning!
  const [askSubjectOnScan, setAskSubjectOnScan] = useState(!lockedSubject);
  const [timetable, setTimetable] = useState({});
  const [subjectPrompt, setSubjectPrompt] = useState(null); // { token, student, schedule, suggestedSubject }
  const [lockAfterPrompt, setLockAfterPrompt] = useState(false);
  const [promptBusy, setPromptBusy] = useState(false);

  useEffect(() => {
    if (!lockedSubject && CLASSES.includes(selectedClass)) {
      setCls(selectedClass);
    }
  }, [selectedClass, lockedSubject]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/exam-timetable', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.timetable) setTimetable(d.timetable);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const classLevel = String(cls || 'VI-A').split('-')[0].toUpperCase();
  const todayIso = useMemo(() => todayLocalIso(), []);

  // Subjects ordered according to saved timetable for the active class level
  const orderedSubjectsForClass = useMemo(() => {
    const rawSubs = subjectsFor(cls);
    const ttRows = Array.isArray(timetable?.[classLevel]) ? timetable[classLevel] : [];
    if (!ttRows.length) return rawSubs;
    const orderMap = new Map(ttRows.map((r, i) => [r.subject, Number(r.sortOrder) || i + 1]));
    return [...rawSubs].sort((a, b) => (orderMap.get(a) ?? 99) - (orderMap.get(b) ?? 99));
  }, [cls, classLevel, timetable]);

  const todayTimetablePaper = useMemo(() => {
    const ttRows = Array.isArray(timetable?.[classLevel]) ? timetable[classLevel] : [];
    return ttRows.find((r) => r.examDate && r.examDate === todayIso) || null;
  }, [timetable, classLevel, todayIso]);

  const [subject, setSubject] = useState(() => lockedSubject || initialScanSubject || subjectsFor(cls)[0] || 'English');

  // Auto-select today's scheduled paper in the table view when timetable loads
  useEffect(() => {
    if (lockedSubject) {
      setSubject(lockedSubject);
      return;
    }
    if (initialScanSubject && ALL_SUBJECTS.includes(initialScanSubject)) {
      setSubject(initialScanSubject);
      return;
    }
    if (todayTimetablePaper?.subject) {
      setSubject(todayTimetablePaper.subject);
      return;
    }
    const subs = scopeMode === 'junior' ? subjectsFor('VI-A') : orderedSubjectsForClass;
    if (subject && !subs.includes(subject)) {
      setSubject(subs[0] || 'English');
    }
  }, [lockedSubject, initialScanSubject, todayTimetablePaper, scopeMode, orderedSubjectsForClass, subject]);

  const activeClasses = useMemo(() => {
    if (lockedSubject) {
      return scopeMode === 'single-class' && effectiveAllowedClasses.includes(cls)
        ? [cls]
        : effectiveAllowedClasses;
    }
    if (scopeMode === 'junior') {
      return JUNIOR_CLASSES.filter((c) => !subject || subjectsFor(c).includes(subject));
    }
    if (scopeMode === 'subject-all' && subject) {
      return classesForSubject(subject);
    }
    return [cls];
  }, [lockedSubject, scopeMode, effectiveAllowedClasses, cls, subject]);

  const availableSubjects = useMemo(() => {
    if (lockedSubject) return [lockedSubject];
    if (scopeMode === 'junior') return subjectsFor('VI-A');
    if (scopeMode === 'subject-all') return ALL_SUBJECTS;
    return orderedSubjectsForClass;
  }, [lockedSubject, scopeMode, orderedSubjectsForClass]);

  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [manualInput, setManualInput] = useState('');
  const [scanBanner, setScanBanner] = useState(null); // { type: 'ok' | 'warn' | 'err', text }
  const [recentScans, setRecentScans] = useState([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const [pdfBusy, setPdfBusy] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const cooldownRef = useRef(new Map());
  const subjectRef = useRef(subject);
  subjectRef.current = subject;
  const askModeRef = useRef(askSubjectOnScan);
  askModeRef.current = askSubjectOnScan;
  const promptOpenRef = useRef(false);
  promptOpenRef.current = Boolean(subjectPrompt);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        classes: activeClasses.join(','),
        subject: lockedSubject || subject || '',
      });
      const res = await fetch(`/api/exam-attendance?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load attendance.');
      setStudents(Array.isArray(data.students) ? data.students : []);
      setAttendance(data.attendance || {});
    } catch (err) {
      setScanBanner({ type: 'err', text: err.message || 'Could not load attendance.' });
    } finally {
      setLoading(false);
    }
  }, [activeClasses, lockedSubject, subject]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const recordMarkedAttendance = useCallback((rec, alreadyMarked) => {
    playTone(true);
    setAttendance((prev) => ({
      ...prev,
      [rec.studentId]: {
        ...(prev[rec.studentId] || {}),
        [rec.subject]: {
          status: 'P',
          scannedAt: rec.scannedAt,
          scannedBy: rec.scannedBy,
          method: 'qr',
        },
      },
    }));
    setRecentScans((prev) =>
      [rec, ...prev.filter((x) => !(x.studentId === rec.studentId && x.subject === rec.subject))].slice(0, 8)
    );
    setScanBanner({
      type: 'ok',
      text: alreadyMarked
        ? `✓ Already PRESENT: Seat ${rec.seat || '—'} · ${rec.name} (${rec.cls}) — ${rec.subject}`
        : `✓ Marked PRESENT: Seat ${rec.seat || '—'} · ${rec.name} (${rec.cls}) — ${rec.subject}`,
    });
  }, []);

  const submitQrToken = useCallback(
    async (rawText, explicitSubject = '') => {
      const cleaned = String(rawText || '').trim();
      if (!cleaned) return;

      // While the subject picker modal is open for a student, pause background camera triggers
      if (!explicitSubject && promptOpenRef.current) return;

      const now = Date.now();
      if (!explicitSubject) {
        const prevTime = cooldownRef.current.get(cleaned) || 0;
        if (now - prevTime < 3500) return;
        cooldownRef.current.set(cleaned, now);
      }

      const shouldInspectFirst = !lockedSubject && !explicitSubject && askModeRef.current;

      try {
        let res;
        let body;
        if (shouldInspectFirst) {
          res = await fetch('/api/exam-attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: cleaned, inspect: true }),
          });
          body = await res.json();
        } else {
          ({ res, body } = await fetchWithGeofenceRetry('/api/exam-attendance', {
            method: 'POST',
            payload: {
              token: cleaned,
              subject: lockedSubject || explicitSubject || subjectRef.current || '',
            },
          }));
        }
        if (!res.ok) {
          playTone(false);
          setScanBanner({
            type: body?.code === 'WRONG_SUBJECT' ? 'warn' : 'err',
            text: body?.error || 'Invalid QR code.',
          });
          return;
        }

        if (body.needsSubject) {
          playTone(true);
          setSubjectPrompt({
            token: body.token || cleaned,
            student: body.student,
            schedule: body.schedule || [],
            suggestedSubject: body.suggestedSubject || '',
          });
          return;
        }

        if (body.record) {
          if (!lockedSubject && body.record.subject && body.record.subject !== subjectRef.current) {
            setSubject(body.record.subject);
          }
          if (!lockedSubject && scopeMode === 'single-class' && body.record.cls && body.record.cls !== cls) {
            setCls(body.record.cls);
            if (onSelectClass) onSelectClass(body.record.cls);
          }
          recordMarkedAttendance(body.record, body.alreadyMarked);
        }
      } catch (err) {
        playTone(false);
        setScanBanner({
          type: 'err',
          text: err?.message || 'Network error while verifying QR scan.',
        });
      }
    },
    [lockedSubject, recordMarkedAttendance, scopeMode, cls, onSelectClass]
  );

  const confirmPromptSubject = async (chosenSub) => {
    if (!subjectPrompt || !chosenSub) return;
    setPromptBusy(true);
    try {
      const { res, body } = await fetchWithGeofenceRetry('/api/exam-attendance', {
        method: 'POST',
        payload: {
          token: subjectPrompt.token,
          subject: chosenSub,
        },
      });
      if (!res.ok) {
        playTone(false);
        setScanBanner({ type: 'err', text: body?.error || 'Could not mark attendance.' });
        return;
      }
      if (!lockedSubject) {
        setSubject(chosenSub);
        if (scopeMode === 'single-class' && body.record?.cls && body.record.cls !== cls) {
          setCls(body.record.cls);
          if (onSelectClass) onSelectClass(body.record.cls);
        }
        if (lockAfterPrompt) {
          setAskSubjectOnScan(false);
        }
      }
      setSubjectPrompt(null);
      if (body.record) {
        recordMarkedAttendance(body.record, body.alreadyMarked);
      }
    } catch (err) {
      playTone(false);
      setScanBanner({ type: 'err', text: err?.message || 'Network error while marking attendance.' });
    } finally {
      setPromptBusy(false);
    }
  };

  useEffect(() => {
    if (!initialScanToken) return;
    submitQrToken(initialScanToken, initialScanSubject || '');
    if (onConsumedScanToken) onConsumedScanToken();
  }, [initialScanToken, initialScanSubject, submitQrToken, onConsumedScanToken]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      clearTimeout(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    setCameraErr('');
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraErr('Live camera requires HTTPS or localhost. You can also use "Scan QR Photo" or paste/scan via USB scanner.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);

      await new Promise((r) => setTimeout(r, 80));
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      let detector = null;
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        } catch {
          detector = null;
        }
      }

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const video = videoRef.current;
        if (!promptOpenRef.current && video.readyState >= 2 && video.videoWidth > 0) {
          let foundValue = '';
          if (detector) {
            try {
              const codes = await detector.detect(video);
              if (codes?.[0]?.rawValue) foundValue = codes[0].rawValue;
            } catch {}
          }
          if (!foundValue && canvasRef.current) {
            const canvas = canvasRef.current;
            const scale = Math.min(1, 640 / video.videoWidth);
            const w = Math.floor(video.videoWidth * scale);
            const h = Math.floor(video.videoHeight * scale);
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              const img = ctx.getImageData(0, 0, w, h);
              const qr = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
              if (qr?.data) foundValue = qr.data;
            }
          }
          if (foundValue) {
            await submitQrToken(foundValue);
          }
        }
        if (streamRef.current) {
          rafRef.current = setTimeout(tick, 110);
        }
      };
      rafRef.current = setTimeout(tick, 180);
    } catch (err) {
      stopCamera();
      setCameraErr(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access in your browser address bar, or use "Scan QR Photo".'
          : 'Could not open camera on this device. Use "Scan QR Photo" or paste QR link below.'
      );
    }
  };

  useEffect(() => {
    if (!autoStartCamera) return;
    if (!cameraOn) {
      startCamera();
    }
    if (onAutoStartHandled) onAutoStartHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartCamera]);

  const scanPhotoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        canvas.width = Math.floor(img.width * scale);
        canvas.height = Math.floor(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, canvas.width, canvas.height);
        if (decoded?.data) {
          await submitQrToken(decoded.data);
        } else {
          setScanBanner({
            type: 'err',
            text: 'Could not detect a clear QR code in that photo. Move closer to the slip QR code and try again.',
          });
        }
      } finally {
        URL.revokeObjectURL(url);
        e.target.value = '';
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      e.target.value = '';
      setScanBanner({ type: 'err', text: 'Could not read that image.' });
    };
    img.src = url;
  };

  const setStudentStatus = async (stu, nextStatus) => {
    const activeSub = lockedSubject || subject;
    if (!activeSub) return;
    setAttendance((prev) => {
      const curStu = { ...(prev[stu.id] || {}) };
      if (!nextStatus) delete curStu[activeSub];
      else curStu[activeSub] = { status: nextStatus, scannedAt: new Date().toISOString(), method: 'manual' };
      return { ...prev, [stu.id]: curStu };
    });

    try {
      const { res, body } = await fetchWithGeofenceRetry('/api/exam-attendance', {
        method: 'PATCH',
        payload: {
          entries: [{ studentId: stu.id, subject: activeSub, status: nextStatus }],
        },
      });
      if (!res.ok) throw new Error(body?.error || 'Save failed');
    } catch (err) {
      setScanBanner({ type: 'err', text: err?.message || 'Could not save manual attendance update.' });
      loadAttendance();
    }
  };

  const markRemainingAbsent = async () => {
    const activeSub = lockedSubject || subject;
    if (!activeSub) return;
    const unmarked = students.filter((s) => !attendance[s.id]?.[activeSub]?.status);
    if (!unmarked.length) {
      alert(`All ${students.length} students already have attendance recorded for ${activeSub}.`);
      return;
    }
    if (
      !confirm(
        `Mark all ${unmarked.length} remaining un-scanned students in ${activeClasses.join(', ')} as ABSENT for ${activeSub}?`
      )
    ) {
      return;
    }
    const entries = unmarked.map((s) => ({ studentId: s.id, subject: activeSub, status: 'A' }));
    setAttendance((prev) => {
      const next = { ...prev };
      unmarked.forEach((s) => {
        next[s.id] = {
          ...(next[s.id] || {}),
          [activeSub]: { status: 'A', scannedAt: new Date().toISOString(), method: 'manual' },
        };
      });
      return next;
    });

    try {
      const { res, body } = await fetchWithGeofenceRetry('/api/exam-attendance', {
        method: 'PATCH',
        payload: { entries },
      });
      if (!res.ok) throw new Error(body?.error || 'Failed');
      setScanBanner({
        type: 'ok',
        text: `Marked ${unmarked.length} un-scanned candidates ABSENT for ${activeSub}.`,
      });
    } catch (err) {
      setScanBanner({ type: 'err', text: err?.message || 'Could not save bulk absent status.' });
      loadAttendance();
    }
  };

  const activeSub = lockedSubject || subject;

  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const s of students) {
      const st = attendance[s.id]?.[activeSub]?.status || '';
      if (st === 'P') present += 1;
      else if (st === 'A') absent += 1;
    }
    const unmarked = students.length - present - absent;
    const pct = students.length ? Math.round((present / students.length) * 100) : 0;
    return { total: students.length, present, absent, unmarked, pct };
  }, [students, attendance, activeSub]);

  const visibleStudents = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return students.filter((s) => {
      const st = attendance[s.id]?.[activeSub]?.status || '';
      if (filterStatus === 'P' && st !== 'P') return false;
      if (filterStatus === 'A' && st !== 'A') return false;
      if (filterStatus === 'U' && st !== '') return false;
      if (!needle) return true;
      return [s.cls, s.seat, s.name, s.father].join(' ').toLowerCase().includes(needle);
    });
  }, [students, attendance, activeSub, filterStatus, q]);

  const downloadAttendancePdf = async (allSubjectsMatrix = false) => {
    const tag = allSubjectsMatrix ? 'matrix' : 'subject';
    setPdfBusy(tag);
    try {
      await downloadPdf({
        url: '/api/documents',
        body: {
          kind: 'attendance-sheet',
          classes: allSubjectsMatrix ? [cls] : activeClasses,
          subject: allSubjectsMatrix ? '' : activeSub,
        },
        fallbackName: `gbhs-exam-attendance-${allSubjectsMatrix ? cls : activeSub}.pdf`,
      });
    } catch (err) {
      alert(err.message || 'Could not download attendance PDF.');
    } finally {
      setPdfBusy('');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="tiles">
        <div className="tile w">
          <span>Viewing Paper</span>
          <b className="sm" style={{ fontSize: 17 }}>
            {activeSub || 'Select subject'}
            {!lockedSubject && askSubjectOnScan ? ' (Ask on Scan)' : ''}
          </b>
        </div>
        <div className="tile">
          <span>Candidates</span>
          <b>{stats.total}</b>
        </div>
        <div className="tile g">
          <span>Present (QR)</span>
          <b>{stats.present}</b>
        </div>
        <div className="tile r">
          <span>Absent</span>
          <b>{stats.absent}</b>
        </div>
        <div className="tile">
          <span>Unmarked</span>
          <b>{stats.unmarked}</b>
        </div>
        <div className="tile">
          <span>Present %</span>
          <b>{stats.pct}%</b>
        </div>
      </div>

      {/* Timetable Subject Prompt Modal/Card when a Student's Single QR is scanned */}
      {subjectPrompt && (
        <div
          style={{
            background: '#f4fbf6',
            border: '2px solid #01411c',
            borderRadius: 14,
            padding: 16,
            boxShadow: '0 8px 28px rgba(1,65,28,.18)',
            display: 'grid',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#01411c', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                🎫 Exam Slip Verified — Select Subject Paper from Timetable
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#0b2447', marginTop: 2 }}>
                {subjectPrompt.student.name}{' '}
                <span style={{ fontSize: 14, fontWeight: 600, color: '#4a5570' }}>
                  {subjectPrompt.student.father ? `S/O ${subjectPrompt.student.father} · ` : ''}
                  Class {subjectPrompt.student.cls} · Seat {subjectPrompt.student.seat || '—'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubjectPrompt(null)}
              disabled={promptBusy}
            >
              ✕ Cancel
            </button>
          </div>

          {subjectPrompt.suggestedSubject && (
            <div className="row" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className="pri"
                disabled={promptBusy}
                onClick={() => confirmPromptSubject(subjectPrompt.suggestedSubject)}
                style={{ background: '#01411c', padding: '10px 18px', fontSize: 14.5 }}
              >
                {promptBusy
                  ? 'Marking Present…'
                  : `✓ Mark Present for ${subjectPrompt.suggestedSubject} (Recommended per Timetable)`}
              </button>
            </div>
          )}

          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#33415c' }}>
            Or tap any scheduled subject from Class {subjectPrompt.student.cls} Timetable:
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))',
              gap: 8,
            }}
          >
            {subjectPrompt.schedule.map((item, idx) => {
              const isPresent = item.attendance?.status === 'P';
              const isSuggested = item.subject === subjectPrompt.suggestedSubject;
              return (
                <button
                  key={item.subject}
                  type="button"
                  disabled={promptBusy}
                  onClick={() => confirmPromptSubject(item.subject)}
                  style={{
                    textAlign: 'left',
                    padding: '9px 11px',
                    borderRadius: 10,
                    border: isSuggested ? '2px solid #01411c' : '1px solid #c6d6cc',
                    background: isPresent ? '#e8f8ef' : '#fff',
                    display: 'grid',
                    gap: 2,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <b style={{ color: '#0b2447', fontSize: 13.5 }}>
                      {idx + 1}. {item.subject}
                    </b>
                    {item.isToday ? (
                      <span
                        style={{
                          background: '#01411c',
                          color: '#fff',
                          fontSize: 10,
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: 999,
                        }}
                      >
                        TODAY
                      </span>
                    ) : isPresent ? (
                      <span style={{ color: '#0c7a3b', fontSize: 11, fontWeight: 800 }}>✓ Present</span>
                    ) : null}
                  </div>
                  <small style={{ color: '#5a6580', fontSize: 11.5 }}>
                    {item.examDate ? `${item.examDateFormatted} · ${item.examTime}` : item.examTime}
                  </small>
                </button>
              );
            })}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#33415c', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={lockAfterPrompt}
              onChange={(e) => setLockAfterPrompt(e.target.checked)}
            />
            Keep chosen subject locked for fast continuous hall scanning of remaining students
          </label>
        </div>
      )}

      {/* Scope & Subject controls */}
      <div
        style={{
          background: '#fff',
          padding: 16,
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(20,40,90,.08)',
          borderTop: '4px solid #01411c',
          display: 'grid',
          gap: 12,
        }}
      >
        <div className="row" style={{ marginBottom: 0 }}>
          {!lockedSubject ? (
            <>
              <button
                type="button"
                className={'pill ' + (scopeMode === 'single-class' ? 'on' : '')}
                onClick={() => setScopeMode('single-class')}
              >
                Selected class ({cls})
              </button>
              {scopeMode === 'single-class' && (
                <select
                  aria-label="Choose class for attendance"
                  value={cls}
                  onChange={(e) => {
                    setCls(e.target.value);
                    if (onSelectClass) onSelectClass(e.target.value);
                  }}
                >
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className={'pill ' + (scopeMode === 'junior' ? 'on' : '')}
                onClick={() => setScopeMode('junior')}
              >
                Classes VI, VII &amp; VIII (All Junior)
              </button>
              <button
                type="button"
                className={'pill ' + (scopeMode === 'subject-all' ? 'on' : '')}
                onClick={() => setScopeMode('subject-all')}
              >
                All classes taking subject
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <span>Timetable Paper:</span>
                <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                  {availableSubjects.map((s) => {
                    const ttRow = (timetable?.[classLevel] || []).find((r) => r.subject === s);
                    const dateNote = ttRow?.examDate
                      ? ttRow.examDate === todayIso
                        ? ' — TODAY'
                        : ` (${ttRow.examDate})`
                      : '';
                    return (
                      <option key={s} value={s}>
                        {s}
                        {dateNote}
                      </option>
                    );
                  })}
                </select>
              </label>
            </>
          ) : (
            <>
              <button
                type="button"
                className={'pill ' + (scopeMode === 'all-allowed' ? 'on' : '')}
                onClick={() => setScopeMode('all-allowed')}
              >
                All my {lockedSubject} classes ({effectiveAllowedClasses.join(', ')})
              </button>
              {effectiveAllowedClasses.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={'pill ' + (scopeMode === 'single-class' && cls === c ? 'on' : '')}
                  onClick={() => {
                    setCls(c);
                    setScopeMode('single-class');
                  }}
                >
                  {c}
                </button>
              ))}
            </>
          )}
        </div>

        {!lockedSubject && (
          <div className="row" style={{ marginBottom: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#33415c' }}>When QR is scanned:</span>
            <button
              type="button"
              className={'pill ' + (askSubjectOnScan ? 'on' : '')}
              onClick={() => setAskSubjectOnScan(true)}
            >
              🗓️ Ask Subject from Timetable
            </button>
            <button
              type="button"
              className={'pill ' + (!askSubjectOnScan ? 'on' : '')}
              onClick={() => setAskSubjectOnScan(false)}
            >
              ⚡ Instant Mark for {activeSub}
            </button>
            {todayTimetablePaper && (
              <span style={{ fontSize: 12.5, color: '#0c7a3b', fontWeight: 700 }}>
                📅 Scheduled today ({classLevel}): {todayTimetablePaper.subject} ({todayTimetablePaper.examTime})
              </span>
            )}
          </div>
        )}

        <div className="row" style={{ marginBottom: 0 }}>
          {!cameraOn ? (
            <button type="button" className="pri" onClick={startCamera}>
              📷 Start Live Camera QR Scanner ({!lockedSubject && askSubjectOnScan ? 'Timetable Prompt' : activeSub})
            </button>
          ) : (
            <button type="button" className="del" onClick={stopCamera}>
              ⏹ Stop Camera Scanner
            </button>
          )}

          <label className="file-btn">
            📸 Scan QR Photo
            <input type="file" accept="image/*" capture="environment" onChange={scanPhotoFile} />
          </label>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualInput.trim()) return;
              submitQrToken(manualInput);
              setManualInput('');
            }}
            style={{ display: 'inline-flex', gap: 6, flex: '1 1 240px' }}
          >
            <input
              placeholder="USB QR scanner gun or paste student slip QR link…"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <button type="submit">Scan / Verify</button>
          </form>
        </div>

        {cameraErr && <div className="warn">⚠ {cameraErr}</div>}

        {cameraOn && (
          <div
            style={{
              display: 'grid',
              gap: 8,
              justifyItems: 'center',
              background: '#0b1829',
              padding: 12,
              borderRadius: 12,
              color: '#fff',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              {!lockedSubject && askSubjectOnScan ? (
                <>Point camera at the student&apos;s <b style={{ color: '#6ee7b7' }}>single Exam Slip QR</b> — it will ask which timetable subject to mark</>
              ) : (
                <>Point camera at the student&apos;s <b style={{ color: '#6ee7b7' }}>Exam Slip QR</b> to mark <b style={{ color: '#6ee7b7' }}>{activeSub}</b></>
              )}
            </div>
            <video
              ref={videoRef}
              playsInline
              muted
              style={{
                width: 'min(440px, 100%)',
                maxHeight: 300,
                borderRadius: 10,
                border: '2px solid #22c55e',
                objectFit: 'cover',
                background: '#000',
              }}
            />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>
        )}

        {scanBanner && (
          <div
            className={scanBanner.type === 'ok' ? 'sync synced' : 'warn'}
            style={{
              padding: '8px 14px',
              fontSize: 13.5,
              background: scanBanner.type === 'warn' ? '#fff8e6' : undefined,
              color: scanBanner.type === 'warn' ? '#9a6700' : undefined,
              borderColor: scanBanner.type === 'warn' ? '#f5d487' : undefined,
            }}
          >
            {scanBanner.text}
          </div>
        )}

        {recentScans.length > 0 && (
          <div style={{ fontSize: 12.5, color: '#4a5570' }}>
            <b>Recent QR scans:</b>{' '}
            {recentScans.map((r, idx) => (
              <span key={`${r.studentId}-${r.subject}-${idx}`} style={{ marginRight: 10 }}>
                ✓ <b>{r.cls}</b> Seat {r.seat} ({r.name} · {r.subject})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Filter & Actions row */}
      <div className="row">
        <input
          placeholder="Search seat no, candidate, father…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ minWidth: 220 }}
        />
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="all">All candidates ({stats.total})</option>
          <option value="P">Present ({stats.present})</option>
          <option value="A">Absent ({stats.absent})</option>
          <option value="U">Unmarked ({stats.unmarked})</option>
        </select>
        <button type="button" onClick={markRemainingAbsent}>
          Mark remaining unmarked Absent
        </button>
        <button
          type="button"
          className="pri"
          disabled={!!pdfBusy}
          onClick={() => downloadAttendancePdf(false)}
        >
          {pdfBusy === 'subject' ? 'Preparing PDF…' : `Download ${activeSub} Attendance PDF`}
        </button>
        {!lockedSubject && scopeMode === 'single-class' && (
          <button
            type="button"
            disabled={!!pdfBusy}
            onClick={() => downloadAttendancePdf(true)}
          >
            {pdfBusy === 'matrix' ? 'Preparing PDF…' : `Class ${cls} All-Subjects Matrix PDF`}
          </button>
        )}
      </div>

      {/* Attendance Table */}
      <div className="scroll" style={{ maxHeight: '64vh' }}>
        <table className="grid">
          <thead>
            <tr>
              <th className="c">#</th>
              <th>Class</th>
              <th>Seat No.</th>
              <th>Name of candidate</th>
              <th>Father&apos;s name</th>
              <th className="c">{activeSub} Attendance</th>
              <th>Scanned / Recorded</th>
              <th className="c">Manual Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8}>Loading examination attendance…</td>
              </tr>
            ) : visibleStudents.length === 0 ? (
              <tr>
                <td colSpan={8}>No candidates match these filters.</td>
              </tr>
            ) : (
              visibleStudents.map((stu, i) => {
                const rec = attendance[stu.id]?.[activeSub];
                const st = rec?.status || '';
                return (
                  <tr key={stu.id} className={st === 'A' ? 'rf' : ''}>
                    <td className="c">{i + 1}</td>
                    <td><b>{stu.cls}</b></td>
                    <td>{stu.seat}</td>
                    <td className="nm">{stu.name}</td>
                    <td>{stu.father}</td>
                    <td className="c">
                      <span
                        className={
                          'chip ' + (st === 'P' ? 'pass' : st === 'A' ? 'failc' : 'inc')
                        }
                      >
                        {st === 'P'
                          ? rec?.method === 'qr'
                            ? 'PRESENT · QR'
                            : 'PRESENT'
                          : st === 'A'
                            ? 'ABSENT'
                            : 'UNMARKED'}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: '#5a6580' }}>
                      {rec?.scannedAt
                        ? `${new Date(rec.scannedAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}${rec.scannedBy ? ` · ${rec.scannedBy}` : ''}`
                        : '—'}
                    </td>
                    <td className="c">
                      <div className="row" style={{ marginBottom: 0, justifyContent: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setStudentStatus(stu, 'P')}
                          style={
                            st === 'P'
                              ? { background: '#e8f8ef', borderColor: '#0c7a3b', color: '#0c7a3b', fontWeight: 700 }
                              : undefined
                          }
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudentStatus(stu, 'A')}
                          style={
                            st === 'A'
                              ? { background: '#fff1f0', borderColor: '#c1121f', color: '#c1121f', fontWeight: 700 }
                              : undefined
                          }
                        >
                          Absent
                        </button>
                        {st && (
                          <button type="button" onClick={() => setStudentStatus(stu, '')}>
                            Clear
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
