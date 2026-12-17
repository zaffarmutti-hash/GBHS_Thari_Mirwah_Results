'use client';

import { useEffect, useRef, useState } from 'react';
import { CLASSES, subjectsFor } from '../lib/subjects';
import { CASUAL_LIMIT, LEAVE_TYPES, checkLeave, isLeaveMonth, monthlyLeaveConflict } from '../lib/teacher-leave';

const schoolCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
});
const displayDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const dayLabel = (date) => displayDate.format(new Date(date + 'T00:00:00Z'));
const teacherLabel = (teacher) => [teacher.name || 'Unnamed teacher', teacher.emp_no || teacher.designation].filter(Boolean).join(' · ');

async function leaveRequest(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(body.error || 'Could not reach the leave register. Please retry.'), { status: response.status });
  return body;
}

function LeaveEditor({ teachers, teacherId, month, entries, original, onClose, onSave, onConflict }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(() => {
    const today = schoolCalendar.format(new Date());
    return original || { teacherId, date: today.startsWith(month) ? today : month + '-01', type: 'CL', note: '', periods: [] };
  });
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const update = (changes) => {
    setError('');
    setDraft((previous) => ({ ...previous, ...changes }));
  };
  const changePeriod = (index, changes) => update({
    periods: draft.periods.map((period, i) => i === index ? { ...period, ...changes } : period),
  });
  const addPeriod = () => {
    const taken = new Set(draft.periods.map((period) => period.number));
    let number = 1;
    while (taken.has(number)) number++;
    update({ periods: [...draft.periods, { number, cls: '', subject: '', duty: 'lesson', paper: '' }] });
  };
  const used = entries.filter((row) => row.teacherId === draft.teacherId && row.type === 'CL' && row.revision !== original?.revision).length;
  const conflict = monthlyLeaveConflict(draft, entries, original);
  const lastDay = new Date(month + '-01T00:00:00Z');
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const outdated = original && !entries.some((row) => row.revision === original.revision);

  const submit = async (event) => {
    event.preventDefault();
    const problem = checkLeave(draft) || conflict;
    if (problem) { setError(problem); return; }
    await persist(original ? 'PATCH' : 'POST');
  };
  const persist = async (method) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await leaveRequest('/api/teacher-leaves', {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, original: original && { date: original.date, revision: original.revision } }),
      });
      onSave(result.entry, original);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) onConflict();
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    const teacher = teachers.find((row) => row.id === draft.teacherId);
    if (window.confirm(`Remove ${LEAVE_TYPES[original.type].toLowerCase()} for ${teacher?.name || 'this teacher'} on ${original.date}?`)) persist('DELETE');
  };

  return (
    <dialog ref={dialog} className="leave-dialog" aria-labelledby="leave-editor-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={submit}>
        <header className="leave-editor-head">
          <h2 id="leave-editor-title">{original ? 'Edit leave' : 'Record leave'}</h2>
          <button type="button" aria-label="Close leave form" disabled={busy} onClick={onClose}>×</button>
        </header>
        <fieldset className="leave-fields" disabled={busy}>
          <div className="leave-pair">
            <label>Teacher<select required value={draft.teacherId} disabled={!!original} onChange={(e) => update({ teacherId: e.target.value })}>
              <option value="">Choose a teacher</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{teacherLabel(t)}</option>)}
            </select></label>
            <label>Leave date<input type="date" required min={month + '-01'} max={lastDay.toISOString().slice(0, 10)}
              value={draft.date} onChange={(e) => update({ date: e.target.value })} /></label>
          </div>
          <fieldset className="leave-type-field">
            <legend>Leave type</legend>
            <div className="leave-choices">
              {Object.entries(LEAVE_TYPES).map(([type, label]) => (
                <label key={type} className={'leave-choice ' + type}>
                  <input type="radio" name="leave-type" value={type} checked={type === draft.type}
                    onChange={() => update({ type })} />
                  <span aria-hidden="true">{type}</span>{label}
                </label>
              ))}
            </div>
            <small>{draft.teacherId ? `${Math.max(0, CASUAL_LIMIT - used)} of ${CASUAL_LIMIT} casual leave dates available${original?.type === 'CL' ? ' before this entry' : ''} this month.` : 'Each teacher has two casual leave dates per calendar month.'}</small>
          </fieldset>
          <div className="leave-duties">
            <div className="leave-duty-head">
              <div><h3>Affected periods</h3><small>Include each missed lesson or exam duty once.</small></div>
              <button type="button" onClick={addPeriod}>+ Add period</button>
            </div>
            {draft.periods.map((period, index) => (
              <div className="leave-period" key={index}>
                <label>Period<input type="number" min="1" step="1" required value={period.number || ''}
                  onChange={(e) => changePeriod(index, { number: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                <label>Class<select required value={period.cls} onChange={(e) => changePeriod(index, { cls: e.target.value, subject: '' })}>
                  <option value="">Choose class</option>{CLASSES.map((cls) => <option key={cls}>{cls}</option>)}
                </select></label>
                <label>Subject<select required disabled={!period.cls} value={period.subject} onChange={(e) => changePeriod(index, { subject: e.target.value })}>
                  <option value="">Choose subject</option>{period.cls && subjectsFor(period.cls).map((subject) => <option key={subject}>{subject}</option>)}
                </select></label>
                <label>Duty<select value={period.duty} onChange={(e) => changePeriod(index, { duty: e.target.value, paper: '' })}>
                  <option value="lesson">Lesson</option><option value="paper">Exam paper</option>
                </select></label>
                <button type="button" className="leave-remove-period" aria-label={`Remove period ${period.number || index + 1}`}
                  onClick={() => update({ periods: draft.periods.filter((_, i) => i !== index) })}>×</button>
                {period.duty === 'paper' && <label className="leave-paper">Paper title (optional)<input maxLength={100}
                  value={period.paper} onChange={(e) => changePeriod(index, { paper: e.target.value })} /></label>}
              </div>
            ))}
          </div>
          <label>Office note (optional)<input maxLength={500} value={draft.note} onChange={(e) => update({ note: e.target.value })} /></label>
        </fieldset>
        {(error || outdated || conflict) && <p className="leave-alert" role="alert">{error || (outdated ? 'This entry has changed. Close the form and reopen the updated entry.' : conflict)}</p>}
        <footer className="leave-actions">
          {original && <button className="leave-delete" type="button" disabled={busy || outdated} onClick={remove}>Remove entry</button>}
          <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="leave-primary" type="submit" disabled={busy || !!conflict || !!outdated}>{busy ? 'Saving…' : 'Save leave'}</button>
        </footer>
      </form>
    </dialog>
  );
}

export function useTeacherLeaveMonth(month) {
  const [data, setData] = useState({ month: '', entries: [], error: '' });
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    leaveRequest('/api/teacher-leaves?month=' + month, { cache: 'no-store', signal: controller.signal })
      .then(({ entries }) => { if (!controller.signal.aborted) setData({ month, reload, entries, error: '' }); })
      .catch((err) => { if (!controller.signal.aborted) setData({ month, reload, entries: [], error: err.message }); });
    return () => controller.abort();
  }, [month, reload]);
  function applyChange(entry, original) {
    setData((state) => {
      if (state.month !== month) return state;
      const entries = state.entries.filter((row) => row.revision !== original?.revision);
      if (entry) entries.push(entry);
      return { ...state, entries: entries.sort((a, b) => b.date.localeCompare(a.date) || a.teacherId.localeCompare(b.teacherId)) };
    });
  }
  return {
    entries: data.month === month ? data.entries : [],
    loading: data.month !== month || data.reload !== reload,
    loadError: data.month === month && data.reload === reload ? data.error : '',
    retry: () => setReload((n) => n + 1), applyChange,
  };
}

