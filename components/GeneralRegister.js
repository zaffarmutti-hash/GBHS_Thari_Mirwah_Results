'use client';

import { useMemo, useState } from 'react';
import { GR_COLUMNS, blankGr, blockName, normalizeGrRow, SEMIS, rowFromCsv } from '../lib/office-fields';
import { downloadCsv, parseCsv, toCsv } from '../lib/csv';

const PAGE = 40;

export default function GeneralRegister({ rows, setRows, queue, scheduleFlush, onPrint }) {
  const [q, setQ] = useState('');
  const [klass, setKlass] = useState('all');
  const [sec, setSec] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);

  const classes = useMemo(() => {
    const set = new Set(rows.map((r) => r.student_class).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [rows]);

  const sections = useMemo(() => {
    const base = klass === 'all' ? rows : rows.filter((r) => r.student_class === klass);
    const set = new Set(base.map((r) => r.class_section).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [rows, klass]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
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
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, q, klass, sec, status]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const safePage = Math.min(page, pages - 1);
  const slice = filtered.slice(safePage * PAGE, safePage * PAGE + PAGE);
  const active = rows.filter((r) => (r.status || 'Active') === 'Active').length;

  const patch = (id, key, value) => {
    const cleanValue =
      key === 'student_name' || key === 'father_name' ? blockName(value) : value;
    setRows((list) => {
      const next = list.map((r) => (r.id === id ? { ...r, [key]: cleanValue } : r));
      const row = next.find((r) => r.id === id);
      if (row) queue.current.upsertRegister.set(id, row);
      return next;
    });
    scheduleFlush(400);
  };

  const addRow = () => {
    const maxSr = rows.reduce((m, r) => Math.max(m, Number(r.sr_no) || 0), 0);
    const row = blankGr({
      id: `gr-${Date.now()}`,
      sr_no: maxSr + 1,
      semis_code: SEMIS,
      student_class: klass === 'all' ? '' : klass,
      class_section: sec === 'all' ? 'A' : sec,
    });
    setRows((list) => [...list, row]);
    queue.current.upsertRegister.set(row.id, row);
    scheduleFlush(50);
    setPage(Math.floor(rows.length / PAGE));
    setQ('');
    setStatus('all');
  };

  const delRow = (id) => {
    if (!confirm('Remove this student from the General Register?')) return;
    setRows((list) => list.filter((r) => r.id !== id));
    queue.current.upsertRegister.delete(id);
    queue.current.deleteRegister.add(id);
    scheduleFlush(0);
  };

  const normalizeSequence = () => {
    if (!confirm('Convert all student and father names to block letters and sequence S.No from 1? Existing GR numbers will not change.')) return;
    const next = rows
      .map(normalizeGrRow)
      .sort((a, b) =>
        (Number(a.sr_no) || 0) - (Number(b.sr_no) || 0) ||
        String(a.gr_no || '').localeCompare(String(b.gr_no || ''), undefined, { numeric: true })
      )
      .map((r, i) => ({ ...r, sr_no: i + 1 }));
    setRows(next);
    queue.current.deleteRegister.clear();
    next.forEach((r) => queue.current.upsertRegister.set(r.id, r));
    scheduleFlush(0);
  };

  const exportCsv = () => {
    downloadCsv('gbhs-general-register.csv', toCsv(filtered, GR_COLUMNS));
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
        <div className="tile"><span>Shown</span><b>{filtered.length}</b></div>
        <div className="tile w"><span>SEMIS</span><b className="sm">{SEMIS}</b></div>
      </div>
      <p className="note">Sindh school General Register (admission register) — GR number, B-Form, parent CNIC, class, dates of admission and leaving. Same fields used in SEMIS-style school records.</p>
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
        <button className="pri" onClick={addRow}>+ Admit student</button>
        <button onClick={normalizeSequence}>Block letters + sequence S.No</button>
        <button onClick={exportCsv}>Export CSV</button>
        <label className="file-btn">Import CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} /></label>
        <button onClick={() => onPrint('gr-sheet', filtered)}>Print register</button>
        <button onClick={() => onPrint('id-students', filtered)}>Print student cards</button>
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
                {GR_COLUMNS.map((c) => (
                  <td key={c.key}>
                    {c.key === 'gender' || c.key === 'status' || c.key === 'religion' ? (
                      <select value={r[c.key] || ''} onChange={(e) => patch(r.id, c.key, e.target.value)}>
                        {(() => {
                          const base =
                            c.key === 'gender'
                              ? ['Male', 'Female']
                              : c.key === 'religion'
                                ? ['Islam', 'Hinduism', 'Christian', 'Other']
                                : ['Active', 'Left', 'Transferred', 'Struck off'];
                          const cur = r[c.key];
                          const opts = cur && !base.includes(cur) ? [cur, ...base] : base;
                          return opts.map((o) => <option key={o} value={o}>{o}</option>);
                        })()}
                      </select>
                    ) : (
                      <input
                        value={r[c.key] ?? ''}
                        onChange={(e) => patch(r.id, c.key, c.key === 'sr_no' ? e.target.value.replace(/\D/g, '') : e.target.value)}
                      />
                    )}
                  </td>
                ))}
                <td className="c"><button className="del" onClick={() => delRow(r.id)}>Delete</button></td>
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
    </>
  );
}
