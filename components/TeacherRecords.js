'use client';

import { useMemo, useState } from 'react';
import { TEACHER_COLUMNS, blankTeacher, rowFromCsv } from '../lib/office-fields';
import { downloadCsv, parseCsv, toCsv } from '../lib/csv';
import TeacherLeaveRegister, { currentLeaveMonth } from './TeacherLeaveRegister';

const GENDER_OPTIONS = ['Male', 'Female'];
const STATUS_OPTIONS = ['Active', 'Transferred', 'Retired', 'On leave'];
const DATE_KEYS = ['date_of_birth', 'joining_date'];

export default function TeacherRecords({ rows, setRows, queue, scheduleFlush, onPrint, officeBusy }) {
  const [section, setSection] = useState('leave');
  const [month, setMonth] = useState(currentLeaveMonth);
  const [teacherId, setTeacherId] = useState('');
  const [working, setWorking] = useState(false);
  const [importMode, setImportMode] = useState('append');
  const [officeError, setOfficeError] = useState('');
  const [q, setQ] = useState('');
  const [editDraft, setEditDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);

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
    setEditingId(null);
    setEditDraft(blankTeacher({ id: `t-${Date.now()}`, sort_order: rows.length, designation: 'HST' }));
  };

  const editRow = (row) => {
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
        <button type="button" aria-pressed={section === 'leave'} onClick={() => setSection('leave')}>Leave register</button>
        <button type="button" aria-pressed={section === 'staff'} onClick={() => setSection('staff')}>Staff register</button>
      </nav>
      {section === 'leave' ? (
        <TeacherLeaveRegister key={month} teachers={rows} teacherId={teacherId} setTeacherId={setTeacherId} month={month} setMonth={setMonth} />
      ) : <>
      <div className="tiles">
        <div className="tile"><span>Teachers</span><b>{rows.length}</b></div>
        <div className="tile g"><span>Active</span><b>{active}</b></div>
        <div className="tile"><span>Shown</span><b>{filtered.length}</b></div>
      </div>
      <p className="note">Staff service register — click Edit to update employee number, CNIC, designation, BPS, subject, qualification, dates, contact, and remarks.</p>
      <div className="row">
        <input placeholder="Search name, post, CNIC…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="pri" disabled={working} onClick={addRow}>+ Add teacher</button>
        <button onClick={() => downloadCsv('gbhs-teachers.csv', toCsv(filtered, [{ key: 'id' }, ...TEACHER_COLUMNS]))}>Export CSV</button>
        <select aria-label="CSV import mode" value={importMode} onChange={(e) => setImportMode(e.target.value)}>
          <option value="append">Append new teachers</option><option value="replace">Replace roster</option>
        </select>
        <label className="file-btn">Import CSV<input disabled={working || officeBusy} type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
        <button onClick={() => onPrint('id-teachers', filtered)}>Print staff cards</button>
        <button onClick={() => onPrint('teacher-sheet', filtered)}>Print staff list</button>
      </div>
      {officeError && <p className="leave-alert" role="alert">{officeError}</p>}
      <div className="scroll" style={{ maxHeight: '62vh' }}>
        <table className="grid teacher-roster">
          <thead>
            <tr>
              <th>Name of teacher</th>
              <th>Designation</th>
              <th>Subject</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={5}>{rows.length ? 'No teachers match this search.' : 'No teacher records yet. Add a teacher or import a CSV.'}</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id}>
                <td><span className="gr-readonly">{r.name || '—'}</span></td>
                <td><span className="gr-readonly">{r.designation || '—'}</span></td>
                <td>{r.subject || '—'}</td><td>{r.status || 'Active'}</td>
                <td className="c gr-actions">
                  <button type="button" onClick={() => { setTeacherId(r.id); setSection('leave'); }}>View leave</button>
                  <button type="button" disabled={working} onClick={() => editRow(r)}>Edit</button>
                  <button type="button" disabled={working || officeBusy} className="del" onClick={() => delRow(r.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
            <div className="gr-modal-actions">
              <button type="button" onClick={closeModal}>Cancel</button>
              <button type="submit" className="pri">{editingId ? 'Save changes' : 'Add teacher'}</button>
            </div>
          </form>
        </div>
      )}
      </>}
    </>
  );
}
