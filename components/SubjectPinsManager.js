'use client';

import { useEffect, useMemo, useState } from 'react';
import { ALL_SUBJECTS, classesForSubject } from '../lib/subjects';

export default function SubjectPinsManager({ teachers = [], onOpenSingleSubject }) {
  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [copiedId, setCopiedId] = useState('');

  const [subject, setSubject] = useState('Urdu');
  const [teacherName, setTeacherName] = useState('');
  const [scopeMode, setScopeMode] = useState('all'); // 'all' | 'custom'
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [pin, setPin] = useState('');

  const subjectClasses = useMemo(() => classesForSubject(subject), [subject]);

  useEffect(() => {
    setSelectedClasses(classesForSubject(subject));
  }, [subject]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/subject-pins', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Subject Teacher PINs.');
        if (!cancelled) setPins(Array.isArray(d.pins) ? d.pins : []);
      })
      .catch((err) => {
        if (!cancelled) setNotice({ type: 'err', text: err.message });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleClass = (cls) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const createPin = async (e) => {
    e.preventDefault();
    setNotice({ type: '', text: '' });
    if (pin.trim().length < 4) {
      setNotice({ type: 'err', text: 'Enter a Subject Teacher PIN with at least 4 characters.' });
      return;
    }
    if (scopeMode === 'custom' && selectedClasses.length === 0) {
      setNotice({ type: 'err', text: 'Select at least one class or choose All classes.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/subject-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          teacherName: teacherName.trim(),
          allowedClasses: scopeMode === 'all' ? '*' : selectedClasses,
          pin: pin.trim(),
          active: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save Subject Teacher PIN.');
      setPins(body.pins || []);
      setPin('');
      setTeacherName('');
      setScopeMode('all');
      setNotice({
        type: 'ok',
        text: `Assigned ${subject} Teacher PIN${teacherName.trim() ? ` for ${teacherName.trim()}` : ''}.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (item) => {
    setNotice({ type: '', text: '' });
    try {
      const res = await fetch('/api/subject-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          teacherName: item.teacherName,
          subject: item.subject,
          allowedClasses: item.allowedClasses,
          active: !item.active,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not update status.');
      setPins(body.pins || []);
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const resetTeacherPin = async (item) => {
    const nextPin = window.prompt(
      `Enter new PIN (4+ characters) for ${item.subject}${item.teacherName ? ` — ${item.teacherName}` : ''}:`
    );
    if (nextPin === null) return;
    if (nextPin.trim().length < 4) {
      alert('PIN must be at least 4 characters.');
      return;
    }
    try {
      const res = await fetch('/api/subject-pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          teacherName: item.teacherName,
          subject: item.subject,
          allowedClasses: item.allowedClasses,
          pin: nextPin.trim(),
          active: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not reset PIN.');
      setPins(body.pins || []);
      setNotice({ type: 'ok', text: `Updated PIN for ${item.subject}.` });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const removePin = async (item) => {
    if (!confirm(`Delete ${item.subject} PIN${item.teacherName ? ` for ${item.teacherName}` : ''}?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/subject-pins?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not delete PIN.');
      setPins(body.pins || []);
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const copyLink = async (item) => {
    const url = `${window.location.origin}/portal?mode=subject&subject=${encodeURIComponent(item.subject)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      window.prompt('Copy this Subject Teacher login link:', url);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <p className="note">
        Create separate <b>Subject Teacher PINs</b> so any subject teacher (e.g. <b>Urdu</b>, <b>English</b>, <b>Mathematics</b>) can sign in on <code>/portal</code> under <b>Subject Teacher</b> and enter marks <b>only for their subject</b> across all classes taking that subject — without accessing other subjects or office records.
      </p>

      <form
        onSubmit={createPin}
        style={{
          display: 'grid',
          gap: 12,
          maxWidth: 680,
          background: '#fff',
          padding: 18,
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(20,40,90,.08)',
          borderTop: '4px solid #01411c',
        }}
      >
        <b style={{ fontSize: 15, color: '#0b2447' }}>Assign a Subject Teacher PIN</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Subject</span>
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              {ALL_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s} ({classesForSubject(s).length} classes)
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Teacher name (optional)</span>
            <input
              list="gbhs-teacher-names"
              placeholder="e.g. Muhammad Aslam"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
            />
            <datalist id="gbhs-teacher-names">
              {teachers
                .filter((t) => t.name)
                .map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
            </datalist>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Subject PIN (4+ digits/chars)</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={4}
              maxLength={128}
              placeholder="Set teacher PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
          </label>
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#4a5570' }}>
            Classes allowed for {subject}:
          </span>
          <div className="row" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={'pill ' + (scopeMode === 'all' ? 'on' : '')}
              onClick={() => setScopeMode('all')}
            >
              All {subject} classes ({subjectClasses.join(', ')})
            </button>
            <button
              type="button"
              className={'pill ' + (scopeMode === 'custom' ? 'on' : '')}
              onClick={() => setScopeMode('custom')}
            >
              Choose specific classes
            </button>
          </div>
          {scopeMode === 'custom' && (
            <div className="pills" style={{ marginTop: 4, marginBottom: 0 }}>
              {subjectClasses.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={'pill ' + (selectedClasses.includes(c) ? 'on' : '')}
                  onClick={() => toggleClass(c)}
                >
                  {selectedClasses.includes(c) ? '✓ ' : ''}{c}
                </button>
              ))}
            </div>
          )}
        </div>

        {notice.text && (
          <div className={notice.type === 'ok' ? 'sync synced' : 'warn'} style={{ justifySelf: 'start' }}>
            {notice.type === 'ok' ? `✓ ${notice.text}` : `⚠ ${notice.text}`}
          </div>
        )}

        <div className="row" style={{ marginBottom: 0 }}>
          <button className="pri" type="submit" disabled={busy}>
            {busy ? 'Saving…' : `+ Assign ${subject} PIN`}
          </button>
          {onOpenSingleSubject && (
            <button type="button" onClick={() => onOpenSingleSubject(subject)}>
              Open {subject} marks sheet now
            </button>
          )}
        </div>
      </form>

      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Teacher</th>
              <th>Allowed classes</th>
              <th className="c">Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}>Loading Subject Teacher PINs…</td>
              </tr>
            ) : pins.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  No Subject Teacher PINs created yet. Assign one above (for example, <b>Urdu</b>) and share the link + PIN with that teacher.
                </td>
              </tr>
            ) : (
              pins.map((item) => (
                <tr key={item.id}>
                  <td><b>{item.subject}</b></td>
                  <td>{item.teacherName || '—'}</td>
                  <td>
                    {item.allowedClasses === '*'
                      ? `All ${item.resolvedClasses.length} classes (${item.resolvedClasses.join(', ')})`
                      : item.resolvedClasses.join(', ')}
                  </td>
                  <td className="c">
                    <span className={'chip ' + (item.active ? 'pass' : 'inc')}>
                      {item.active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ marginBottom: 0 }}>
                      <button type="button" onClick={() => copyLink(item)}>
                        {copiedId === item.id ? '✓ Link copied' : 'Copy teacher link'}
                      </button>
                      <button type="button" onClick={() => resetTeacherPin(item)}>
                        Change PIN
                      </button>
                      <button type="button" onClick={() => toggleActive(item)}>
                        {item.active ? 'Pause' : 'Activate'}
                      </button>
                      <button type="button" className="del" onClick={() => removePin(item)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
