'use client';

import { useEffect, useMemo, useState } from 'react';
import { TOTAL_MARK_PRESETS } from '../lib/results';

export default function SingleSubjectEntry({
  subject,
  allowedClasses,
  students,
  getMark,
  onSaveMark,
  max,
  passMark,
  onTotalMarksChange,
  totalMarksBusy = false,
  onPrintAwardList,
  teacherName = '',
  pdfBusy = false,
}) {
  const [classFilter, setClassFilter] = useState('all');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [warn, setWarn] = useState('');
  const [customTotal, setCustomTotal] = useState(String(max));

  useEffect(() => {
    setCustomTotal(String(max));
  }, [max]);

  useEffect(() => {
    if (classFilter !== 'all' && !allowedClasses.includes(classFilter)) {
      setClassFilter('all');
    }
  }, [allowedClasses, classFilter]);

  const classCounts = useMemo(() => {
    const map = {};
    for (const c of allowedClasses) map[c] = { total: 0, entered: 0 };
    for (const s of students) {
      if (!map[s.cls]) map[s.cls] = { total: 0, entered: 0 };
      map[s.cls].total += 1;
      const v = getMark(s);
      if (v !== '' && v !== undefined) map[s.cls].entered += 1;
    }
    return map;
  }, [allowedClasses, students, getMark]);

  const classScoped = useMemo(() => {
    if (classFilter === 'all') return students;
    return students.filter((s) => s.cls === classFilter);
  }, [students, classFilter]);

  const stats = useMemo(() => {
    let entered = 0;
    let pass = 0;
    let fail = 0;
    for (const s of classScoped) {
      const v = getMark(s);
      if (v === '' || v === undefined) continue;
      entered += 1;
      if (v === 'A' || Number(v) < passMark) fail += 1;
      else pass += 1;
    }
    const rate = entered ? Math.round((pass / entered) * 100) : 0;
    return { total: classScoped.length, entered, pass, fail, rate };
  }, [classScoped, getMark, passMark]);

  const visibleRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return classScoped.filter((s) => {
      const v = getMark(s);
      const isPending = v === '' || v === undefined;
      const isBad = !isPending && (v === 'A' || Number(v) < passMark);
      if (statusFilter === 'pending' && !isPending) return false;
      if (statusFilter === 'fail' && !isBad) return false;
      if (statusFilter === 'pass' && (isPending || isBad)) return false;
      if (!needle) return true;
      return [s.cls, s.seat, s.name, s.father].join(' ').toLowerCase().includes(needle);
    });
  }, [classScoped, getMark, passMark, q, statusFilter]);

  const digitLimit = max >= 100 ? 2 : String(max).length;

  const focusRow = (idx) => {
    const el = document.querySelector(`[data-sub-r="${idx}"]`);
    if (el) {
      el.focus();
      return true;
    }
    return false;
  };

  const handleInput = (stu, raw, ri) => {
    const t = raw.trim().toUpperCase();
    let v = '';
    let jump = false;
    if (t.includes('A')) {
      v = 'A';
      jump = true;
    } else {
      const digits = t.replace(/\D/g, '');
      if (digits.length >= 2 && /^0+$/.test(digits)) {
        v = String(max);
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
    onSaveMark(stu, v);
    if (jump) setTimeout(() => focusRow(ri + 1), 0);
  };

  const handleKeyDown = (e, ri) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusRow(ri + 1);
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusRow(ri - 1);
    }
  };

  const applyTotal = (value) => {
    if (!onTotalMarksChange) return;
    const n = Math.min(100, Math.max(1, Math.floor(Number(value)) || 0));
    if (!n) return;
    setCustomTotal(String(n));
    if (n !== max) onTotalMarksChange(n);
  };

  return (
    <>
      <div className="tiles">
        <div className="tile w">
          <span>Subject</span>
          <b className="sm" style={{ fontSize: 18 }}>{subject}</b>
        </div>
        <div className="tile">
          <span>Students</span>
          <b>{stats.total}</b>
        </div>
        <div className="tile">
          <span>Marks entered</span>
          <b>{stats.entered}<i>/{stats.total}</i></b>
        </div>
        <div className="tile g">
          <span>Passed</span>
          <b>{stats.pass}</b>
        </div>
        <div className="tile r">
          <span>Failed / Absent</span>
          <b>{stats.fail}</b>
        </div>
        <div className="tile">
          <span>Pass rate</span>
          <b>{stats.rate}%</b>
        </div>
      </div>

      <div className="marks-config">
        <div className="marks-config-main">
          <div>
            <span className="marks-config-label">Total marks</span>
            <div className="pills" style={{ marginBottom: 0 }}>
              {TOTAL_MARK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={'pill ' + (max === preset ? 'on' : '')}
                  disabled={!onTotalMarksChange || totalMarksBusy}
                  onClick={() => applyTotal(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <label className="marks-config-custom">
            <span className="marks-config-label">Custom (1–100)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={customTotal}
              disabled={!onTotalMarksChange || totalMarksBusy}
              onChange={(e) => setCustomTotal(e.target.value)}
              onBlur={() => applyTotal(customTotal)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyTotal(customTotal);
                }
              }}
            />
          </label>
          <div className="marks-config-pass">
            <span className="marks-config-label">Passing marks</span>
            <b>{passMark}</b>
            <small>Always 33% of total ({max})</small>
          </div>
        </div>
        <p className="marks-config-hint">
          Select the paper total for <b>{subject}</b>. Obtained marks are judged against a fixed
          pass of <b>33%</b> — currently <b>{passMark}/{max}</b>.
        </p>
      </div>

      {allowedClasses.length > 1 && (
        <div className="pills">
          <button
            type="button"
            className={'pill ' + (classFilter === 'all' ? 'on' : '')}
            onClick={() => setClassFilter('all')}
          >
            All {subject} classes ({students.length})
          </button>
          {allowedClasses.map((c) => {
            const info = classCounts[c] || { total: 0, entered: 0 };
            return (
              <button
                key={c}
                type="button"
                className={'pill ' + (classFilter === c ? 'on' : '')}
                onClick={() => setClassFilter(c)}
              >
                {c} ({info.entered}/{info.total})
              </button>
            );
          })}
        </div>
      )}

      <div className="row">
        <input
          placeholder="Search GR / seat no, student, father…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ minWidth: 230 }}
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All students ({classScoped.length})</option>
          <option value="pending">Pending marks only ({stats.total - stats.entered})</option>
          <option value="pass">Passed ({stats.pass})</option>
          <option value="fail">Failed / Absent ({stats.fail})</option>
        </select>
        {onPrintAwardList && (
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() =>
              onPrintAwardList(visibleRows, {
                subject,
                classLabel: classFilter === 'all' ? allowedClasses.join(', ') : classFilter,
                teacherName,
              })
            }
          >
            {pdfBusy ? 'Preparing PDF…' : `Download ${subject} award list (PDF)`}
          </button>
        )}
      </div>

      <div className="note">
        Students listed by <b>GR / seat ascending</b> · Marks <b>0 – {max}</b> · Pass:{' '}
        <b>{passMark}</b> (33%) · <b>2 digits auto-jump</b> · <kbd>00</kbd> = {max} · <kbd>A</kbd> =
        absent · ↑ ↓ move
        {warn && <span className="warn">⚠ {warn}</span>}
      </div>

      <div className="scroll" style={{ maxHeight: '66vh' }}>
        <table className="grid">
          <thead>
            <tr>
              <th className="c">#</th>
              <th>Class</th>
              <th>GR / Seat</th>
              <th>Name of student</th>
              <th>Father&apos;s name</th>
              <th className="c">{subject} / {max}</th>
              <th className="c">Status</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7}>No students match these filters.</td>
              </tr>
            ) : (
              visibleRows.map((stu, ri) => {
                const v = getMark(stu) ?? '';
                const pending = v === '';
                const bad = !pending && (v === 'A' || Number(v) < passMark);
                return (
                  <tr key={stu.id} className={bad ? 'rf' : ''}>
                    <td className="c">{ri + 1}</td>
                    <td><b>{stu.cls}</b></td>
                    <td><b>{stu.seat || '—'}</b></td>
                    <td className="nm">{stu.name}</td>
                    <td>{stu.father}</td>
                    <td className="c">
                      <input
                        className={'m ' + (pending ? '' : bad ? 'bad' : 'ok')}
                        data-sub-r={ri}
                        value={v}
                        inputMode="numeric"
                        maxLength={3}
                        onChange={(e) => handleInput(stu, e.target.value, ri)}
                        onKeyDown={(e) => handleKeyDown(e, ri)}
                        onFocus={(e) => e.target.select()}
                      />
                    </td>
                    <td className="c">
                      <span className={'chip ' + (pending ? 'inc' : bad ? 'failc' : 'pass')}>
                        {pending ? 'PENDING' : v === 'A' ? 'ABSENT' : bad ? 'FAIL' : 'PASS'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
