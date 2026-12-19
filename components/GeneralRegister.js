'use client';

import { useMemo, useState } from 'react';
import {
  CURRENT_GR_CLASSES,
  GR_ARCHIVE_CLASSES,
  GR_COLUMNS,
  GR_STATUS_OPTIONS,
  blankGr,
  blockName,
  formatGrCellValue,
  normalizeGrClass,
  normalizeGrRow,
  SEMIS,
  rowFromCsv,
} from '../lib/office-fields';
import { formatDateFigures, formatDobInWords } from '../lib/dob';
import { downloadCsv, parseCsv, toCsv } from '../lib/csv';
import { compareGrNo } from '../lib/results';

const PAGE = 40;

export default function GeneralRegister({
  rows,
  setRows,
  queue,
  scheduleFlush,
  onPrint,
  readOnly = false,
}) {
  const [q, setQ] = useState('');
  const [klass, setKlass] = useState('all');
  const [sec, setSec] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const [editDraft, setEditDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [viewRow, setViewRow] = useState(null);

  const classes = ['all', ...CURRENT_GR_CLASSES, ...GR_ARCHIVE_CLASSES];

  const sections = useMemo(() => {
    const base = klass === 'all' ? rows : rows.filter((r) => r.student_class === klass);
    const set = new Set(base.map((r) => r.class_section).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [rows, klass]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (klass !== 'all' && r.student_class !== klass) return false;
        if (sec !== 'all' && r.class_section !== sec) return false;
        if (status !== 'all' && (r.status || 'Active') !== status) return false;
        if (!needle) return true;
        return [
          r.id,
          r.gr_no,
          r.student_name,
          r.father_name,
          r.cnic_bform,
          r.guardian_cnic,
          r.contact_number,
          r.caste,
          r.address,
          r.sr_no,
          r.dob,
          formatDateFigures(r.dob),
          formatDobInWords(r.dob),
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle);
      })
      .sort((a, b) => compareGrNo(a.gr_no, b.gr_no) || (Number(a.sr_no) || 0) - (Number(b.sr_no) || 0));
  }, [rows, q, klass, sec, status]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, pages - 1);
  const slice = filtered.slice(safePage * PAGE, safePage * PAGE + PAGE);
  const active = rows.filter((r) => (r.status || 'Active') === 'Active').length;
  const alumniCount = rows.filter((r) => r.status === 'Alumni' || r.status === 'Archived').length;

  const addRow = () => {
    const maxSr = rows.reduce((m, r) => Math.max(m, Number(r.sr_no) || 0), 0);
    const row = blankGr({
      id: `gr-${Date.now()}`,
      sr_no: maxSr + 1,
      semis_code: SEMIS,
      student_class: klass === 'all' || !CURRENT_GR_CLASSES.includes(klass) ? 'VI' : klass,
      class_section: sec === 'all' ? 'A' : sec,
    });
    setEditingId(null);
    setEditDraft(row);
  };

  const editRow = (row) => {
    setEditingId(row.id);
    setEditDraft(normalizeGrRow({ ...row }));
  };

  const updateDraft = (key, value) => {
    setEditDraft((draft) => {
      if (!draft) return draft;
      if (key === 'student_name' || key === 'father_name') {
        value = blockName(value);
      }
      if (key === 'sr_no') value = value.replace(/\D/g, '');
      const next = { ...draft, [key]: value };
      if (key === 'dob') {
        next.dob_words = formatDobInWords(value);
      }
      return next;
    });
  };

  const saveDraft = (event) => {
    event.preventDefault();
    if (!editDraft) return;
    const saved = normalizeGrRow({
      ...editDraft,
      sr_no: Number(editDraft.sr_no) || 0,
      docstatus: Number(editDraft.docstatus) || 1,
    });
    setRows((list) => {
      if (editingId) {
        return list.map((row) => (row.id === editingId ? saved : row));
      }
      return [...list, saved];
    });
    queue.current.upsertRegister.set(saved.id, saved);
    scheduleFlush(50);
    setEditDraft(null);
    setEditingId(null);
  };

  const delRow = (id) => {
    if (!confirm('Remove this student from the General Register?')) return;
    setRows((list) => list.filter((r) => r.id !== id));
    queue.current.upsertRegister.delete(id);
    queue.current.deleteRegister.add(id);
    scheduleFlush(0);
  };

  const normalizeSequence = () => {
    if (!confirm('Convert all student and father names to block letters, sort by GR No ascending, and resequence S.No from 1? Existing GR numbers will not change.')) return;
    const next = rows
      .map(normalizeGrRow)
      .sort((a, b) => compareGrNo(a.gr_no, b.gr_no) || (Number(a.sr_no) || 0) - (Number(b.sr_no) || 0))
      .map((r, i) => ({ ...r, sr_no: i + 1 }));
    setRows(next);
    queue.current.deleteRegister.clear();
    next.forEach((r) => queue.current.upsertRegister.set(r.id, r));
    scheduleFlush(0);
  };

  const exportCsv = () => {
    const formattedRows = filtered.map((r) => ({
      ...r,
      dob: formatDateFigures(r.dob),
      dob_words: formatDobInWords(r.dob) || r.dob_words || '',
      admission_date: formatDateFigures(r.admission_date),
      leaving_date: formatDateFigures(r.leaving_date),
    }));
    downloadCsv('gbhs-general-register.csv', toCsv(formattedRows, GR_COLUMNS));
  };

  const importCsv = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text()
      .then((t) => {
        const parsed = parseCsv(t).map((obj, i) => rowFromCsv(obj, 'gr', i));
        if (!parsed.length) throw new Error('empty');
        const replace = confirm(
          `Import ${parsed.length} General Register rows?\nOK = replace all GR records\nCancel = append`
        );
        if (replace) {
          setRows(parsed);
          queue.current.deleteRegister.clear();
          queue.current.upsertRegister.clear();
          fetch('/api/office', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ register: parsed }),
          }).catch(() => alert('Could not save imported register to the database.'));
        } else {
          setRows((list) => {
            parsed.forEach((r) => queue.current.upsertRegister.set(r.id, r));
            return [...list, ...parsed];
          });
          scheduleFlush(0);
        }
      })
      .catch(() => alert('Could not read that CSV file. Use the exported template headers.'))
      .finally(() => {
        e.target.value = '';
      });
  };

  return (
    <>
      <div className="tiles">
        <div className="tile"><span>GR students</span><b>{rows.length}</b></div>
        <div className="tile g"><span>Active</span><b>{active}</b></div>
        <div className="tile"><span>Alumni / Archived</span><b>{alumniCount}</b></div>
        <div className="tile"><span>Shown</span><b>{filtered.length}</b></div>
        <div className="tile w"><span>SEMIS</span><b className="sm">{SEMIS}</b></div>
      </div>
      <p className="note">Active school register: Classes VI–X only. Former XI/XII records are preserved under Alumni / Archived and are not part of the active register.</p>
      <div className="row">
        <input placeholder="Search GR no, name, father, B-Form, guardian CNIC…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ minWidth: 240 }} />
        <select value={klass} onChange={(e) => { setKlass(e.target.value); setSec('all'); setPage(0); }}>
          {classes.map((c) => <option key={c} value={c}>{c === 'all' ? 'All classes' : c}</option>)}
        </select>
        <select value={sec} onChange={(e) => { setSec(e.target.value); setPage(0); }}>
          {sections.map((s) => <option key={s} value={s}>{s === 'all' ? 'All sections' : `Sec ${s}`}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="all">All status</option>
          <option>Active</option>
          <option>Left</option>
          <option>Transferred</option>
          <option>Struck off</option>
        </select>
        {!readOnly && (
          <>
            <button className="pri" onClick={addRow}>+ Admit student</button>
            <button onClick={normalizeSequence}>Block letters + sequence S.No</button>
            <button onClick={exportCsv}>Export CSV</button>
            <label className="file-btn">Import CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
          </>
        )}
        <button disabled={!filtered.length} onClick={() => onPrint('gr-sheet', filtered)}>Print register</button>
        {!readOnly && (
          <button disabled={!filtered.length} onClick={() => onPrint('id-students', filtered)}>Print student cards</button>
        )}
      </div>
      <div className="scroll" style={{ maxHeight: '62vh' }}>
        <table className="grid gr-table">
          <thead>
            <tr>
              {GR_COLUMNS.map((c) => <th key={c.key}>{c.label}</th>)}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 ? (
              <tr><td colSpan={GR_COLUMNS.length + 1}>No register rows match these filters. Admit a student or import a CSV.</td></tr>
            ) : slice.map((r) => (
              <tr key={r.id}>
                {GR_COLUMNS.map((c) => {
                  const val = formatGrCellValue(c.key, r);
                  const cellClass =
                    c.key === 'dob'
                      ? 'gr-readonly gr-dob-fig'
                      : c.key === 'dob_words'
                        ? 'gr-readonly gr-dob-words'
                        : c.key === 'gr_no' || c.key === 'sr_no'
                          ? 'gr-readonly gr-num-strong'
                          : c.key === 'student_name' || c.key === 'father_name'
                            ? 'gr-readonly gr-name-cell'
                            : c.key === 'cnic_bform' || c.key === 'guardian_cnic' || c.key === 'contact_number' || c.key === 'semis_code' || c.key === 'admission_date' || c.key === 'leaving_date'
                              ? 'gr-readonly gr-tabular'
                              : 'gr-readonly';
                  return (
                    <td key={c.key}>
                      <span className={cellClass}>{val || '—'}</span>
                    </td>
                  );
                })}
                <td className="c gr-actions">
                  {readOnly ? (
                    <button type="button" onClick={() => setViewRow(r)}>View</button>
                  ) : (
                    <>
                      <button type="button" onClick={() => editRow(r)}>Edit</button>
                      <button type="button" className="del" onClick={() => delRow(r.id)}>Delete</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
        <span>Page {safePage + 1} / {pages}</span>
        <button disabled={safePage >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
      {viewRow && (
        <div
          className="gr-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewRow(null);
          }}
        >
          <div className="gr-edit-modal">
            <div className="gr-modal-head">
              <div>
                <b>General Register Record (View Only)</b>
                <small>GR {viewRow.gr_no || '—'} · {viewRow.student_name || '—'}</small>
              </div>
              <button type="button" aria-label="Close" onClick={() => setViewRow(null)}>×</button>
            </div>
            <div className="gr-edit-grid">
              {GR_COLUMNS.map((column) => (
                <div key={column.key} style={{ display: 'grid', gap: 2 }}>
                  <span style={{ fontSize: 11.5, color: '#5a6580', fontWeight: 600 }}>{column.label}</span>
                  <div
                    className={
                      column.key === 'dob'
                        ? 'gr-view-box gr-dob-fig-box'
                        : column.key === 'dob_words'
                          ? 'gr-view-box gr-dob-words-box'
                          : 'gr-view-box'
                    }
                  >
                    {formatGrCellValue(column.key, viewRow) || '—'}
                  </div>
                </div>
              ))}
            </div>
            <div className="gr-modal-actions">
              <button type="button" onClick={() => setViewRow(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
      {!readOnly && editDraft && (
        <div className="gr-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setEditDraft(null);
            setEditingId(null);
          }
        }}>
          <form className="gr-edit-modal" onSubmit={saveDraft}>
            <div className="gr-modal-head">
              <div>
                <b>{editingId ? 'Edit General Register record' : 'Admit student'}</b>
                <small>{editingId ? `GR ${editDraft.gr_no || '—'}` : 'Add a new General Register record'}</small>
              </div>
              <button type="button" aria-label="Close" onClick={() => {
                setEditDraft(null);
                setEditingId(null);
              }}>×</button>
            </div>
            <div className="gr-edit-grid">
              {GR_COLUMNS.map((column) => {
                if (column.key === 'gender' || column.key === 'status' || column.key === 'religion') {
                  const options =
                    column.key === 'gender'
                      ? ['Male', 'Female']
                      : column.key === 'religion'
                        ? ['Islam', 'Hinduism', 'Christian', 'Other']
                        : GR_STATUS_OPTIONS;
                  const current = editDraft[column.key] || '';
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
                if (column.key === 'student_class') {
                  const choices = [...CURRENT_GR_CLASSES, ...GR_ARCHIVE_CLASSES];
                  const current = editDraft[column.key] || 'VI';
                  return (
                    <label key={column.key}>
                      {column.label}
                      <select value={current} onChange={(event) => {
                        const klass = normalizeGrClass(event.target.value);
                        updateDraft(column.key, klass);
                        if (klass === 'Alumni' || klass === 'Archived') {
                          updateDraft('status', klass);
                          updateDraft('class_section', '');
                        }
                      }}>
                        {choices.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    </label>
                  );
                }
                if (column.key === 'dob_words') {
                  const autoWords = formatDobInWords(editDraft.dob);
                  return (
                    <label key={column.key}>
                      <span>
                        {column.label}{' '}
                        <small style={{ color: '#0c7a3b', fontWeight: 700 }}>(Auto)</small>
                      </span>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        className="gr-auto-words-input"
                        value={autoWords || ''}
                        placeholder="Select Date of birth to auto-fill in words"
                      />
                    </label>
                  );
                }
                if (column.key === 'dob') {
                  const figPreview = formatDateFigures(editDraft.dob);
                  return (
                    <label key={column.key}>
                      <span>
                        {column.label}{' '}
                        {figPreview ? (
                          <small className="gr-dob-preview-tag">{figPreview}</small>
                        ) : null}
                      </span>
                      <input
                        type="date"
                        value={editDraft.dob ?? ''}
                        onChange={(event) => updateDraft('dob', event.target.value)}
                      />
                    </label>
                  );
                }
                return (
                  <label key={column.key}>
                    {column.label}
                    <input
                      type={column.key === 'admission_date' || column.key === 'leaving_date' ? 'date' : 'text'}
                      inputMode={column.key === 'sr_no' ? 'numeric' : undefined}
                      value={editDraft[column.key] ?? ''}
                      onChange={(event) => updateDraft(column.key, event.target.value)}
                      onFocus={column.key === 'student_name' || column.key === 'father_name'
                        ? (event) => event.target.select()
                        : undefined}
                    />
                  </label>
                );
              })}
            </div>
            <div className="gr-modal-actions">
              <button type="button" onClick={() => {
                setEditDraft(null);
                setEditingId(null);
              }}>Cancel</button>
              <button type="submit" className="pri">{editingId ? 'Save changes' : 'Admit student'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
