'use client';

import { useMemo, useState } from 'react';
import { TEACHER_COLUMNS, blankTeacher, rowFromCsv } from '../lib/office-fields';
import { downloadCsv, parseCsv, toCsv } from '../lib/csv';
import TeacherLeaveRegister, { currentLeaveMonth, useTeacherLeaveMonth } from './TeacherLeaveRegister';
import { CASUAL_LIMIT, isLeaveMonth, leaveCountsByTeacher } from '../lib/teacher-leave';

const GENDER_OPTIONS = ['Male', 'Female'];
const STATUS_OPTIONS = ['Active', 'Transferred', 'Retired', 'On leave'];
const DATE_KEYS = ['date_of_birth', 'joining_date'];

export default function TeacherRecords({ rows, setRows, queue, scheduleFlush, onPrint, officeBusy, onOpenTeacherPins }) {
  const [section, setSection] = useState('staff');
  const [month, setMonth] = useState(currentLeaveMonth);
  const [teacherId, setTeacherId] = useState('');
  const [working, setWorking] = useState(false);
  const [importMode, setImportMode] = useState('append');
  const [officeError, setOfficeError] = useState('');
  const [q, setQ] = useState('');
  const [editDraft, setEditDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const leave = useTeacherLeaveMonth(month);
  const counts = useMemo(() => leaveCountsByTeacher(leave.entries), [leave.entries]);
  const balancesReady = !leave.loading && !leave.loadError;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      [r.emp_no, r.name, r.father_name, r.designation, r.subject, r.cnic].join(' ').toLowerCase().includes(needle)
    );
  }, [rows, q]);
  const active = rows.filter((r) => (r.status || 'Active') === 'Active').length;

  const closeModal = () => {
    setEditDraft(null);
    setEditingId(null);
  };

  const addRow = () => {
    setOfficeError('');
    setEditingId(null);
    setEditDraft(blankTeacher({ id: `t-${Date.now()}`, sort_order: rows.length, designation: 'HST' }));
  };

  const editRow = (row) => {
    setOfficeError('');
    setEditingId(row.id);
    setEditDraft({ ...row });
  };

  const updateDraft = (key, value) => {
    setEditDraft((draft) => (draft ? { ...draft, [key]: value } : draft));
  };

  const saveDraft = (event) => {
    event.preventDefault();
    if (!editDraft) return;
    const saved = { ...editDraft, sort_order: Number(editDraft.sort_order) || 0 };
    setRows((list) => {
      if (editingId) {
        return list.map((row) => (row.id === editingId ? saved : row));
      }
      return [...list, saved];
    });
    queue.current.upsertTeachers.set(saved.id, saved);
    scheduleFlush(50);
    closeModal();
  };

  const delRow = async (id) => {
    if (!confirm('Delete this teacher record?')) return;
    setWorking(true);
    setOfficeError('');
    try {
      const res = await fetch('/api/office', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleteTeachers: [id] }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not remove this teacher.');
      setRows((list) => list.filter((r) => r.id !== id));
      if (teacherId === id) setTeacherId('');
      closeModal();
    } catch (err) {
      setOfficeError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const importCsv = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    setOfficeError('');
    setWorking(true);
    try {
      const parsed = parseCsv(await f.text()).map((obj, i) => rowFromCsv(obj, 'teacher', i));
      if (!parsed.length || parsed.some((r) => !r.name.trim())) throw new Error('Each CSV row needs a teacher name.');
      const ids = new Set(parsed.map((r) => r.id));
      if (ids.size !== parsed.length) throw new Error('The CSV contains duplicate teacher IDs.');
      const replace = importMode === 'replace';
      if (!replace && rows.some((r) => ids.has(r.id))) throw new Error('A teacher ID in this file already exists. Use replacement mode to restore a complete roster.');
      if (replace && !confirm(`Replace the entire staff register with these ${parsed.length} teachers?`)) return;
      const res = await fetch('/api/office', {
        method: replace ? 'PUT' : 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(replace ? { teachers: parsed } : { upsertTeachers: parsed }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save the imported teachers.');
      setRows((list) => replace ? body.teachers : [...list, ...parsed]);
      if (replace && !ids.has(teacherId)) setTeacherId('');
    } catch (err) {
      setOfficeError(err.message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <nav className="teacher-switch" aria-label="Teacher records">
        <button type="button" aria-pressed={section === 'staff'} onClick={() => setSection('staff')}>Teacher roster</button>
        <button type="button" aria-pressed={section === 'leave'} onClick={() => setSection('leave')}>Leave register</button>
      </nav>
      {section === 'leave' ? (
        <TeacherLeaveRegister key={month} teachers={rows} teacherId={teacherId} setTeacherId={setTeacherId} month={month} setMonth={setMonth} leave={leave} />
      ) : <>
      <section className="roster-workspace" aria-label="Teacher roster">
        <header className="leave-banner">
          <div><h2>Teacher roster</h2><p>{rows.length} staff on record · {active} active</p></div>
          <label>Leave month<input type="month" value={month} onChange={(e) => {
            if (isLeaveMonth(e.target.value)) setMonth(e.target.value);
          }} /></label>
        </header>
        <div className="roster-controls">
          <label>Find a teacher<input type="search" placeholder="Search by name, Personal ID or designation" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <div>
            <button className="leave-primary" disabled={working} onClick={addRow}>+ Add teacher</button>
            {onOpenTeacherPins && (
              <button type="button" onClick={onOpenTeacherPins}>🪪 Teacher PINs</button>
            )}
            <button disabled={!filtered.length || !balancesReady} onClick={() => onPrint('teacher-sheet', filtered, { month })}>Print roster</button>
          </div>
        </div>
        {leave.loading && <p className="roster-message" role="status">Loading monthly leave balances…</p>}
        {leave.loadError && <p className="leave-alert" role="alert">{leave.loadError} <button onClick={leave.retry}>Retry</button></p>}
        {officeError && !editDraft && <p className="leave-alert" role="alert">{officeError}</p>}
        <div className="roster-panel">
          <div className="roster-panel-head">
            <h3>Monthly leave balances</h3>
            <small>{filtered.length} {filtered.length === 1 ? 'teacher' : 'teachers'} shown</small>
          </div>
          <p className="roster-key">Casual leave allows two dates per month. Earned and medical columns show dates availed.</p>
          {!filtered.length ? <p className="leave-empty">{rows.length ? 'No teachers match this search.' : 'Add a teacher or import a staff CSV to start the roster.'}</p> :
          <div className="roster-table-wrap">
            <table className="teacher-roster">
              <thead><tr>
                <th scope="col">Personal ID</th><th scope="col">Teacher name</th><th scope="col">Designation</th>
                <th scope="col">CL availed</th><th scope="col">CL remaining</th><th scope="col">Earned</th><th scope="col">Medical</th>
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>{filtered.map((r) => {
                const total = counts.get(r.id);
                const used = total?.CL || 0;
                const remaining = CASUAL_LIMIT - used;
                return <tr key={r.id}>
                  <td data-label="Personal ID" className="roster-id">{r.emp_no || '—'}</td>
                  <td data-label="Teacher name" className="roster-name"><b>{r.name || '—'}</b><small>{r.status || 'Active'}</small></td>
                  <td data-label="Designation">{r.designation || '—'}{r.subject && <small>{r.subject}</small>}</td>
                  <td data-label="CL availed" className="roster-number">{balancesReady ? used : '—'}</td>
                  <td data-label="CL remaining" className="roster-number"><span className={balancesReady ? (remaining ? 'balance-available' : 'balance-used') : ''}>{balancesReady ? remaining : '—'}</span></td>
                  <td data-label="Earned" className="roster-number">{balancesReady ? total?.EL || 0 : '—'}</td>
                  <td data-label="Medical" className="roster-number">{balancesReady ? total?.ML || 0 : '—'}</td>
                  <td className="roster-actions">
                    <button type="button" onClick={() => { setTeacherId(r.id); setSection('leave'); }}>View leave</button>
                    <button type="button" disabled={working} onClick={() => editRow(r)}>Edit</button>
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
        </div>
      <details className="roster-tools"><summary>More roster tools</summary><div>
        <button disabled={!filtered.length} onClick={() => downloadCsv('gbhs-teachers.csv', toCsv(filtered, [{ key: 'id' }, ...TEACHER_COLUMNS]))}>Export CSV</button>
        <select aria-label="CSV import mode" value={importMode} onChange={(e) => setImportMode(e.target.value)}>
          <option value="append">Append new teachers</option><option value="replace">Replace roster</option>
        </select>
        <label>Import CSV <input disabled={working || officeBusy} type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
        <button disabled={!filtered.length} onClick={() => onPrint('id-teachers', filtered)}>Print staff cards</button>
        <button disabled={!filtered.length} onClick={() => onPrint('teacher-sheet', filtered)}>Print service register</button>
      </div></details>
      </section>
      {editDraft && (
        <div className="gr-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}>
          <form className="gr-edit-modal" onSubmit={saveDraft}>
            <div className="gr-modal-head">
              <div>
                <b>{editingId ? 'Edit teacher record' : 'Add teacher'}</b>
                <small>{editingId ? editDraft.name || 'Unnamed teacher' : 'Add a new staff member to the service register'}</small>
              </div>
              <button type="button" aria-label="Close" onClick={closeModal}>×</button>
            </div>
            <div className="gr-edit-grid">
              {TEACHER_COLUMNS.map((column) => {
                if (column.key === 'gender' || column.key === 'status') {
                  const options = column.key === 'gender' ? GENDER_OPTIONS : STATUS_OPTIONS;
                  const current = editDraft[column.key] || options[0];
                  const choices = current && !options.includes(current) ? [current, ...options] : options;
                  return (
                    <label key={column.key}>
                      {column.label}
                      <select value={current} onChange={(event) => updateDraft(column.key, event.target.value)}>
                        {choices.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    </label>
                  );
                }
                return (
                  <label key={column.key}>
                    {column.label}
                    <input
                      type={DATE_KEYS.includes(column.key) ? 'date' : 'text'}
                      required={column.key === 'name'}
                      pattern={column.key === 'name' ? '.*\\S.*' : undefined}
                      value={editDraft[column.key] ?? ''}
                      onChange={(event) => updateDraft(column.key, event.target.value)}
                    />
                  </label>
                );
              })}
            </div>
            {officeError && <p className="leave-alert" role="alert">{officeError}</p>}
            <div className="gr-modal-actions">
              {editingId && <button type="button" className="del" disabled={working || officeBusy} onClick={() => delRow(editingId)}>Delete teacher</button>}
              <button type="button" onClick={closeModal}>Cancel</button>
              <button type="submit" disabled={working} className="pri">{editingId ? 'Save changes' : 'Add teacher'}</button>
            </div>
          </form>
        </div>
      )}
      </>}
    </>
  );
}
