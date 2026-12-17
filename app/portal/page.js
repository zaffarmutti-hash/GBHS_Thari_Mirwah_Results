'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import seed from '../../lib/seed';
import { ALL_SUBJECTS, CLASSES, classesForSubject, subjectsFor, gradeOf } from '../../lib/subjects';
import { SCHOOL } from '../../lib/school';
import { downloadCsv, parseCsv, toCsv } from '../../lib/csv';
import StaffGate from '../../components/StaffGate';
import GeneralRegister from '../../components/GeneralRegister';
import TeacherRecords from '../../components/TeacherRecords';
import IdentityCards from '../../components/IdentityCards';
import SingleSubjectEntry from '../../components/SingleSubjectEntry';
import SubjectPinsManager from '../../components/SubjectPinsManager';
import SubjectTeacherDesk from '../../components/SubjectTeacherDesk';

const KEY = 'gbhs-result-v1';
const MIGRATED_KEY = 'gbhs-neon-migrated-v1';
const DEF_CFG = { school: 'Government Boys High School, Thari Mirwah', exam: 'Mid Term Examination 2026-27', max: 100, pass: 33 };
const initDb = () => ({
  students: Object.fromEntries(Object.entries(seed).map(([c, l]) => [c, l.map((s, i) => ({ id: `${c}-${i}`, seat: s.seat, name: s.name, father: '' }))])),
  marks: {},
});

const hasLocalWork = (parsed) => {
  if (!parsed?.db) return false;
  const hasMarks = Object.values(parsed.db.marks || {}).some(
    (cm) => cm && Object.values(cm).some((sm) => sm && Object.values(sm).some((v) => v !== '' && v !== undefined))
  );
  if (hasMarks) return true;
  const def = initDb().students;
  return JSON.stringify(parsed.db.students) !== JSON.stringify(def);
};

const emptyQueue = () => ({
  cfg: null,
  upsertStudents: new Map(),
  deleteStudents: new Set(),
  clearClassMarks: new Set(),
  upsertMarks: new Map(),
});

const remarkOf = (r) =>
  r.result === 'INCOMPLETE' ? '' :
  r.result === 'FAIL' ? 'Needs improvement' :
  r.grade === 'A-1' ? 'Excellent' :
  r.grade === 'A' ? 'Very good' :
  r.grade === 'B' ? 'Good' :
  r.grade === 'C' ? 'Satisfactory' : 'Fair';

const Chip = ({ r }) => (
  <span className={'chip ' + (r.result === 'PASS' ? 'pass' : r.result === 'FAIL' ? 'failc' : 'inc')}>
    {r.result === 'PASS' ? 'PASS' : r.result === 'FAIL' ? `FAIL (${r.fails.length})` : 'PENDING'}
  </span>
);
const NAV = [
  ['register', '📒', 'General Register'],
  ['teachers', '🧑‍🏫', 'Teachers'],
  ['students', '👥', 'Exam roster'],
  ['marks', '✏️', 'Marks entry'],
  ['subject-pins', '🔑', 'Subject PINs'],
  ['results', '📊', 'Results'],
  ['cards', '🪪', 'ID cards'],
  ['print', '🖨️', 'Result print'],
  ['inquiries', '✉️', 'Inquiries'],
  ['settings', '⚙️', 'Settings / Backup'],
];
const EXAM_TABS = new Set(['students', 'marks', 'results', 'print']);
const emptyOffice = () => ({
  upsertRegister: new Map(),
  deleteRegister: new Set(),
  upsertTeachers: new Map(),
  deleteTeachers: new Set(),
});
const medal = (n) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : '');

