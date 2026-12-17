import { subjectsFor, gradeOf } from './subjects.js';

export function examLimits(cfg) {
  const max = Math.min(100, Math.max(1, Math.floor(Number(cfg?.max)) || 100));
  const passPct = Number(cfg?.pass) || 33;
  const passMark = Math.ceil((max * passPct) / 100);
  return { max, passPct, passMark };
}

export function remarkOf(r) {
  if (r.result === 'INCOMPLETE') return '';
  if (r.result === 'FAIL') return 'Needs improvement';
  if (r.grade === 'A-1') return 'Excellent';
  if (r.grade === 'A') return 'Very good';
  if (r.grade === 'B') return 'Good';
  if (r.grade === 'C') return 'Satisfactory';
  return 'Fair';
}

export function computeStudentResult(student, markMap, cls, cfg) {
  const subs = subjectsFor(cls);
  const { max, passMark } = examLimits(cfg);
  const m = markMap || {};
  let total = 0;
  let entered = 0;
  const fails = [];
  const papers = subs.map((sub) => {
    const v = m[sub];
    const missing = v === undefined || v === '';
    if (!missing) {
      entered += 1;
      const n = v === 'A' ? 0 : Number(v);
      total += n;
      if (n < passMark) fails.push(sub);
    }
    return { subject: sub, mark: missing ? '' : v, fail: !missing && (v === 'A' || Number(v) < passMark) };
  });
  const complete = entered === subs.length;
  const pct = (total / (subs.length * max)) * 100;
  const result = !complete ? 'INCOMPLETE' : fails.length ? 'FAIL' : 'PASS';
  const grade = complete ? (fails.length ? 'F' : gradeOf(pct)) : '-';
  const row = {
    ...student,
    cls,
    papers,
    total,
    maxTotal: subs.length * max,
    pct,
    grade,
    fails,
    result,
  };
  row.remark = remarkOf(row);
  return row;
}

export function applyClassRanks(rows) {
  const ranked = rows.filter((r) => r.result === 'PASS').sort((a, b) => b.total - a.total);
  ranked.forEach((r, i) => {
    r.rank = i > 0 && ranked[i - 1].total === r.total ? ranked[i - 1].rank : i + 1;
  });
  return rows;
}

export function classStats(rows) {
  const n = rows.length;
  const done = rows.filter((r) => r.result !== 'INCOMPLETE').length;
  const pass = rows.filter((r) => r.result === 'PASS').length;
  const fail = rows.filter((r) => r.result === 'FAIL').length;
  const top = rows.find((r) => r.rank === 1) || null;
  return { n, done, pass, fail, rate: done ? Math.round((pass / done) * 100) : 0, top };
}
