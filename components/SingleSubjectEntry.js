'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { subjectLimits } from '../lib/subjects';

export default function SingleSubjectEntry({
  subject,
  allowedClasses,
  students,
  getMark,
  onSaveMark,
  max,
  passMark,
  passPct = 33,
  onPrintAwardList,
  teacherName = '',
  pdfBusy = false,
}) {
  const [classFilter, setClassFilter] = useState('all');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [warn, setWarn] = useState('');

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

  const limitsOf = useCallback(
    (clsName) => subjectLimits(clsName, subject, { max, pass: passPct }),
    [subject, max, passPct]
  );

  const activeLimits = useMemo(() => {
    if (classFilter !== 'all') return limitsOf(classFilter);
    const list = allowedClasses.map((c) => limitsOf(c));
    const first = list[0] || { max, passMark, passPct };
    const same = list.every((l) => l.max === first.max && l.passMark === first.passMark);
    return same ? first : null;
  }, [allowedClasses, classFilter, limitsOf, max, passMark, passPct]);

  const stats = useMemo(() => {
    let entered = 0;
    let pass = 0;
    let fail = 0;
    for (const s of classScoped) {
      const v = getMark(s);
      if (v === '' || v === undefined) continue;
      entered += 1;
      const lim = limitsOf(s.cls);
      if (v === 'A' || Number(v) < lim.passMark) fail += 1;
      else pass += 1;
    }
    const rate = entered ? Math.round((pass / entered) * 100) : 0;
    return { total: classScoped.length, entered, pass, fail, rate };
  }, [classScoped, getMark, limitsOf]);

  const visibleRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return classScoped.filter((s) => {
      const v = getMark(s);
      const isPending = v === '' || v === undefined;
      const lim = limitsOf(s.cls);
      const isBad = !isPending && (v === 'A' || Number(v) < lim.passMark);
      if (statusFilter === 'pending' && !isPending) return false;
      if (statusFilter === 'fail' && !isBad) return false;
      if (statusFilter === 'pass' && (isPending || isBad)) return false;
      if (!needle) return true;
      return [s.cls, s.seat, s.name, s.father].join(' ').toLowerCase().includes(needle);
    });
  }, [classScoped, getMark, limitsOf, q, statusFilter]);

  const focusRow = (idx) => {
    const el = document.querySelector(`[data-sub-r="${idx}"]`);
    if (el) {
      el.focus();
      return true;
    }
    return false;
  };

  const handleInput = (stu, raw, ri) => {
    const { max: stuMax } = limitsOf(stu.cls);
    const digitLimit = stuMax >= 100 ? 2 : String(stuMax).length;
    const t = raw.trim().toUpperCase();
    let v = '';
    let jump = false;
    if (t.includes('A')) {
      v = 'A';
      jump = true;
    } else {
      const digits = t.replace(/\D/g, '');
      if (digits.length >= 2 && /^0+$/.test(digits)) {
        v = String(stuMax);
        jump = true;
      } else {
        v = digits.replace(/^0+(?=\d)/, '');
        if (v !== '' && Number(v) > stuMax) {
          v = String(stuMax);
          jump = true;
          setWarn(`${subject} (${stu.cls}) marks cannot be more than ${stuMax}`);
          setTimeout(() => setWarn(''), 2200);
        } else if (v !== '' && (digits.length >= digitLimit || Number(v) * 10 > stuMax)) {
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
          placeholder="Search seat no, student, father…"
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
            disabled={pdfBusy || !visibleRows.length}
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
        <b>{subject}</b>{' '}
        {activeLimits ? (
          <>marks <b>0 – {activeLimits.max}</b> · Pass mark: <b>{activeLimits.passMark}</b></>
        ) : (
          <>marks <b>0 – {max}</b> (Pass <b>{passMark}</b>) · <b>Class IX/X: 0 – 75</b> (Pass <b>17</b>)</>
        )}
        {' '}· <b>2 digits auto-jump</b> to next student across classes · <kbd>00</kbd> = full marks · <kbd>A</kbd> = absent · single digit (0-9): press <kbd>Enter</kbd> · ↑ ↓ move
        {warn && <span className="warn">⚠ {warn}</span>}
      </div>

      <div className="scroll" style={{ maxHeight: '66vh' }}>
        <table className="grid">
          <thead>
            <tr>
              <th className="c">#</th>
              <th>Class</th>
              <th>Seat No.</th>
              <th>Name of student</th>
              <th>Father&apos;s name</th>
              <th className="c">{subject}{activeLimits ? ` / ${activeLimits.max}` : ''}</th>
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
                const lim = limitsOf(stu.cls);
                const bad = !pending && (v === 'A' || Number(v) < lim.passMark);
                return (
                  <tr key={stu.id} className={bad ? 'rf' : ''}>
                    <td className="c">{ri + 1}</td>
                    <td><b>{stu.cls}</b></td>
                    <td>{stu.seat}</td>
                    <td className="nm">{stu.name}</td>
                    <td>{stu.father}</td>
                    <td className="c">
                      <input
                        className={'m ' + (pending ? '' : bad ? 'bad' : 'ok')}
                        data-sub-r={ri}
                        value={v}
                        inputMode="numeric"
                        maxLength={3}
                        placeholder={`/${lim.max}`}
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
