import { CLASSES, subjectsFor } from './subjects.js';

export const LEAVE_TYPES = { CL: 'Casual leave', EL: 'Earned leave', ML: 'Medical leave' };
export const CASUAL_LIMIT = 2;

export function leaveCountsByTeacher(entries) {
  const counts = new Map();
  for (const { teacherId, type } of entries) {
    if (!counts.has(teacherId)) counts.set(teacherId, { CL: 0, EL: 0, ML: 0 });
    counts.get(teacherId)[type]++;
  }
  return counts;
}

export function isLeaveMonth(value) {
  return typeof value === 'string' && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isLeaveDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || !isLeaveMonth(value.slice(0, 7))) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function checkLeave(entry) {
  if (!entry || typeof entry.teacherId !== 'string' || !entry.teacherId.trim()) return 'Choose a teacher.';
  if (!isLeaveDate(entry.date)) return 'Enter a valid leave date.';
  if (typeof entry.type !== 'string' || !Object.hasOwn(LEAVE_TYPES, entry.type)) return 'Choose a leave type.';
  if (typeof entry.note !== 'string' || entry.note.length > 500) return 'Keep the note within 500 characters.';
  if (!Array.isArray(entry.periods)) return 'Enter the affected periods as a list.';
  const numbers = new Set();
  for (const period of entry.periods) {
    if (!Number.isSafeInteger(period?.number) || period.number < 1) return 'Enter a positive whole number for each period.';
    if (numbers.has(period.number)) return 'Each period can appear only once on a leave date.';
    numbers.add(period.number);
    if (!CLASSES.includes(period.cls) || !subjectsFor(period.cls).includes(period.subject)) return 'Choose a class and one of its subjects for every period.';
    if (!['lesson', 'paper'].includes(period.duty)) return 'Choose a lesson or an exam paper for each period.';
    if (typeof period.paper !== 'string' || period.paper.length > 100 || (period.duty === 'lesson' && period.paper)) return 'Use a paper title of up to 100 characters for exam duties only.';
  }
  return '';
}

export function monthlyLeaveConflict(entry, entries, original) {
  const others = entries.filter((row) =>
    row.teacherId === entry.teacherId && row.date.slice(0, 7) === entry.date.slice(0, 7) &&
    !(original && row.date === original.date && row.teacherId === original.teacherId)
  );
  if (others.some((row) => row.date === entry.date)) return 'Leave already exists on this date. Edit the existing entry to change its periods.';
  if (entry.type === 'CL' && others.filter((row) => row.type === 'CL').length >= CASUAL_LIMIT) {
    return 'Both casual leave dates have been used for this month.';
  }
  return '';
}
