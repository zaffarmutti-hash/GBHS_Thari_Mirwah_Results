import { subjectsFor, gradeOf } from './subjects.js';

/** Pass threshold is always 33% of total marks for every subject. */
export const PASS_PCT = 33;

export const TOTAL_MARK_PRESETS = [25, 40, 50, 75, 100];

export function clampTotalMarks(raw) {
  return Math.min(100, Math.max(1, Math.floor(Number(raw)) || 100));
}

export function passMarkOf(totalMarks) {
  return Math.ceil((clampTotalMarks(totalMarks) * PASS_PCT) / 100);
}

export function examLimits(cfg) {
  const max = clampTotalMarks(cfg?.max);
  const passPct = PASS_PCT;
  const passMark = passMarkOf(max);
  return { max, passPct, passMark };
}

/** Natural ascending compare for GR / seat numbers (e.g. 2 before 10). */
export function compareGrNo(a, b) {
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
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

export function computeStudentResult(student, markMap, cls, cfg, subjectMaxMap) {
  const subs = subjectsFor(cls);
  const defaultMax = examLimits(cfg).max;
  const m = markMap || {};
  let total = 0;
  let entered = 0;
  let maxTotal = 0;
  const fails = [];
  const papers = subs.map((sub) => {
    const max = clampTotalMarks(subjectMaxMap?.[sub] ?? defaultMax);
    const passMark = passMarkOf(max);
    maxTotal += max;
    const v = m[sub];
    const missing = v === undefined || v === '';
    if (!missing) {
      entered += 1;
      const n = v === 'A' ? 0 : Number(v);
      total += n;
      if (n < passMark) fails.push(sub);
    }
    return {
      subject: sub,
      mark: missing ? '' : v,
      max,
      passMark,
      fail: !missing && (v === 'A' || Number(v) < passMark),
    };
  });
  const complete = entered === subs.length;
  const pct = maxTotal ? (total / maxTotal) * 100 : 0;
  const result = !complete ? 'INCOMPLETE' : fails.length ? 'FAIL' : 'PASS';
  const grade = complete ? (fails.length ? 'F' : gradeOf(pct)) : '-';
  const row = {
    ...student,
    cls,
    papers,
    total,
    maxTotal,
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
