'use client';

import { useMemo, useState } from 'react';
import { TEACHER_COLUMNS, blankTeacher, rowFromCsv } from '../lib/office-fields';
import { downloadCsv, parseCsv, toCsv } from '../lib/csv';

const GENDER_OPTIONS = ['Male', 'Female'];
const STATUS_OPTIONS = ['Active', 'Transferred', 'Retired', 'On leave'];
const DATE_KEYS = ['date_of_birth', 'joining_date'];

export default function TeacherRecords({ rows, setRows, queue, scheduleFlush, onPrint }) {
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

  const delRow = (id) => {
    if (!confirm('Delete this teacher record?')) return;
    setRows((list) => list.filter((r) => r.id !== id));
    queue.current.upsertTeachers.delete(id);
    queue.current.deleteTeachers.add(id);
    scheduleFlush(0);
  };

  const importCsv = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text()
      .then((t) => {
        const parsed = parseCsv(t).map((obj, i) => rowFromCsv(obj, 'teacher', i));
        if (!parsed.length) throw new Error('empty');
        const replace = confirm(`Import ${parsed.length} teacher rows?\nOK = replace all teachers\nCancel = append`);
        if (replace) {
          setRows(parsed);
          fetch('/api/office', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ teachers: parsed }),
          }).catch(() => alert('Could not save imported teachers to the database.'));
        } else {
          setRows((list) => {
            parsed.forEach((r) => queue.current.upsertTeachers.set(r.id, r));
            return [...list, ...parsed];
          });
          scheduleFlush(0);
        }
      })
      .catch(() => alert('Could not read that CSV file.'))
      .finally(() => {
        e.target.value = '';
      });
  };

  return (
    <>
      <div className="tiles">
        <div className="tile"><span>Teachers</span><b>{rows.length}</b></div>
        <div className="tile g"><span>Active</span><b>{active}</b></div>
        <div className="tile"><span>Shown</span><b>{filtered.length}</b></div>
      </div>
      <p className="note">Staff service register — click Edit to update employee number, CNIC, designation, BPS, subject, qualification, dates, contact, and remarks.</p>
      <div className="row">
        <input placeholder="Search name, post, CNIC…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="pri" onClick={addRow}>+ Add teacher</button>
        <button onClick={() => downloadCsv('gbhs-teachers.csv', toCsv(filtered, TEACHER_COLUMNS))}>Export CSV</button>
        <label className="file-btn">Import CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
        <button onClick={() => onPrint('id-teachers', filtered)}>Print staff cards</button>
        <button onClick={() => onPrint('teacher-sheet', filtered)}>Print staff list</button>
      </div>
      <div className="scroll" style={{ maxHeight: '62vh' }}>
        <table className="grid gr-table">
          <thead>
            <tr>
              <th>Name of teacher</th>
              <th>Designation</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={3}>No teacher records yet. Add a teacher or import a CSV.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id}>
                <td><span className="gr-readonly">{r.name || '—'}</span></td>
                <td><span className="gr-readonly">{r.designation || '—'}</span></td>
                <td className="c gr-actions">
                  <button type="button" onClick={() => editRow(r)}>Edit</button>
                  <button type="button" className="del" onClick={() => delRow(r.id)}>Delete</button>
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
    </>
  );
}
