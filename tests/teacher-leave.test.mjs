import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLeave, isLeaveDate, leaveCountsByTeacher, monthlyLeaveConflict } from '../lib/teacher-leave.js';

const leave = (date, type = 'CL', teacherId = 't1') => ({ date, type, teacherId, periods: [], note: '' });

test('roster balances count leave dates by type and teacher, independently of missed periods', () => {
  const dates = [
    { ...leave('2027-12-01'), periods: [{ number: 1 }, { number: 2 }] },
    leave('2027-12-02', 'EL'), leave('2027-12-03', 'ML'), leave('2027-12-01', 'ML', 't2'),
  ];
  assert.deepEqual([...leaveCountsByTeacher(dates)], [
    ['t1', { CL: 1, EL: 1, ML: 1 }], ['t2', { CL: 0, EL: 0, ML: 1 }],
  ]);
});

test('only casual dates for the same teacher and calendar month use the allowance', () => {
  const entries = [leave('2027-12-01'), leave('2027-12-31')];
  assert.match(monthlyLeaveConflict(leave('2027-12-20'), entries), /Both casual/);
  for (const request of [leave('2027-12-20', 'ML'), leave('2027-12-20', 'EL'), leave('2028-01-01'), leave('2027-12-20', 'CL', 't2')]) {
    assert.equal(monthlyLeaveConflict(request, entries), '');
  }
  assert.equal(monthlyLeaveConflict(leave('2027-12-20'), [...entries, leave('2027-12-02', 'ML')], entries[0]), '');
  assert.match(monthlyLeaveConflict(leave('2027-12-31', 'EL'), entries, entries[0]), /already exists/);
});

test('calendar dates include leap days and exclude rollover dates', () => {
  assert.equal(isLeaveDate('2028-02-29'), true);
  for (const date of ['2027-02-29', '2028-02-30', '2028-00-01', '2028-2-1', '0000-01-01']) {
    assert.equal(isLeaveDate(date), false);
  }
});

test('each missed period is unique and must specify a subject offered in its class', () => {
  const entry = leave('2028-02-29');
  const lesson = { number: 1, cls: 'VI-A', subject: 'English', duty: 'lesson', paper: '' };
  const paper = { number: 3, cls: 'IX-A', subject: 'Physics', duty: 'paper', paper: 'Practical' };
  assert.equal(checkLeave(entry), '');
  assert.equal(checkLeave({ ...entry, periods: [lesson, paper] }), '');
  for (const periods of [[lesson, lesson], [{ ...paper, cls: 'VI-A' }], [{ ...paper, number: 1.5 }], [null]]) {
    assert.ok(checkLeave({ ...entry, periods }));
  }
});
