'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { downloadPdf } from '../lib/download-pdf';
import { ALL_SUBJECTS, CLASSES, classesForSubject, subjectsFor } from '../lib/subjects';

const JUNIOR_CLASSES = ['VI-A', 'VI-B', 'VII-A', 'VII-B', 'VIII-A', 'VIII-B'];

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
  initialScanToken = '',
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

  useEffect(() => {
    if (!lockedSubject && CLASSES.includes(selectedClass)) {
      setCls(selectedClass);
    }
  }, [selectedClass, lockedSubject]);

  const defaultSub = useMemo(() => {
    if (lockedSubject) return lockedSubject;
    const subs = subjectsFor(cls);
    return subs[0] || 'English';
  }, [lockedSubject, cls]);

  const [subject, setSubject] = useState(defaultSub);
  useEffect(() => {
    if (lockedSubject) {
      setSubject(lockedSubject);
    } else {
      const subs = scopeMode === 'junior' ? subjectsFor('VI-A') : subjectsFor(cls);
      if (subject && !subs.includes(subject)) {
        setSubject(subs[0] || 'English');
      }
    }
  }, [lockedSubject, cls, scopeMode, subject]);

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
    return subjectsFor(cls);
  }, [lockedSubject, scopeMode, cls]);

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

  const submitQrToken = useCallback(
    async (rawText) => {
      const cleaned = String(rawText || '').trim();
      if (!cleaned) return;

      const now = Date.now();
      const prevTime = cooldownRef.current.get(cleaned) || 0;
      if (now - prevTime < 3500) return;
      cooldownRef.current.set(cleaned, now);

      try {
        const res = await fetch('/api/exam-attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: cleaned,
            expectedSubject: lockedSubject || subjectRef.current || '',
          }),
        });
        const body = await res.json();
        if (!res.ok) {
          playTone(false);
          if (body?.code === 'WRONG_SUBJECT') {
            // Allow faster retry if camera caught adjacent subject QR
            cooldownRef.current.set(cleaned, now - 2200);
            setScanBanner({
              type: 'warn',
              text: body.error,
            });
          } else {
            setScanBanner({
              type: 'err',
              text: body?.error || 'Invalid QR code.',
            });
          }
          return;
        }

        playTone(true);
        const rec = body.record;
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
        setRecentScans((prev) => [rec, ...prev.filter((x) => !(x.studentId === rec.studentId && x.subject === rec.subject))].slice(0, 8));
        setScanBanner({
          type: 'ok',
          text: body.alreadyMarked
            ? `✓ Already PRESENT: Seat ${rec.seat || '—'} · ${rec.name} (${rec.cls}) — ${rec.subject}`
            : `✓ Marked PRESENT: Seat ${rec.seat || '—'} · ${rec.name} (${rec.cls}) — ${rec.subject}`,
        });
      } catch {
        playTone(false);
        setScanBanner({ type: 'err', text: 'Network error while verifying QR scan.' });
      }
    },
    [lockedSubject]
  );

  useEffect(() => {
    if (!initialScanToken) return;
    submitQrToken(initialScanToken);
    if (onConsumedScanToken) onConsumedScanToken();
  }, [initialScanToken, submitQrToken, onConsumedScanToken]);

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
        if (video.readyState >= 2 && video.videoWidth > 0) {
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
            text: 'Could not detect a clear QR code in that photo. Move closer to the single subject QR box and try again.',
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
      const res = await fetch('/api/exam-attendance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: [{ studentId: stu.id, subject: activeSub, status: nextStatus }],
        }),
      });
      if (!res.ok) throw new Error('Save failed');
    } catch {
      setScanBanner({ type: 'err', text: 'Could not save manual attendance update.' });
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
      const res = await fetch('/api/exam-attendance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });
      if (!res.ok) throw new Error('Failed');
      setScanBanner({
        type: 'ok',
        text: `Marked ${unmarked.length} un-scanned candidates ABSENT for ${activeSub}.`,
      });
    } catch {
      setScanBanner({ type: 'err', text: 'Could not save bulk absent status.' });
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
          <span>Paper (QR Lock)</span>
          <b className="sm" style={{ fontSize: 17 }}>{activeSub || 'Any subject'}</b>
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
                <span>Today&apos;s Paper:</span>
                <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                  {availableSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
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

        <div className="row" style={{ marginBottom: 0 }}>
          {!cameraOn ? (
            <button type="button" className="pri" onClick={startCamera}>
              📷 Start Live Camera QR Scanner ({activeSub})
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
              placeholder="USB QR scanner gun or paste QR verification link…"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <button type="submit">Verify &amp; Mark</button>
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
              Point camera at the <b style={{ color: '#6ee7b7' }}>{activeSub}</b> QR box on the student&apos;s Exam Slip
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
              background:
                scanBanner.type === 'warn'
                  ? '#fff8e6'
                  : undefined,
              color:
                scanBanner.type === 'warn'
                  ? '#9a6700'
                  : undefined,
              borderColor:
                scanBanner.type === 'warn'
                  ? '#f5d487'
                  : undefined,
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
                ✓ <b>{r.cls}</b> Seat {r.seat} ({r.name})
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