export default function TeacherLeaveRegister({ teachers, teacherId, setTeacherId, month, setMonth, leave }) {
  const { entries, loading, loadError, retry, applyChange } = leave;
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');

  const visible = teacherId ? entries.filter((row) => row.teacherId === teacherId) : entries;
  const countType = (type) => visible.filter((row) => row.type === type).length;
  const dutyCount = visible.reduce((total, row) => total + row.periods.length, 0);
  const paperCount = visible.reduce((total, row) => total + row.periods.filter((p) => p.duty === 'paper').length, 0);
  const ready = !loading && !loadError;
  const teachersById = new Map(teachers.map((t) => [t.id, t]));
  const saved = (entry, original) => {
    applyChange(entry, original);
    setNotice(entry ? `${LEAVE_TYPES[entry.type]} saved for ${teachersById.get(entry.teacherId)?.name || 'teacher'} · ${dayLabel(entry.date)}.` : 'Leave entry removed.');
    setEditor(null);
  };
  const record = () => { setNotice(''); setEditor({ original: null }); };
  return (
    <section className="leave-workspace" aria-label="Teacher leave register">
      <header className="leave-banner">
        <div><h2>Leave register</h2><p>Each teacher has two casual leave dates per month. Earned and medical leave are tracked separately.</p></div>
        <label>Register month<input aria-label="Register month" type="month" value={month}
          onChange={(e) => { if (isLeaveMonth(e.target.value)) setMonth(e.target.value); }} /></label>
      </header>
      <div className="leave-toolbar">
        <label>Teacher<select value={teacherId} onChange={(e) => { setTeacherId(e.target.value); setNotice(''); }}>
          <option value="">All teachers</option>{teachers.map((t) => <option key={t.id} value={t.id}>{teacherLabel(t)}</option>)}
        </select></label>
        <button type="button" className="leave-primary" onClick={record} disabled={!ready || !teachers.length}>+ Record leave</button>
      </div>
      <div className="leave-stats" aria-label="Monthly totals">
        {Object.entries(LEAVE_TYPES).map(([type, label]) => (
          <div className={'leave-stat ' + type} key={type}>
            <span className="leave-stat-label">{label}<i>{type}</i></span>
            <strong>{ready ? countType(type) : '—'}</strong>
            <small>{type === 'CL' && teacherId && ready ? `${CASUAL_LIMIT - countType(type)} of ${CASUAL_LIMIT} dates remaining` : 'leave dates'}</small>
          </div>
        ))}
        <div className="leave-stat duties"><span className="leave-stat-label">Affected periods</span>
          <strong>{ready ? dutyCount : '—'}</strong><small>{ready ? `${paperCount} exam paper ${paperCount === 1 ? 'duty' : 'duties'}` : 'lessons and papers'}</small>
        </div>
      </div>
      {notice && <p className="leave-notice" role="status">{notice}</p>}
      <section className="leave-ledger" aria-labelledby="leave-history">
        <div className="leave-ledger-head"><h3 id="leave-history">Monthly entries</h3>{ready && <small>{visible.length} {visible.length === 1 ? 'entry' : 'entries'}</small>}</div>
        {loading ? <p className="leave-empty" role="status">Loading leave entries…</p> :
          loadError ? <div className="leave-empty" role="alert">{loadError} <button onClick={retry}>Retry</button></div> :
          !visible.length ? <div className="leave-empty"><strong>No leave recorded</strong><p>{teachers.length ? 'Record a leave date to start this monthly register.' : 'Add a teacher in the teacher roster to record leave.'}</p></div> :
          <div className="leave-table-wrap"><table><thead><tr><th>Date</th><th>Teacher</th><th>Leave type</th><th>Periods affected</th><th><span className="leave-sr">Actions</span></th></tr></thead>
            <tbody>{visible.map((row) => (
              <tr key={row.revision}><td className="leave-date">{dayLabel(row.date)}</td>
                <td><b>{teachersById.get(row.teacherId)?.name || row.teacherId}</b>{row.note && <small className="leave-row-note">{row.note}</small>}</td>
                <td><span className={'leave-tag ' + row.type}>{LEAVE_TYPES[row.type]}</span></td>
                <td>{row.periods.length ? <details><summary>{row.periods.length} {row.periods.length === 1 ? 'period' : 'periods'}</summary>
                  <ul>{row.periods.map((p) => <li key={p.number}>P{p.number} · {p.cls} · {p.subject}{p.duty === 'paper' ? ' · Exam paper' : ''}{p.paper && ` · ${p.paper}`}</li>)}</ul>
                </details> : '0 periods'}</td>
                <td><button type="button" onClick={() => { setNotice(''); setEditor({ original: row }); }}>Edit</button></td>
              </tr>
            ))}</tbody>
          </table></div>}
      </section>
      {editor && <LeaveEditor teachers={teachers} teacherId={teacherId} month={month} entries={entries}
        original={editor.original} onClose={() => setEditor(null)} onSave={saved} onConflict={retry} />}
    </section>
  );
}

export function currentLeaveMonth() {
  return schoolCalendar.format(new Date()).slice(0, 7);
}