export default function Page() {
  const [db, setDb] = useState(initDb);
  const [cfg, setCfg] = useState(DEF_CFG);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState('loading'); // 'loading' | 'saving' | 'synced' | 'error'
  const [syncMsg, setSyncMsg] = useState('');
  const [cls, setCls] = useState('X-A');
  const [tab, setTab] = useState('register');
  const [mode, setMode] = useState('cards');
  const [warn, setWarn] = useState('');
  const [open, setOpen] = useState(false);
  const [printDate, setPrintDate] = useState('');
  const [gate, setGate] = useState('checking');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [curPin, setCurPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinNotice, setPinNotice] = useState({ type: '', text: '' });
  const [loginMode, setLoginMode] = useState('office');
  const [loginSubject, setLoginSubject] = useState('Urdu');
  const [subjectDesk, setSubjectDesk] = useState(null);
  const [markSub, setMarkSub] = useState('all');
  const [subPrintMeta, setSubPrintMeta] = useState({ subject: '', classLabel: '', teacherName: '' });
  const [inquiries, setInquiries] = useState([]);
  const [register, setRegister] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [printRows, setPrintRows] = useState([]);

  const queueRef = useRef(emptyQueue());
  const officeRef = useRef(emptyOffice());
  const officeTimer = useRef(null);
  const officeInflight = useRef(false);
  const timerRef = useRef(null);
  const inflightRef = useRef(false);

  const flushNow = useCallback(async (keepalive = false) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const q = queueRef.current;
    const payload = {
      cfg: q.cfg,
      deleteStudents: Array.from(q.deleteStudents),
      upsertStudents: Array.from(q.upsertStudents.values()),
      clearClassMarks: Array.from(q.clearClassMarks),
      upsertMarks: Array.from(q.upsertMarks.values()),
    };
    const hasWork =
      payload.cfg ||
      payload.deleteStudents.length > 0 ||
      payload.upsertStudents.length > 0 ||
      payload.clearClassMarks.length > 0 ||
      payload.upsertMarks.length > 0;

    if (!hasWork) return;
    if (inflightRef.current && !keepalive) {
      timerRef.current = setTimeout(() => flushNow(false), 250);
      return;
    }

    queueRef.current = emptyQueue();
    inflightRef.current = true;
    setSync('saving');

    try {
      const res = await fetch('/api/state', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setSyncMsg(errBody?.code === 'NO_DB_URL' ? 'Set DATABASE_URL in Vercel' : 'DB sync failed');
        throw new Error(`HTTP ${res.status}`);
      }
      setSyncMsg('');
      inflightRef.current = false;

      const next = queueRef.current;
      const morePending =
        next.cfg ||
        next.deleteStudents.size > 0 ||
        next.upsertStudents.size > 0 ||
        next.clearClassMarks.size > 0 ||
        next.upsertMarks.size > 0;
      if (morePending) {
        timerRef.current = setTimeout(() => flushNow(false), 150);
      } else {
        setSync('synced');
      }
    } catch {
      inflightRef.current = false;
      // Restore unsent changes unless superseded by newer edits
      const cur = queueRef.current;
      if (payload.cfg && !cur.cfg) cur.cfg = payload.cfg;
      payload.deleteStudents.forEach((id) => {
        if (!cur.upsertStudents.has(id)) cur.deleteStudents.add(id);
      });
      payload.upsertStudents.forEach((s) => {
        if (!cur.upsertStudents.has(s.id) && !cur.deleteStudents.has(s.id)) cur.upsertStudents.set(s.id, s);
      });
      payload.clearClassMarks.forEach((c) => cur.clearClassMarks.add(c));
      payload.upsertMarks.forEach((m) => {
        const key = `${m.studentId}::${m.subject}`;
        if (!cur.upsertMarks.has(key)) cur.upsertMarks.set(key, m);
      });
      setSync('error');
    }
  }, []);

  const scheduleFlush = useCallback(
    (delay = 350) => {
      setSync('saving');
      if (timerRef.current) clearTimeout(timerRef.current);
      if (delay <= 0) {
        flushNow(false);
      } else {
        timerRef.current = setTimeout(() => flushNow(false), delay);
      }
    },
    [flushNow]
  );

  const flushOffice = useCallback(async (keepalive = false) => {
    if (officeTimer.current) {
      clearTimeout(officeTimer.current);
      officeTimer.current = null;
    }
    const q = officeRef.current;
    const payload = {
      deleteRegister: Array.from(q.deleteRegister),
      upsertRegister: Array.from(q.upsertRegister.values()),
      deleteTeachers: Array.from(q.deleteTeachers),
      upsertTeachers: Array.from(q.upsertTeachers.values()),
    };
    const hasWork =
      payload.deleteRegister.length ||
      payload.upsertRegister.length ||
      payload.deleteTeachers.length ||
      payload.upsertTeachers.length;
    if (!hasWork) return;
    if (officeInflight.current && !keepalive) {
      officeTimer.current = setTimeout(() => flushOffice(false), 250);
      return;
    }
    officeRef.current = emptyOffice();
    officeInflight.current = true;
    setSync('saving');
    try {
      const res = await fetch('/api/office', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      officeInflight.current = false;
      const next = officeRef.current;
      const more =
        next.deleteRegister.size ||
        next.upsertRegister.size ||
        next.deleteTeachers.size ||
        next.upsertTeachers.size;
      if (more) officeTimer.current = setTimeout(() => flushOffice(false), 150);
      else setSync('synced');
    } catch {
      officeInflight.current = false;
      const cur = officeRef.current;
      payload.deleteRegister.forEach((id) => {
        if (!cur.upsertRegister.has(id)) cur.deleteRegister.add(id);
      });
      payload.upsertRegister.forEach((r) => {
        if (!cur.upsertRegister.has(r.id) && !cur.deleteRegister.has(r.id)) cur.upsertRegister.set(r.id, r);
      });
      payload.deleteTeachers.forEach((id) => {
        if (!cur.upsertTeachers.has(id)) cur.deleteTeachers.add(id);
      });
      payload.upsertTeachers.forEach((r) => {
        if (!cur.upsertTeachers.has(r.id) && !cur.deleteTeachers.has(r.id)) cur.upsertTeachers.set(r.id, r);
      });
      setSync('error');
      setSyncMsg('Office records failed to save');
    }
  }, []);

  const scheduleOffice = useCallback(
    (delay = 350) => {
      setSync('saving');
      if (officeTimer.current) clearTimeout(officeTimer.current);
      if (delay <= 0) flushOffice(false);
      else officeTimer.current = setTimeout(() => flushOffice(false), delay);
    },
    [flushOffice]
  );

  useEffect(() => {
    let cancelled = false;
    let preferSubject = false;
    try {
      const params = new URLSearchParams(window.location.search);
      const qSub = params.get('subject');
      if (qSub && ALL_SUBJECTS.includes(qSub)) {
        setLoginSubject(qSub);
        setLoginMode('subject');
        preferSubject = true;
      } else if (params.get('mode') === 'subject') {
        setLoginMode('subject');
        preferSubject = true;
      }
    } catch {}

    Promise.all([
      fetch('/api/staff-session', { cache: 'no-store' }).then(async (r) => ({
        ok: r.ok,
        body: await r.json().catch(() => ({})),
      })),
      fetch('/api/subject-marks?check=1', { cache: 'no-store' }).then(async (r) => ({
        ok: r.ok,
        body: await r.json().catch(() => ({})),
      })),
    ])
      .then(([staffRes, subRes]) => {
        if (cancelled) return;
        if (!staffRes.ok) {
          throw new Error(staffRes.body?.error || 'Could not verify staff session.');
        }
        if (preferSubject && subRes.ok && subRes.body?.authenticated) {
          setSubjectDesk(subRes.body);
          setGate('subject');
          return;
        }
        if (staffRes.body?.authenticated) {
          setGate(staffRes.body.mustChange ? 'change' : 'ok');
          return;
        }
        if (subRes.ok && subRes.body?.authenticated) {
          setSubjectDesk(subRes.body);
          setGate('subject');
          return;
        }
        setGate('need');
      })
      .catch((err) => {
        if (cancelled) return;
        setGate('need');
        setAuthError(err.message || 'Could not verify staff session.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (gate !== 'ok') return;
    fetch('/api/office', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.register)) setRegister(d.register);
        if (Array.isArray(d.teachers)) setTeachers(d.teachers);
      })
      .catch(() => {});
  }, [gate]);

  useEffect(() => {
    if (gate !== 'ok' || tab !== 'inquiries') return;
    fetch('/api/inquiry', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setInquiries(d.inquiries || []))
      .catch(() => setInquiries([]));
  }, [gate, tab]);

  useEffect(() => {
    if (gate !== 'ok') return;
    let cancelled = false;
    let localParsed = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        localParsed = JSON.parse(raw);
        if (localParsed?.db) {
          setDb(localParsed.db);
          setCfg({ ...DEF_CFG, ...localParsed.cfg });
        }
      }
    } catch {}

    (async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          if (!cancelled) setSyncMsg(errBody?.code === 'NO_DB_URL' ? 'Set DATABASE_URL in Vercel' : 'DB sync failed');
          throw new Error(`HTTP ${res.status}`);
        }
        const remote = await res.json();
        if (cancelled) return;
        setSyncMsg('');

        const alreadyMigrated = localStorage.getItem(MIGRATED_KEY) === '1';
        if (!alreadyMigrated && remote?.meta?.markCount === 0 && hasLocalWork(localParsed)) {
          // Preserve pre-existing browser data by uploading it once to Neon Postgres
          const putRes = await fetch('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ db: localParsed.db, cfg: { ...DEF_CFG, ...localParsed.cfg } }),
          });
          if (putRes.ok) {
            const saved = await putRes.json();
            if (!cancelled) {
              setDb(saved.db);
              setCfg({ ...DEF_CFG, ...saved.cfg });
              localStorage.setItem(MIGRATED_KEY, '1');
              setSync('synced');
            }
          } else {
            setSync('error');
          }
        } else {
          setDb(remote.db);
          setCfg({ ...DEF_CFG, ...remote.cfg });
          localStorage.setItem(MIGRATED_KEY, '1');
          setSync('synced');
        }
      } catch {
        if (!cancelled) setSync('error');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        flushNow(true);
        flushOffice(true);
      }
    };
    const onPageHide = () => {
      flushNow(true);
      flushOffice(true);
    };
    window.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      cancelled = true;
      window.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushNow, flushOffice, gate]);

  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ db, cfg }));
      } catch {}
    }
  }, [db, cfg, ready]);

  const subs = subjectsFor(cls);
  const list = db.students[cls] || [];
  const marks = db.marks[cls] || {};
  const max = Math.min(100, Math.max(1, Math.floor(Number(cfg.max)) || 100)); // never above 100
  const passMark = Math.ceil((max * (Number(cfg.pass) || 33)) / 100);

  const upd = (id, k, v) => {
    setDb((d) => {
      const curList = d.students[cls] || [];
      const nextList = curList.map((s, idx) => {
        if (s.id !== id) return s;
        const updated = { ...s, [k]: v };
        queueRef.current.upsertStudents.set(id, { ...updated, cls, sortOrder: idx });
        return updated;
      });
      return { ...d, students: { ...d.students, [cls]: nextList } };
    });
    scheduleFlush(350);
  };

  const addStu = () => {
    const newStu = { id: `${cls}-${Date.now()}`, seat: '', name: '', father: '' };
    setDb((d) => {
      const curList = d.students[cls] || [];
      queueRef.current.upsertStudents.set(newStu.id, { ...newStu, cls, sortOrder: curList.length });
      return { ...d, students: { ...d.students, [cls]: [...curList, newStu] } };
    });
    scheduleFlush(50);
  };

  const delStu = (id) => {
    if (!confirm('Delete this student and their marks?')) return;
    setDb((d) => {
      const nextList = (d.students[cls] || []).filter((s) => s.id !== id);
      const nextClsMarks = { ...(d.marks[cls] || {}) };
      delete nextClsMarks[id];
      return {
        ...d,
        students: { ...d.students, [cls]: nextList },
        marks: { ...d.marks, [cls]: nextClsMarks },
      };
    });
    queueRef.current.upsertStudents.delete(id);
    for (const key of Array.from(queueRef.current.upsertMarks.keys())) {
      if (key.startsWith(`${id}::`)) queueRef.current.upsertMarks.delete(key);
    }
    queueRef.current.deleteStudents.add(id);
    scheduleFlush(0);
  };

  // ---- smart marks entry: focus helpers ----
  const focusCell = (r, c) => {
    const el = document.querySelector(`[data-r="${r}"][data-c="${c}"]`);
    if (el) { el.focus(); return true; }
    return false;
  };
  // next student in the same subject; at the last student continue with the next subject (top)
  const gotoNext = (r, c) => { if (!focusCell(r + 1, c)) focusCell(0, c + 1); };

  // Auto-jump rules (max marks 100):
  //   - two digits typed (e.g. 85)                 -> saved, jumps to next student
  //   - 'A' (absent)                               -> jumps
  //   - '00' (or 000)                              -> full marks (100), jumps
  //   - a single digit that cannot grow any more   -> jumps (e.g. max 50 and you type 6)
  //   - one-digit marks (0-9)                      -> press Enter / Tab / ArrowDown
  // Typing three digits (100) still works, it is simply never required.
  const digitLimit = max >= 100 ? 2 : String(max).length;
  const setMark = (id, sub, raw, r, c) => {
    const t = raw.trim().toUpperCase();
    let v = '';
    let jump = false;
    if (t.includes('A')) {
      v = 'A';
      jump = true;
    } else {
      const digits = t.replace(/\D/g, '');
      if (digits.length >= 2 && /^0+$/.test(digits)) {
        v = String(max); // 00 => full marks
        jump = true;
      } else {
        v = digits.replace(/^0+(?=\d)/, '');
        if (v !== '' && Number(v) > max) {
          v = String(max);
          jump = true;
          setWarn(`Marks cannot be more than ${max}`);
          setTimeout(() => setWarn(''), 2200);
        } else if (v !== '' && (digits.length >= digitLimit || Number(v) * 10 > max)) {
          jump = true;
        }
      }
    }
    setDb((d) => ({ ...d, marks: { ...d.marks, [cls]: { ...(d.marks[cls] || {}), [id]: { ...((d.marks[cls] || {})[id] || {}), [sub]: v } } } }));
    queueRef.current.upsertMarks.set(`${id}::${sub}`, { studentId: id, subject: sub, mark: v });
    scheduleFlush(350);
    if (jump) setTimeout(() => gotoNext(r, c), 0);
  };

  const updateCfg = (patch) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      queueRef.current.cfg = next;
      return next;
    });
    scheduleFlush(400);
  };

  const nav = (e, r, c) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); gotoNext(r, c); }
    if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(r - 1, c); }
  };

  const results = useMemo(() => {
    const rows = list.map((s) => {
      const m = marks[s.id] || {};
      let total = 0, entered = 0, fails = [];
      subs.forEach((sub) => {
        const v = m[sub];
        if (v === undefined || v === '') return;
        entered++;
        const n = v === 'A' ? 0 : Number(v);
        total += n;
        if (n < passMark) fails.push(sub);
      });
      const complete = entered === subs.length;
      const pct = (total / (subs.length * max)) * 100;
      const result = !complete ? 'INCOMPLETE' : fails.length ? 'FAIL' : 'PASS';
      return { ...s, m, total, pct, grade: complete ? (fails.length ? 'F' : gradeOf(pct)) : '-', fails, result };
    });
    const ranked = rows.filter((r) => r.result === 'PASS').sort((a, b) => b.total - a.total);
    ranked.forEach((r, i) => { r.rank = i > 0 && ranked[i - 1].total === r.total ? ranked[i - 1].rank : i + 1; });
    return rows;
  }, [list, marks, subs, max, passMark]);

  const doPrint = (m, rows) => {
    setPrintDate(new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }));
    setMode(m);
    if (rows) setPrintRows(rows);
    setTimeout(() => window.print(), 200);
  };
  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ db, cfg })], { type: 'application/json' }));
    a.download = 'gbhs-results-backup.json'; a.click();
  };
  const pushFullStateToDb = async (nextDb, nextCfg) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    queueRef.current = emptyQueue();
    setSync('saving');
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ db: nextDb, cfg: nextCfg }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const saved = await res.json();
      setDb(saved.db);
      setCfg({ ...DEF_CFG, ...saved.cfg });
      setSync('synced');
    } catch {
      setSync('error');
    }
  };
  const importJson = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text()
      .then((t) => {
        const p = JSON.parse(t);
        if (!p?.db?.students) throw new Error('Invalid backup file');
        const nextCfg = { ...DEF_CFG, ...p.cfg };
        setDb(p.db);
        setCfg(nextCfg);
        pushFullStateToDb(p.db, nextCfg);
      })
      .catch(() => alert('Could not read backup JSON file.'))
      .finally(() => { e.target.value = ''; });
  };
  const resetClassMarks = () => {
    if (!confirm(`Clear ALL marks of class ${cls}?`)) return;
    const idsInClass = new Set((db.students[cls] || []).map((s) => s.id));
    for (const [key, val] of Array.from(queueRef.current.upsertMarks.entries())) {
      if (idsInClass.has(val.studentId)) queueRef.current.upsertMarks.delete(key);
    }
    queueRef.current.clearClassMarks.add(cls);
    setDb((d) => ({ ...d, marks: { ...d.marks, [cls]: {} } }));
    scheduleFlush(0);
  };

  const unlock = async (e) => {
    e.preventDefault();
    setAuthError('');
    setGate('checking');
    try {
      const response = await fetch('/api/staff-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const body = await response.json();
      if (!response.ok) {
        setAuthError(body.error || 'Could not verify staff password.');
        setGate('need');
        return;
      }
      setPassword('');
      setGate(body.mustChange ? 'change' : 'ok');
    } catch {
      setAuthError('Could not verify staff password. Try again.');
      setGate('need');
    }
  };

  const unlockSubject = async (e) => {
    e.preventDefault();
    setAuthError('');
    setGate('checking');
    try {
      const response = await fetch('/api/subject-marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: loginSubject, pin: password }),
      });
      const body = await response.json();
      if (!response.ok) {
        setAuthError(body.error || 'Could not verify Subject Teacher PIN.');
        setGate('need');
        return;
      }
      setPassword('');
      setSubjectDesk(body);
      setGate('subject');
    } catch {
      setAuthError('Could not verify Subject Teacher PIN. Try again.');
      setGate('need');
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (newPassword.length < 6) {
      setAuthError('Enter at least 6 characters for your new Portal PIN.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setAuthError('The new PINs / passwords do not match.');
      return;
    }
    setGate('checking');
    try {
      const response = await fetch('/api/staff-session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword, confirmPassword }),
      });
      const body = await response.json();
      if (!response.ok) {
        setAuthError(body.error || 'Could not change Portal PIN.');
        setGate('change');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setGate('ok');
    } catch {
      setAuthError('Could not change Portal PIN. Try again.');
      setGate('change');
    }
  };

  const rotatePinInSettings = async (e) => {
    e.preventDefault();
    setPinNotice({ type: '', text: '' });
    if (!curPin) {
      setPinNotice({ type: 'err', text: 'Enter your current Portal PIN / password.' });
      return;
    }
    if (nextPin.length < 6) {
      setPinNotice({ type: 'err', text: 'New Portal PIN / password must be at least 6 characters.' });
      return;
    }
    if (nextPin !== confirmPin) {
      setPinNotice({ type: 'err', text: 'New PIN and confirmation do not match.' });
      return;
    }
    setPinBusy(true);
    try {
      const response = await fetch('/api/staff-session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: curPin,
          password: nextPin,
          confirmPassword: confirmPin,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setPinNotice({ type: 'err', text: body.error || 'Could not update Portal PIN.' });
        return;
      }
      setCurPin('');
      setNextPin('');
      setConfirmPin('');
      setPinNotice({ type: 'ok', text: 'Portal PIN updated in Neon DB.' });
    } catch {
      setPinNotice({ type: 'err', text: 'Could not update Portal PIN. Try again.' });
    } finally {
      setPinBusy(false);
    }
  };

  const stats = useMemo(() => {
    const c = results.filter((r) => r.result !== 'INCOMPLETE');
    const ps = c.filter((r) => r.result === 'PASS');
    return { n: list.length, done: c.length, pass: ps.length, fail: c.length - ps.length,
      rate: c.length ? Math.round((ps.length / c.length) * 100) : 0, top: [...ps].sort((a, b) => b.total - a.total)[0] };
  }, [results, list]);

  const lockPortal = async () => {
    setGate('checking');
    try {
      const response = await fetch('/api/staff-session', { method: 'DELETE' });
      if (!response.ok) throw new Error('Could not end the staff session.');
      setGate('need');
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCurPin('');
      setNextPin('');
      setConfirmPin('');
      setPinNotice({ type: '', text: '' });
      setAuthError('');
    } catch {
      setGate('ok');
      setSyncMsg('Could not lock the staff session. Try again.');
    }
  };

  const exportRosterCsv = () => {
    const cols = [
      { key: 'class_name', label: 'Class' },
      { key: 'seat', label: 'Seat No' },
      { key: 'name', label: 'Name of student' },
      { key: 'father', label: "Father's name" },
    ];
    const rows = [];
    CLASSES.forEach((c) => (db.students[c] || []).forEach((s) => rows.push({ class_name: c, seat: s.seat, name: s.name, father: s.father })));
    downloadCsv('gbhs-exam-roster.csv', toCsv(rows, cols));
  };

  const importRosterCsv = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text()
      .then((t) => {
        const parsed = parseCsv(t);
        if (!parsed.length) throw new Error('empty');
        if (!confirm(`Replace the exam roster with ${parsed.length} CSV rows? Marks for matching classes stay unless students are new.`)) return;
        const next = initDb();
        parsed.forEach((row, i) => {
          const c = row.class_name || row.student_class || cls;
          if (!next.students[c]) next.students[c] = [];
          next.students[c].push({
            id: `${c}-imp-${i}-${Date.now()}`,
            seat: row.seat || '',
            name: row.student_name || row.name || '',
            father: row.father_name || row.father || '',
          });
        });
        Object.keys(db.marks).forEach((c) => { next.marks[c] = db.marks[c]; });
        setDb(next);
        pushFullStateToDb(next, cfg);
      })
      .catch(() => alert('Could not read roster CSV. Need columns: Class, Seat No, Name of student, Father\'s name.'))
      .finally(() => { e.target.value = ''; });
  };

  const singleSubClasses = useMemo(
    () => (markSub === 'all' ? [] : classesForSubject(markSub)),
    [markSub]
  );

  const singleSubStudents = useMemo(() => {
    if (markSub === 'all') return [];
    const out = [];
    for (const c of singleSubClasses) {
      for (const s of db.students[c] || []) {
        out.push({ ...s, cls: c });
      }
    }
    return out;
  }, [db.students, markSub, singleSubClasses]);

  const getSingleSubMark = useCallback(
    (stu) => (db.marks[stu.cls]?.[stu.id]?.[markSub]) ?? '',
    [db.marks, markSub]
  );

  const saveSingleSubMark = useCallback(
    (stu, val) => {
      if (markSub === 'all') return;
      setDb((d) => ({
        ...d,
        marks: {
          ...d.marks,
          [stu.cls]: {
            ...(d.marks[stu.cls] || {}),
            [stu.id]: {
              ...((d.marks[stu.cls] || {})[stu.id] || {}),
              [markSub]: val,
            },
          },
        },
      }));
      queueRef.current.upsertMarks.set(`${stu.id}::${markSub}`, {
        studentId: stu.id,
        subject: markSub,
        mark: val,
      });
      scheduleFlush(350);
    },
    [markSub, scheduleFlush]
  );

  if (gate === 'subject' && subjectDesk) {
    return (
      <SubjectTeacherDesk
        initialData={subjectDesk}
        onSignOut={() => {
          setSubjectDesk(null);
          setPassword('');
          setAuthError('');
          setGate('need');
        }}
      />
    );
  }

  if (gate !== 'ok') {
    return (
      <StaffGate
        password={password}
        setPassword={setPassword}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        confirmPassword={confirmPassword}
        setConfirmPassword={setConfirmPassword}
        loginMode={loginMode}
        setLoginMode={(m) => {
          setLoginMode(m);
          setAuthError('');
        }}
        loginSubject={loginSubject}
        setLoginSubject={setLoginSubject}
        error={authError}
        checking={gate === 'checking'}
        mustChange={gate === 'change'}
        onUnlock={unlock}
        onUnlockSubject={unlockSubject}
        onChangePassword={changePassword}
      />
    );
  }

  return (
    <div className="portal-root">
      <div className="no-print app">
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <aside className={'side ' + (open ? 'open' : '')}>
          <div className="brand">
            <div className="logo">GB</div>
            <div>
              <b>GBHS Office</b>
              <small>SEMIS {SCHOOL.semis}</small>
            </div>
          </div>
          <div className="side-sec">Menu</div>
          <nav className="menu">
            {NAV.map(([k, ic, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setOpen(false); }}>
                <span className="ic">{ic}</span>{l}
              </button>
            ))}
          </nav>
          {EXAM_TABS.has(tab) && !(tab === 'marks' && markSub !== 'all') && (
            <>
              <div className="side-sec">Exam classes</div>
              <div className="cls">
                {CLASSES.map((c) => (
                  <button key={c} className={c === cls ? 'on' : ''} onClick={() => { setCls(c); setOpen(false); }}>
                    {c}<i>{(db.students[c] || []).length}</i>
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="side-foot">
            {SCHOOL.department}
            <div>{cfg.exam}</div>
            <div><Link className="site-link" href="/" style={{ color: '#fff' }}>School website</Link></div>
            <button className="lock-btn" onClick={lockPortal}>Lock portal</button>
          </div>
        </aside>
        <main className="main">
        <div className="bar">
          <button className="burger" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <div>
            <h1>
              {tab === 'marks' && markSub !== 'all'
                ? `Marks entry · ${markSub} (All ${markSub} classes)`
                : `${EXAM_TABS.has(tab) ? `Class ${cls} · ` : ''}${NAV.find((n) => n[0] === tab)[2]}`}
            </h1>
            <small>{cfg.school} · SEMIS {SCHOOL.semis} · {SCHOOL.district}</small>
          </div>
          <div className="sync-wrap">
            {sync === 'error' ? (
              <button
                className="sync err"
                onClick={async () => {
                  const q = queueRef.current;
                  const hasPending =
                    q.cfg ||
                    q.deleteStudents.size > 0 ||
                    q.upsertStudents.size > 0 ||
                    q.clearClassMarks.size > 0 ||
                    q.upsertMarks.size > 0;
                  const oq = officeRef.current;
                  const hasOfficePending =
                    oq.deleteRegister.size > 0 ||
                    oq.upsertRegister.size > 0 ||
                    oq.deleteTeachers.size > 0 ||
                    oq.upsertTeachers.size > 0;
                  if (hasPending || hasOfficePending) {
                    if (hasPending) flushNow(false);
                    if (hasOfficePending) flushOffice(false);
                  } else {
                    setSync('loading');
                    try {
                      const [r, or] = await Promise.all([
                        fetch('/api/state', { cache: 'no-store' }),
                        fetch('/api/office', { cache: 'no-store' }),
                      ]);
                      if (!r.ok) {
                        const eb = await r.json().catch(() => ({}));
                        setSyncMsg(eb?.code === 'NO_DB_URL' ? 'Set DATABASE_URL in Vercel' : 'DB sync failed');
                        throw new Error(`HTTP ${r.status}`);
                      }
                      if (!or.ok) {
                        setSyncMsg('Office sync failed');
                        throw new Error(`HTTP ${or.status}`);
                      }
                      const [remote, officeData] = await Promise.all([r.json(), or.json()]);
                      setDb(remote.db);
                      setCfg({ ...DEF_CFG, ...remote.cfg });
                      if (Array.isArray(officeData.register)) setRegister(officeData.register);
                      if (Array.isArray(officeData.teachers)) setTeachers(officeData.teachers);
                      setSyncMsg('');
                      setSync('synced');
                    } catch {
                      setSync('error');
                    }
                  }
                }}
                title="Click to retry connecting to Neon database"
              >
                ⚠ {syncMsg || 'DB sync failed'} · Retry
              </button>
            ) : (
              <span className={'sync ' + sync}>
                {sync === 'loading' ? '⟳ Loading Neon DB…' : sync === 'saving' ? '↻ Saving to Neon DB…' : '● Saved in Neon DB'}
              </span>
            )}
          </div>
        </div>
        <div className="wrap">
          {tab === 'register' && (
            <GeneralRegister
              rows={register}
              setRows={setRegister}
              queue={officeRef}
              scheduleFlush={scheduleOffice}
              onPrint={doPrint}
            />
          )}
          {tab === 'teachers' && (
            <TeacherRecords
              rows={teachers}
              setRows={setTeachers}
              queue={officeRef}
              scheduleFlush={scheduleOffice}
              onPrint={doPrint}
            />
          )}
          {tab === 'cards' && (
            <IdentityCards register={register} teachers={teachers} onPrint={doPrint} />
          )}
          {tab === 'subject-pins' && (
            <SubjectPinsManager
              teachers={teachers}
              onOpenSingleSubject={(s) => {
                setMarkSub(s);
                setTab('marks');
              }}
            />
          )}
          {EXAM_TABS.has(tab) && !(tab === 'marks' && markSub !== 'all') && (
          <div className="tiles">
            <div className="tile"><span>Students</span><b>{stats.n}</b></div>
            <div className="tile"><span>Marks completed</span><b>{stats.done}<i>/{stats.n}</i></b></div>
            <div className="tile g"><span>Passed</span><b>{stats.pass}</b></div>
            <div className="tile r"><span>Failed</span><b>{stats.fail}</b></div>
            <div className="tile"><span>Pass rate</span><b>{stats.rate}%</b></div>
            <div className="tile w"><span>Class topper</span><b className="sm">{stats.top ? `${stats.top.name} (${stats.top.total})` : '—'}</b></div>
          </div>
          )}
          {tab === 'students' && (
            <>
              <div className="row"><button className="pri" onClick={addStu}>+ Add student</button></div>
              <div className="scroll"><table>
                <thead><tr><th>#</th><th>Seat No.</th><th>Name of student</th><th>Father's name</th><th></th></tr></thead>
                <tbody>{list.map((s, i) => (
                  <tr key={s.id}>
                    <td className="c">{i + 1}</td>
                    <td style={{ width: 100 }}><input value={s.seat} onChange={(e) => upd(s.id, 'seat', e.target.value)} /></td>
                    <td><input value={s.name} onChange={(e) => upd(s.id, 'name', e.target.value)} /></td>
                    <td><input value={s.father} onChange={(e) => upd(s.id, 'father', e.target.value)} /></td>
                    <td className="c"><button className="del" onClick={() => delStu(s.id)}>Delete</button></td>
                  </tr>))}</tbody>
              </table></div>
            </>
          )}

          {tab === 'marks' && (
            <>
              <div className="row" style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className={'pill ' + (markSub === 'all' ? 'on' : '')}
                  onClick={() => setMarkSub('all')}
                >
                  All subjects (Class {cls})
                </button>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <span>Single subject (all classes):</span>
                  <select
                    value={markSub}
                    onChange={(e) => setMarkSub(e.target.value)}
                  >
                    <option value="all">— Select single subject —</option>
                    {ALL_SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s} ({classesForSubject(s).length} classes)
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => setTab('subject-pins')}>
                  🔑 Subject Teacher PINs
                </button>
              </div>

              {markSub !== 'all' ? (
                <SingleSubjectEntry
                  subject={markSub}
                  allowedClasses={singleSubClasses}
                  students={singleSubStudents}
                  getMark={getSingleSubMark}
                  onSaveMark={saveSingleSubMark}
                  max={max}
                  passMark={passMark}
                  onPrintAwardList={(rows, meta) => {
                    setSubPrintMeta(meta);
                    doPrint('subject-sheet', rows);
                  }}
                />
              ) : (
                <>
                  <div className="note">Marks <b>0 – {max}</b> · Pass mark: <b>{passMark}</b> · <b>2 digits auto-jump</b> to next student · <kbd>00</kbd> = {max} (full marks) · <kbd>A</kbd> = absent · single digit (0-9): press <kbd>Enter</kbd> · ↑ ↓ move
                    {warn && <span className="warn">⚠ {warn}</span>}</div>
                  <div className="scroll" style={{ maxHeight: '66vh' }}><table className="grid">
                    <thead><tr><th>#</th><th>Seat</th><th>Student</th>{subs.map((s) => <th key={s} className="c">{s}</th>)}<th className="c">Total</th><th className="c">%</th><th className="c">Grade</th><th className="c">Result</th></tr></thead>
                    <tbody>{results.map((r, ri) => (
                      <tr key={r.id} className={r.result === 'FAIL' ? 'rf' : ''}>
                        <td className="c">{ri + 1}</td><td>{r.seat}</td><td className="nm">{r.name}</td>
                        {subs.map((sub, ci) => {
                          const v = r.m[sub] ?? '';
                          const bad = v === 'A' || (v !== '' && Number(v) < passMark);
                          return (<td key={sub} className="c"><input className={'m ' + (v === '' ? '' : bad ? 'bad' : 'ok')} data-r={ri} data-c={ci} value={v} inputMode="numeric" maxLength={3}
                            onChange={(e) => setMark(r.id, sub, e.target.value, ri, ci)} onKeyDown={(e) => nav(e, ri, ci)} onFocus={(e) => e.target.select()} /></td>);
                        })}
                        <td className="c"><b>{r.total}</b></td>
                        <td className="c">{r.result === 'INCOMPLETE' ? '–' : r.pct.toFixed(1)}</td>
                        <td className="c"><b>{r.grade}</b></td>
                        <td className="c"><Chip r={r} /></td>
                      </tr>))}</tbody>
                  </table></div>
                </>
              )}
            </>
          )}

          {tab === 'results' && (
            <div className="scroll"><table className="grid">
              <thead><tr><th>#</th><th>Seat</th><th>Student</th><th className="c">Total / {subs.length * max}</th><th className="c">%</th><th className="c">Grade</th><th className="c">Position</th><th className="c">Result</th><th>Failed in</th></tr></thead>
              <tbody>{results.map((r, i) => (
                <tr key={r.id} className={r.result === 'FAIL' ? 'rf' : ''}>
                  <td className="c">{i + 1}</td><td>{r.seat}</td><td className="nm">{r.name}</td><td className="c"><b>{r.total}</b></td>
                  <td className="c">{r.result === 'INCOMPLETE' ? '–' : r.pct.toFixed(1)}</td><td className="c"><b>{r.grade}</b></td>
                  <td className="c">{r.rank ? <>{medal(r.rank)} {r.rank}</> : '–'}</td><td className="c"><Chip r={r} /></td>
                  <td>{r.fails.map((f) => <span key={f} className="tag">{f}</span>)}</td>
                </tr>))}</tbody>
            </table></div>
          )}

          {tab === 'print' && (
            <div className="row">
              <button className="pri" onClick={() => doPrint('sheet')}>Print class result sheet (landscape)</button>
              <button className="pri" onClick={() => doPrint('cards')}>Print individual result cards (2 per page)</button>
              <span>Tip: in the print dialog choose “Save as PDF” to get a file.</span>
            </div>
          )}

          {tab === 'inquiries' && (
            <div className="scroll"><table>
              <thead><tr><th>When</th><th>Name</th><th>Phone</th><th>Email</th><th>Class</th><th>Message</th></tr></thead>
              <tbody>
                {inquiries.length === 0 ? (
                  <tr><td colSpan={6}>No admission messages yet. They appear here when a parent uses Contact on the website.</td></tr>
                ) : inquiries.map((q) => (
                  <tr key={q.id}>
                    <td>{q.created_at ? new Date(q.created_at).toLocaleString('en-GB') : ''}</td>
                    <td className="nm">{q.name}</td>
                    <td>{q.phone}</td>
                    <td>{q.email}</td>
                    <td>{q.class_interest}</td>
                    <td>{q.message}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}

          {tab === 'settings' && (
            <div style={{ display: 'grid', gap: 18, maxWidth: 560 }}>
              <div style={{ display: 'grid', gap: 10, background: '#fff', padding: 18, borderRadius: 14, boxShadow: '0 2px 10px rgba(20,40,90,.08)', borderTop: '4px solid #576cbc' }}>
                <b style={{ fontSize: 15, color: '#0b2447' }}>Examination &amp; backup settings</b>
                <label>School name <input style={{ width: '100%' }} value={cfg.school} onChange={(e) => updateCfg({ school: e.target.value })} /></label>
                <label>Examination title <input style={{ width: '100%' }} value={cfg.exam} onChange={(e) => updateCfg({ exam: e.target.value })} /></label>
                <label>Maximum marks per subject (up to 100) <input type="number" min="1" max="100" value={cfg.max} onChange={(e) => updateCfg({ max: e.target.value })} /></label>
                <label>Pass percentage per subject <input type="number" min="1" max="100" value={cfg.pass} onChange={(e) => updateCfg({ pass: e.target.value })} /></label>
                <div className="row" style={{ marginBottom: 0 }}>
                  <button onClick={exportJson}>Download exam backup (JSON)</button>
                  <label className="file-btn">Restore JSON<input type="file" accept="application/json" onChange={importJson} /></label>
                  <button onClick={exportRosterCsv}>Export exam roster CSV</button>
                  <label className="file-btn">Import exam roster CSV<input type="file" accept=".csv,text/csv" onChange={importRosterCsv} /></label>
                </div>
                <div className="row" style={{ marginBottom: 0 }}>
                  <button onClick={() => pushFullStateToDb(db, cfg)}>Force full sync to Neon DB</button>
                  <button className="del" onClick={resetClassMarks}>Clear all marks of {cls}</button>
                </div>
                <small>All students, marks, and settings are stored in your Neon Postgres database (with a local browser cache for instant loading).</small>
              </div>

              <form
                onSubmit={rotatePinInSettings}
                style={{ display: 'grid', gap: 10, background: '#fff', padding: 18, borderRadius: 14, boxShadow: '0 2px 10px rgba(20,40,90,.08)', borderTop: '4px solid #01411c' }}
              >
                <b style={{ fontSize: 15, color: '#0b2447' }}>Change Portal PIN / Password</b>
                <small style={{ color: '#5a6580' }}>
                  Update the staff Portal PIN (6+ characters). Stored as a salted hash in Neon Postgres across all devices.
                </small>
                <label>
                  Current Portal PIN / password
                  <input
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    style={{ width: '100%', marginTop: 4 }}
                    value={curPin}
                    onChange={(e) => setCurPin(e.target.value)}
                    required
                  />
                </label>
                <label>
                  New Portal PIN / password (at least 6 characters)
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    style={{ width: '100%', marginTop: 4 }}
                    value={nextPin}
                    onChange={(e) => setNextPin(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Confirm new Portal PIN / password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    style={{ width: '100%', marginTop: 4 }}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    required
                  />
                </label>
                {pinNotice.text && (
                  <div className={pinNotice.type === 'ok' ? 'sync synced' : 'warn'} style={{ justifySelf: 'start' }}>
                    {pinNotice.type === 'ok' ? `✓ ${pinNotice.text}` : `⚠ ${pinNotice.text}`}
                  </div>
                )}
                <div className="row" style={{ marginBottom: 0 }}>
                  <button className="pri" type="submit" disabled={pinBusy}>
                    {pinBusy ? 'Updating PIN…' : 'Change Portal PIN'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
        </main>
      </div>

      {/* ---------- print layouts ---------- */}
      <div className="print-only">
        {mode === 'sheet' && (
          <div className="sheet">
            <h2>{cfg.school}</h2>
            <h3>{cfg.exam} — Result Sheet</h3>
            <div className="meta">
              <span><b>Class:</b> {cls}</span>
              <span><b>Max marks / subject:</b> {max}</span>
              <span><b>Pass marks:</b> {passMark} ({cfg.pass}%)</span>
              <span><b>Date:</b> {printDate}</span>
            </div>
            <table>
              <thead><tr><th>S.No</th><th>Seat</th><th>Name</th>{subs.map((s) => <th key={s} className="c">{s}</th>)}<th className="c">Total / {subs.length * max}</th><th className="c">%</th><th className="c">Gr.</th><th className="c">Pos.</th><th className="c">Result</th></tr></thead>
              <tbody>{results.map((r, i) => (
                <tr key={r.id}><td className="c">{i + 1}</td><td>{r.seat}</td><td style={{ whiteSpace: 'nowrap' }}>{r.name}</td>
                  {subs.map((s) => { const v = r.m[s] ?? ''; const f = v === 'A' || (v !== '' && Number(v) < passMark); return <td key={s} className={'c ' + (f ? 'pf' : '')}>{v}</td>; })}
                  <td className="c"><b>{r.total}</b></td><td className="c">{r.result === 'INCOMPLETE' ? '' : r.pct.toFixed(1)}</td><td className="c">{r.grade === '-' ? '' : r.grade}</td><td className="c">{r.rank || ''}</td><td className="c">{r.result === 'INCOMPLETE' ? '' : r.result}</td></tr>))}</tbody>
            </table>
            <div className="sumline">
              <span>Total students: <b>{stats.n}</b></span>
              <span>Result declared: <b>{stats.done}</b></span>
              <span>Passed: <b>{stats.pass}</b></span>
              <span>Failed: <b>{stats.fail}</b></span>
              <span>Pass %: <b>{stats.rate}%</b></span>
              {stats.top && <span>Topper: <b>{stats.top.name} ({stats.top.total})</b></span>}
            </div>
            <div className="legend">Grades: A-1 80%+ · A 70%+ · B 60%+ · C 50%+ · D 40%+ · E 33%+ · F below 33% · A = Absent · Underlined marks = below pass marks</div>
            <div className="sig"><span>Class Teacher</span><span>Examination In-charge</span><span>Head Master</span></div>
          </div>
        )}
        {mode === 'cards' && results.map((r) => (
            <div className="card" key={r.id}>
              <h2>{cfg.school}</h2><h3>{cfg.exam} — Result Card</h3>
              <div className="cinfo">
                <span><b>Name:</b> {r.name}</span>
                <span><b>Father:</b> {r.father || '________________'}</span>
                <span><b>Class:</b> {cls}</span>
                <span><b>Seat No.:</b> {r.seat || '______'}</span>
              </div>
              <table><thead><tr><th>Subject</th><th className="c">Max</th><th className="c">Pass</th><th className="c">Obtained</th><th className="c">Status</th></tr></thead>
                <tbody>{subs.map((s) => { const v = r.m[s] ?? ''; const f = v === 'A' || (v !== '' && Number(v) < passMark);
                  return <tr key={s}><td>{s}</td><td className="c">{max}</td><td className="c">{passMark}</td><td className="c">{v === 'A' ? 'Absent' : v}</td><td className={'c ' + (f ? 'fail' : '')}>{v === '' ? '' : f ? 'Fail' : 'Pass'}</td></tr>; })}
                  <tr><td><b>Total</b></td><td className="c"><b>{subs.length * max}</b></td><td></td><td className="c"><b>{r.total}</b></td><td></td></tr></tbody></table>
              <table className="csum"><tbody><tr>
                <td><b>Percentage:</b> {r.result === 'INCOMPLETE' ? '-' : r.pct.toFixed(1) + '%'}</td>
                <td><b>Grade:</b> {r.grade}</td>
                <td><b>Position:</b> {r.rank || '-'}</td>
                <td><b>Result:</b> {r.result === 'INCOMPLETE' ? 'PENDING' : r.result}</td>
              </tr></tbody></table>
              <p className="remark"><b>Remarks:</b> {remarkOf(r)}{r.fails.length ? ' — failed in ' + r.fails.join(', ') : ''}</p>
              <div className="sig"><span>Class Teacher</span><span>Head Master</span></div>
            </div>
          ))
        }
        {mode === 'gr-sheet' && (
          <div className="sheet">
            <h2>{SCHOOL.province} — {SCHOOL.department}</h2>
            <h3>{cfg.school} — General Register</h3>
            <div className="meta">
              <span><b>SEMIS:</b> {SCHOOL.semis}</span>
              <span><b>District:</b> {SCHOOL.district}</span>
              <span><b>Date:</b> {printDate}</span>
              <span><b>Records:</b> {printRows.length}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>S.No</th><th>GR No</th><th>Name of student</th><th>Father&apos;s name</th><th>B-Form</th><th>Gender</th>
                  <th>Class</th><th>Sec</th><th>DOB</th><th>Admission</th><th>Leaving</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {printRows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="c">{r.sr_no || i + 1}</td>
                    <td>{r.gr_no}</td>
                    <td>{r.student_name}</td>
                    <td>{r.father_name}</td>
                    <td>{r.cnic_bform}</td>
                    <td>{r.gender}</td>
                    <td>{r.student_class}</td>
                    <td className="c">{r.class_section}</td>
                    <td>{r.dob}</td>
                    <td>{r.admission_date}</td>
                    <td>{r.leaving_date}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sig"><span>Class Teacher</span><span>In-charge / Clerk</span><span>Head Master</span></div>
          </div>
        )}
        {mode === 'teacher-sheet' && (
          <div className="sheet">
            <h2>{SCHOOL.province} — {SCHOOL.department}</h2>
            <h3>{cfg.school} — Teachers&apos; service register</h3>
            <div className="meta">
              <span><b>SEMIS:</b> {SCHOOL.semis}</span>
              <span><b>Date:</b> {printDate}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>S.No</th><th>Emp. No</th><th>Name</th><th>Father</th><th>CNIC</th><th>Designation</th>
                  <th>BPS</th><th>Subject</th><th>Qualification</th><th>Joining</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {printRows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="c">{i + 1}</td>
                    <td>{r.emp_no}</td>
                    <td>{r.name}</td>
                    <td>{r.father_name}</td>
                    <td>{r.cnic}</td>
                    <td>{r.designation}</td>
                    <td className="c">{r.bps}</td>
                    <td>{r.subject}</td>
                    <td>{r.qualification}</td>
                    <td>{r.joining_date}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sig"><span>Head Clerk</span><span>Head Master</span></div>
          </div>
        )}
        {mode === 'subject-sheet' && (
          <div className="sheet">
            <h2>{cfg.school}</h2>
            <h3>{cfg.exam} — Subject Award List ({subPrintMeta.subject || markSub})</h3>
            <div className="meta">
              <span><b>Subject:</b> {subPrintMeta.subject || markSub}</span>
              <span><b>Classes:</b> {subPrintMeta.classLabel}</span>
              <span><b>Max marks:</b> {max}</span>
              <span><b>Pass marks:</b> {passMark} ({cfg.pass}%)</span>
              <span><b>Date:</b> {printDate}</span>
              <span><b>Students:</b> {printRows.length}</span>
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
                  const sub = subPrintMeta.subject || markSub;
                  const v = (db.marks[stu.cls]?.[stu.id]?.[sub]) ?? '';
                  const pending = v === '';
                  const bad = !pending && (v === 'A' || Number(v) < passMark);
                  return (
                    <tr key={stu.id}>
                      <td className="c">{i + 1}</td>
                      <td>{stu.cls}</td>
                      <td>{stu.seat}</td>
                      <td>{stu.name}</td>
                      <td>{stu.father}</td>
                      <td className={'c ' + (bad ? 'pf' : '')}><b>{v === 'A' ? 'Absent' : v}</b></td>
                      <td className="c">{pending ? '' : bad ? 'Fail' : 'Pass'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="sig"><span>Subject Teacher</span><span>Examination In-charge</span><span>Head Master</span></div>
          </div>
        )}
        {(mode === 'id-students' || mode === 'id-teachers') && (
          <div className="id-sheet">
            {printRows.map((r) => (
              <div className="id-card" key={r.id}>
                <div className="id-top">
                  <span>{SCHOOL.province}</span>
                  <b>{SCHOOL.short}</b>
                  <span>SEMIS {SCHOOL.semis}</span>
                </div>
                <div className="id-mid">
                  <div className="id-photo">Photo</div>
                  <div className="id-meta">
                    <b>{r.student_name || r.name || '—'}</b>
                    <span>{r.father_name ? `S/O ${r.father_name}` : r.designation || '—'}</span>
                    {mode === 'id-students' ? (
                      <>
                        <span>GR {r.gr_no || '——'} · {r.student_class || ''} {r.class_section || ''}</span>
                        <span>DOB {r.dob || '——'}</span>
                      </>
                    ) : (
                      <>
                        <span>{r.emp_no || ''} · BPS {r.bps || '—'}</span>
                        <span>{r.subject || r.qualification || ''}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="id-bot">
                  <span>{SCHOOL.place}, {SCHOOL.district}</span>
                  <span>Head Master</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
