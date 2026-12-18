'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { downloadCsv, toCsv } from '../lib/csv';

export default function TeacherPinsManager({ onOpenTeachersTab }) {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [copiedId, setCopiedId] = useState('');

  const [q, setQ] = useState('');
  const [pinFilter, setPinFilter] = useState('all'); // 'all' | 'active' | 'missing'

  // Bulk generator state
  const [bulkMode, setBulkMode] = useState('cnic_last4'); // 'random4' | 'cnic_last4' | 'pid_last4' | 'common'
  const [commonPin, setCommonPin] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [onlyTeaching, setOnlyTeaching] = useState(false);
  const [lastIssuedBatch, setLastIssuedBatch] = useState([]);

  const loadTeachers = useCallback(() => {
    setLoading(true);
    fetch('/api/teacher-pins', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Teacher PINs.');
        const list = Array.isArray(d.teachers) ? d.teachers : [];
        setTeachers(list);
        if (list.every((t) => !t.hasPin)) {
          setOnlyMissing(false);
        }
      })
      .catch((err) => {
        setNotice({ type: 'err', text: err.message });
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const stats = useMemo(() => {
    const total = teachers.length;
    const activeRoster = teachers.filter((t) => (t.status || 'Active') === 'Active').length;
    const withActivePin = teachers.filter((t) => t.hasPin && t.pinActive).length;
    const teaching = teachers.filter((t) => t.cadre === 'Teaching').length;
    return {
      total,
      activeRoster,
      withActivePin,
      withoutPin: Math.max(0, activeRoster - withActivePin),
      teaching,
    };
  }, [teachers]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return teachers.filter((t) => {
      if (pinFilter === 'active' && !(t.hasPin && t.pinActive)) return false;
      if (pinFilter === 'missing' && t.hasPin && t.pinActive) return false;
      if (!needle) return true;
      return [t.empNo, t.name, t.designation, t.subject, t.cadre]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [teachers, q, pinFilter]);

  const runBulkIssue = async (e) => {
    e.preventDefault();
    setNotice({ type: '', text: '' });
    if (bulkMode === 'common' && commonPin.trim().length < 4) {
      setNotice({ type: 'err', text: 'Enter a common PIN with at least 4 digits/characters.' });
      return;
    }
    const modeLabel =
      bulkMode === 'random4'
        ? 'unique random 4-digit PINs'
        : bulkMode === 'cnic_last4'
          ? 'last 4 digits of each teacher’s CNIC'
          : bulkMode === 'pid_last4'
            ? 'last 4 digits of each teacher’s Personal ID'
            : 'the common school Teacher PIN';

    if (
      !onlyMissing &&
      stats.withActivePin > 0 &&
      !window.confirm(`Overwrite existing PINs and issue ${modeLabel} for matching active teachers?`)
    ) {
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/teacher-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bulkMode,
          commonPin: commonPin.trim(),
          onlyMissing,
          onlyTeaching,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not bulk-issue Teacher PINs.');
      setTeachers(body.teachers || []);
      const issued = body.bulkResult?.issued || [];
      setLastIssuedBatch(issued);
      setCommonPin('');
      const skippedNote = body.bulkResult?.skipped
        ? ` (${body.bulkResult.skipped} skipped due to missing digits)`
        : '';
      setNotice({
        type: 'ok',
        text:
          issued.length > 0
            ? `Issued ${issued.length} Teacher PINs using ${modeLabel}${skippedNote}.`
            : `No matching teachers needed new PINs${skippedNote}. Uncheck "Only teachers without a PIN" to reissue.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const setSinglePin = async (teacher) => {
    const nextPin = window.prompt(
      `Set Teacher PIN (4+ digits/chars) for ${teacher.name}${teacher.empNo ? ` (PID ${teacher.empNo})` : ''}:`
    );
    if (nextPin === null) return;
    if (nextPin.trim().length < 4) {
      alert('Teacher PIN must be at least 4 characters.');
      return;
    }
    setNotice({ type: '', text: '' });
    try {
      const res = await fetch('/api/teacher-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherId: teacher.id,
          pin: nextPin.trim(),
          active: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save Teacher PIN.');
      setTeachers(body.teachers || []);
      setNotice({
        type: 'ok',
        text: `Saved Teacher PIN for ${teacher.name}${teacher.empNo ? ` (PID ${teacher.empNo})` : ''}.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const togglePinActive = async (teacher) => {
    setNotice({ type: '', text: '' });
    try {
      const res = await fetch('/api/teacher-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherId: teacher.id,
          active: !teacher.pinActive,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not update PIN status.');
      setTeachers(body.teachers || []);
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const removePin = async (teacher) => {
    if (!window.confirm(`Remove Teacher PIN for ${teacher.name}?`)) return;
    setNotice({ type: '', text: '' });
    try {
      const res = await fetch(`/api/teacher-pins?teacherId=${encodeURIComponent(teacher.id)}`, {
        method: 'DELETE',
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not remove Teacher PIN.');
      setTeachers(body.teachers || []);
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const copyTeacherLoginLink = async (teacher) => {
    const pidParam = teacher.empNo ? `&pid=${encodeURIComponent(teacher.empNo)}` : '';
    const url = `${window.location.origin}/portal?mode=teacher${pidParam}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(teacher.id);
      setTimeout(() => setCopiedId(''), 2200);
    } catch {
      window.prompt('Copy this Teacher Portal login link:', url);
    }
  };

  const downloadIssuedBatchCsv = () => {
    if (!lastIssuedBatch.length) return;
    const rows = lastIssuedBatch.map((item) => ({
      emp_no: item.empNo,
      name: item.name,
      designation: item.designation,
      pin: item.pin,
      login_url: `${window.location.origin}/portal?mode=teacher${
        item.empNo ? `&pid=${encodeURIComponent(item.empNo)}` : ''
      }`,
    }));
    const cols = [
      { key: 'emp_no', label: 'Personal ID (PID)' },
      { key: 'name', label: 'Teacher Name' },
      { key: 'designation', label: 'Designation' },
      { key: 'pin', label: 'Issued Teacher PIN' },
      { key: 'login_url', label: 'Portal Login Link' },
    ];
    downloadCsv('gbhs-issued-teacher-pins.csv', toCsv(rows, cols));
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="tiles">
        <div className="tile">
          <span>Staff in system</span>
          <b>{stats.total}</b>
        </div>
        <div className="tile g">
          <span>Active Teacher PINs</span>
          <b>{stats.withActivePin}</b>
        </div>
        <div className="tile">
          <span>Teaching cadre</span>
          <b>{stats.teaching}</b>
        </div>
        <div className="tile r">
          <span>Without PIN</span>
          <b>{stats.withoutPin}</b>
        </div>
      </div>

      <p className="note">
        <b>Teacher PINs (View-Only + Exam Attendance):</b> Any teacher from your staff register can sign in on{' '}
        <code>/portal</code> under <b>Teacher (View &amp; Attendance)</b> using their <b>Personal ID (PID)</b> +{' '}
        <b>Teacher PIN</b>. They get <b>strictly read-only access</b> to all classes&apos; rosters, marksheets/results, and General Register — plus full access to the <b>Web Browser QR Scanner</b> to mark and download <b>Exam Attendance</b>.
      </p>

      {/* 1-Click Bulk PIN Issuance for Entered Teachers */}
      <form
        onSubmit={runBulkIssue}
        style={{
          display: 'grid',
          gap: 12,
          background: '#fff',
          padding: 18,
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(20,40,90,.08)',
          borderTop: '4px solid #01411c',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <b style={{ fontSize: 15, color: '#0b2447' }}>
              ⚡ 1-Click Issue PINs for Entered Teachers ({stats.activeRoster} active staff)
            </b>
            <div style={{ fontSize: 12.5, color: '#5a6580', marginTop: 2 }}>
              Issue PINs to all entered teachers at once, or set individual PINs below.
            </div>
          </div>
          {onOpenTeachersTab && (
            <button type="button" onClick={onOpenTeachersTab}>
              🧑‍🏫 View Staff Register
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Bulk PIN formula</span>
            <select value={bulkMode} onChange={(e) => setBulkMode(e.target.value)}>
              <option value="cnic_last4">Last 4 digits of teacher&apos;s CNIC (Easy for staff)</option>
              <option value="pid_last4">Last 4 digits of Personal ID (PID)</option>
              <option value="random4">Generate unique random 4-digit PINs (Download list)</option>
              <option value="common">Set a common school Teacher PIN</option>
            </select>
          </label>

          {bulkMode === 'common' && (
            <label style={{ display: 'grid', gap: 4 }}>
              <span>Common Teacher PIN (4+ chars)</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={4}
                maxLength={128}
                placeholder="e.g. 2026"
                value={commonPin}
                onChange={(e) => setCommonPin(e.target.value)}
                required
              />
            </label>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyMissing}
              onChange={(e) => setOnlyMissing(e.target.checked)}
            />
            <span>Only issue to teachers without an active PIN</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyTeaching}
              onChange={(e) => setOnlyTeaching(e.target.checked)}
            />
            <span>Teaching cadre only ({stats.teaching} teachers)</span>
          </label>
        </div>

        {notice.text && (
          <div className={notice.type === 'ok' ? 'sync synced' : 'warn'} style={{ justifySelf: 'start' }}>
            {notice.type === 'ok' ? `✓ ${notice.text}` : `⚠ ${notice.text}`}
          </div>
        )}

        <div className="row" style={{ marginBottom: 0 }}>
          <button className="pri" type="submit" disabled={busy || loading}>
            {busy ? 'Issuing Teacher PINs…' : 'Issue Teacher PINs Now'}
          </button>
          {lastIssuedBatch.length > 0 && (
            <button type="button" onClick={downloadIssuedBatchCsv}>
              📥 Download Just-Issued PINs CSV ({lastIssuedBatch.length})
            </button>
          )}
        </div>

        {lastIssuedBatch.length > 0 && bulkMode === 'random4' && (
          <div
            style={{
              background: '#f4f9f5',
              border: '1px solid #bcd9c5',
              borderRadius: 10,
              padding: 12,
              maxHeight: 210,
              overflow: 'auto',
            }}
          >
            <div style={{ fontWeight: 700, color: '#01411c', marginBottom: 6, fontSize: 13 }}>
              Generated Teacher PINs (save or download CSV now — PINs are stored hashed after leaving this page):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6, fontSize: 12.5 }}>
              {lastIssuedBatch.map((item) => (
                <div
                  key={item.teacherId}
                  style={{ background: '#fff', padding: '6px 9px', borderRadius: 7, border: '1px solid #dce8df' }}
                >
                  <b>{item.name}</b> ({item.empNo || 'No PID'}) →{' '}
                  <code style={{ fontWeight: 800, color: '#01411c', fontSize: 13.5 }}>{item.pin}</code>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Individual Teacher PIN Directory */}
      <div
        style={{
          background: '#fff',
          padding: 18,
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(20,40,90,.08)',
        }}
      >
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <b style={{ fontSize: 15, color: '#0b2447' }}>
            Entered Staff &amp; Individual PIN Controls ({filtered.length} shown)
          </b>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="search"
              placeholder="Search Personal ID, teacher name, designation…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ minWidth: 230 }}
            />
            <select value={pinFilter} onChange={(e) => setPinFilter(e.target.value)}>
              <option value="all">All staff ({teachers.length})</option>
              <option value="active">PIN active ({stats.withActivePin})</option>
              <option value="missing">No active PIN ({ teachers.length - stats.withActivePin })</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p>Loading teachers from Neon DB…</p>
        ) : filtered.length === 0 ? (
          <p className="note">No teachers match this search.</p>
        ) : (
          <div className="scroll" style={{ maxHeight: '58vh' }}>
            <table>
              <thead>
                <tr>
                  <th>Personal ID (Login ID)</th>
                  <th>Teacher Name</th>
                  <th>Designation</th>
                  <th>PIN Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id} style={t.hasPin && !t.pinActive ? { opacity: 0.65 } : undefined}>
                    <td>
                      <code>{t.empNo || '—'}</code>
                    </td>
                    <td>
                      <b>{t.name || '—'}</b>
                      {t.status && t.status !== 'Active' && (
                        <small style={{ display: 'block', color: '#c1121f' }}>{t.status}</small>
                      )}
                    </td>
                    <td>
                      {t.designation || '—'}
                      {t.cadre ? <small style={{ display: 'block', color: '#5a6580' }}>{t.cadre}</small> : null}
                    </td>
                    <td>
                      {t.hasPin ? (
                        <span className={'chip ' + (t.pinActive ? 'pass' : 'failc')}>
                          {t.pinActive ? 'ACTIVE' : 'DISABLED'}
                        </span>
                      ) : (
                        <span className="chip inc">NOT SET</span>
                      )}
                    </td>
                    <td>
                      <div className="row" style={{ marginBottom: 0 }}>
                        <button type="button" onClick={() => setSinglePin(t)}>
                          {t.hasPin ? 'Reset PIN' : 'Set PIN'}
                        </button>
                        {t.hasPin && (
                          <>
                            <button type="button" onClick={() => copyTeacherLoginLink(t)}>
                              {copiedId === t.id ? '✓ Copied link' : 'Copy login link'}
                            </button>
                            <button type="button" onClick={() => togglePinActive(t)}>
                              {t.pinActive ? 'Disable' : 'Enable'}
                            </button>
                            <button type="button" className="del" onClick={() => removePin(t)}>
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
