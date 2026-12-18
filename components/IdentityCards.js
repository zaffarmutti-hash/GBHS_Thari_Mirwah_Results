'use client';

import { useMemo, useState } from 'react';

export default function IdentityCards({ register, teachers, onPrint }) {
  const classes = useMemo(() => {
    const set = new Set(register.map((r) => r.student_class).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [register]);
  const [klass, setKlass] = useState('all');
  const [kind, setKind] = useState('students');
  const students = useMemo(
    () => register.filter((r) => (r.status || 'Active') === 'Active' && (klass === 'all' || r.student_class === klass)),
    [register, klass]
  );
  const staff = teachers.filter((t) => (t.status || 'Active') === 'Active');

  return (
    <>
      <p className="note">Print school identity cards (CR-80 layout, 8 per A4 page) from the General Register or the teachers’ register. Result cards remain under Print.</p>
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="students">Student cards</option>
          <option value="teachers">Teacher / staff cards</option>
        </select>
        {kind === 'students' && (
          <select value={klass} onChange={(e) => setKlass(e.target.value)}>
            {classes.map((c) => <option key={c} value={c}>{c === 'all' ? 'All classes' : c}</option>)}
          </select>
        )}
        <button
          className="pri"
          disabled={!(kind === 'students' ? students.length : staff.length)}
          onClick={() => onPrint(kind === 'students' ? 'id-students' : 'id-teachers', kind === 'students' ? students : staff)}
        >
          Print {kind === 'students' ? `${students.length} student` : `${staff.length} staff`} cards
        </button>
      </div>
      <div className="card-preview">
        {(kind === 'students' ? students.slice(0, 4) : staff.slice(0, 4)).map((r) => (
          <div className="id-preview" key={r.id}>
            <div className="id-preview-top">GBHS Thari Mirwah</div>
            <div className="id-preview-body">
              <div className="id-photo">Photo</div>
              <div>
                <b>{r.student_name || r.name || '—'}</b>
                <div>{r.father_name ? `S/O ${r.father_name}` : r.designation || ''}</div>
                <div>{r.gr_no ? `GR ${r.gr_no}` : r.emp_no || ''}</div>
                <div>{r.student_class || r.subject || ''}</div>
              </div>
            </div>
          </div>
        ))}
        {(kind === 'students' ? students : staff).length === 0 && (
          <p>No active records to print. Fill the General Register or teachers list first.</p>
        )}
      </div>
    </>
  );
}
