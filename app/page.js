'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import seed from '../lib/seed';
import { CLASSES, subjectsFor, gradeOf } from '../lib/subjects';

const KEY = 'gbhs-result-v1';
const MIGRATED_KEY = 'gbhs-neon-migrated-v1';
const DEF_CFG = { school: 'Government Boys High School, Thari Mirwah', exam: 'Annual Examination 2026', max: 100, pass: 33 };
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

const Chip = ({ r }) => (
  <span className={'chip ' + (r.result === 'PASS' ? 'pass' : r.result === 'FAIL' ? 'failc' : 'inc')}>
    {r.result === 'PASS' ? 'PASS' : r.result === 'FAIL' ? `FAIL (${r.fails.length})` : 'PENDING'}
  </span>
);
const NAV = [
  ['students', '👥', 'Students'],
  ['marks', '✏️', 'Marks entry'],
  ['results', '📊', 'Results'],
  ['print', '🖨️', 'Print'],
  ['settings', '⚙️', 'Settings / Backup'],
];
const medal = (n) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : '');

export default function Page() {
  const [db, setDb] = useState(initDb);
  const [cfg, setCfg] = useState(DEF_CFG);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState('loading'); // 'loading' | 'saving' | 'synced' | 'error'
  const [cls, setCls] = useState('X-A');
  const [tab, setTab] = useState('marks');
  const [mode, setMode] = useState('cards');
  const [warn, setWarn] = useState('');
  const [open, setOpen] = useState(false);

  const queueRef = useRef(emptyQueue());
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

  useEffect(() => {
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
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const remote = await res.json();
        if (cancelled) return;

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
      if (document.visibilityState === 'hidden') flushNow(true);
    };
    window.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', () => flushNow(true));
    return () => {
      cancelled = true;
      window.removeEventListener('visibilitychange', onHide);
    };
  }, [flushNow]);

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

  const setMark = (id, sub, raw) => {
    let v = raw.trim().toUpperCase();
    if (v !== 'A') {
      v = v.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
      if (v !== '' && Number(v) > max) { v = String(max); setWarn(`Marks cannot be more than ${max}`); setTimeout(() => setWarn(''), 2200); }
    }
    setDb((d) => ({ ...d, marks: { ...d.marks, [cls]: { ...(d.marks[cls] || {}), [id]: { ...((d.marks[cls] || {})[id] || {}), [sub]: v } } } }));
    queueRef.current.upsertMarks.set(`${id}::${sub}`, { studentId: id, subject: sub, mark: v });
    scheduleFlush(350);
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
    if (e.key === 'Enter' || e.key === 'ArrowDown') document.querySelector(`[data-r="${r + 1}"][data-c="${c}"]`)?.focus();
    if (e.key === 'ArrowUp') document.querySelector(`[data-r="${r - 1}"][data-c="${c}"]`)?.focus();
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

  const doPrint = (m) => { setMode(m); setTimeout(() => window.print(), 150); };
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

  const stats = useMemo(() => {
    const c = results.filter((r) => r.result !== 'INCOMPLETE');
    const ps = c.filter((r) => r.result === 'PASS');
    return { n: list.length, done: c.length, pass: ps.length, fail: c.length - ps.length,
      rate: c.length ? Math.round((ps.length / c.length) * 100) : 0, top: [...ps].sort((a, b) => b.total - a.total)[0] };
  }, [results, list]);

  return (
    <>
      <div className="no-print app">
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <aside className={'side ' + (open ? 'open' : '')}>
          <div className="brand">
            <div className="logo">GB</div>
            <div><b>GBHS Results</b><small>Thari Mirwah</small></div>
          </div>
          <div className="side-sec">Menu</div>
          <nav className="menu">
            {NAV.map(([k, ic, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setOpen(false); }}>
                <span className="ic">{ic}</span>{l}
              </button>
            ))}
          </nav>
          <div className="side-sec">Classes</div>
          <div className="cls">
            {CLASSES.map((c) => (
              <button key={c} className={c === cls ? 'on' : ''} onClick={() => { setCls(c); setOpen(false); }}>
                {c}<i>{(db.students[c] || []).length}</i>
              </button>
            ))}
          </div>
          <div className="side-foot">{cfg.exam}</div>
        </aside>
        <main className="main">
        <div className="bar">
          <button className="burger" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <div><h1>Class {cls} · {NAV.find((n) => n[0] === tab)[2]}</h1><small>{cfg.school} · {cfg.exam}</small></div>
          <div className="sync-wrap">
            {sync === 'error' ? (
              <button className="sync err" onClick={() => flushNow(false)} title="Click to retry saving to Neon database">
                ⚠ DB sync failed · Retry
              </button>
            ) : (
              <span className={'sync ' + sync}>
                {sync === 'loading' ? '⟳ Loading Neon DB…' : sync === 'saving' ? '↻ Saving to Neon DB…' : '● Saved in Neon DB'}
              </span>
            )}
          </div>
        </div>
        <div className="wrap">
          <div className="tiles">
            <div className="tile"><span>Students</span><b>{stats.n}</b></div>
            <div className="tile"><span>Marks completed</span><b>{stats.done}<i>/{stats.n}</i></b></div>
            <div className="tile g"><span>Passed</span><b>{stats.pass}</b></div>
            <div className="tile r"><span>Failed</span><b>{stats.fail}</b></div>
            <div className="tile"><span>Pass rate</span><b>{stats.rate}%</b></div>
            <div className="tile w"><span>Class topper</span><b className="sm">{stats.top ? `${stats.top.name} (${stats.top.total})` : '—'}</b></div>
          </div>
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
              <div className="note">Marks allowed: <b>0 – {max}</b> · Pass mark per subject: <b>{passMark}</b> · type <b>A</b> for absent · <kbd>Enter</kbd> / ↑ ↓ moves down/up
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
                        onChange={(e) => setMark(r.id, sub, e.target.value)} onKeyDown={(e) => nav(e, ri, ci)} onFocus={(e) => e.target.select()} /></td>);
                    })}
                    <td className="c"><b>{r.total}</b></td>
                    <td className="c">{r.result === 'INCOMPLETE' ? '–' : r.pct.toFixed(1)}</td>
                    <td className="c"><b>{r.grade}</b></td>
                    <td className="c"><Chip r={r} /></td>
                  </tr>))}</tbody>
              </table></div>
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

          {tab === 'settings' && (
            <div style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
              <label>School name <input style={{ width: '100%' }} value={cfg.school} onChange={(e) => updateCfg({ school: e.target.value })} /></label>
              <label>Examination title <input style={{ width: '100%' }} value={cfg.exam} onChange={(e) => updateCfg({ exam: e.target.value })} /></label>
              <label>Maximum marks per subject (up to 100) <input type="number" min="1" max="100" value={cfg.max} onChange={(e) => updateCfg({ max: e.target.value })} /></label>
              <label>Pass percentage per subject <input type="number" min="1" max="100" value={cfg.pass} onChange={(e) => updateCfg({ pass: e.target.value })} /></label>
              <div className="row">
                <button onClick={exportJson}>Download backup (JSON)</button>
                <label>Restore backup: <input type="file" accept="application/json" onChange={importJson} /></label>
              </div>
              <div className="row">
                <button onClick={() => pushFullStateToDb(db, cfg)}>Force full sync to Neon DB</button>
                <button className="del" onClick={resetClassMarks}>Clear all marks of {cls}</button>
              </div>
              <small>All students, marks, and settings are stored in your Neon Postgres database (with a local browser cache for instant loading).</small>
            </div>
          )}
        </div>
        </main>
      </div>

      {/* ---------- print layouts ---------- */}
      <div className="print-only">
        {mode === 'sheet' ? (
          <div className="sheet">
            <h2>{cfg.school}</h2>
            <h3>{cfg.exam} — Result Sheet — Class {cls}</h3>
            <table>
              <thead><tr><th>S.No</th><th>Seat</th><th>Name</th>{subs.map((s) => <th key={s} className="c">{s}</th>)}<th className="c">Total</th><th className="c">%</th><th className="c">Gr.</th><th className="c">Pos.</th><th className="c">Result</th></tr></thead>
              <tbody>{results.map((r, i) => (
                <tr key={r.id}><td className="c">{i + 1}</td><td>{r.seat}</td><td style={{ whiteSpace: 'nowrap' }}>{r.name}</td>
                  {subs.map((s) => <td key={s} className="c">{r.m[s] ?? ''}</td>)}
                  <td className="c">{r.total}</td><td className="c">{r.result === 'INCOMPLETE' ? '' : r.pct.toFixed(1)}</td><td className="c">{r.grade}</td><td className="c">{r.rank || ''}</td><td className="c">{r.result === 'INCOMPLETE' ? '' : r.result}</td></tr>))}</tbody>
            </table>
            <div className="sig"><span>Class Teacher</span><span>Examination In-charge</span><span>Head Master</span></div>
          </div>
        ) : (
          results.map((r) => (
            <div className="card" key={r.id}>
              <h2>{cfg.school}</h2><h3>{cfg.exam} — Result Card</h3>
              <p style={{ margin: '0 0 8px' }}><b>Name:</b> {r.name} &nbsp; <b>Father:</b> {r.father || '________________'} &nbsp; <b>Class:</b> {cls} &nbsp; <b>Seat No.:</b> {r.seat || '______'}</p>
              <table><thead><tr><th>Subject</th><th className="c">Max</th><th className="c">Obtained</th><th className="c">Status</th></tr></thead>
                <tbody>{subs.map((s) => { const v = r.m[s] ?? ''; const f = v === 'A' || (v !== '' && Number(v) < passMark);
                  return <tr key={s}><td>{s}</td><td className="c">{max}</td><td className="c">{v === 'A' ? 'Absent' : v}</td><td className={'c ' + (f ? 'fail' : '')}>{v === '' ? '' : f ? 'Fail' : 'Pass'}</td></tr>; })}
                  <tr><td><b>Total</b></td><td className="c"><b>{subs.length * max}</b></td><td className="c"><b>{r.total}</b></td><td></td></tr></tbody></table>
              <p style={{ margin: '8px 0 0' }}><b>Percentage:</b> {r.result === 'INCOMPLETE' ? '-' : r.pct.toFixed(1) + '%'} &nbsp; <b>Grade:</b> {r.grade} &nbsp; <b>Position:</b> {r.rank || '-'} &nbsp; <b>Result:</b> {r.result}</p>
              <div className="sig"><span>Class Teacher</span><span>Head Master</span></div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
