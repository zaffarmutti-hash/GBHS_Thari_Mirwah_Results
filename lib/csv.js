export function toCsv(rows, columns) {
  const head = columns.map((c) => csvCell(c.label || c.key)).join(',');
  const body = rows
    .map((row) => columns.map((c) => csvCell(row[c.key] ?? '')).join(','))
    .join('\n');
  return `${head}\n${body}`;
}

export function downloadCsv(filename, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let i = 0;
  let quoted = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      row.push(cell);
      cell = '';
      i += 1;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((v) => String(v).trim() !== '')) rows.push(row);
      row = [];
      i += 1;
      continue;
    }
    cell += ch;
    i += 1;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    if (row.some((v) => String(v).trim() !== '')) rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => normalizeHeader(h));
  return rows.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = String(vals[idx] ?? '').trim();
    });
    return obj;
  });
}

function csvCell(value) {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function normalizeHeader(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_');
  const aliases = {
    s_no: 'sr_no',
    sr: 'sr_no',
    serial: 'sr_no',
    serial_no: 'sr_no',
    gr: 'gr_no',
    grno: 'gr_no',
    admission_no: 'gr_no',
    name: 'student_name',
    name_of_student: 'student_name',
    student: 'student_name',
    father: 'father_name',
    fathers_name: 'father_name',
    father_name: 'father_name',
    b_form: 'cnic_bform',
    bform: 'cnic_bform',
    cnic: 'cnic_bform',
    cnic_b_form: 'cnic_bform',
    b_form_cnic: 'cnic_bform',
    section: 'class_section',
    class: 'student_class',
    class_name: 'student_class',
    date_of_birth: 'dob',
    date_of_birth_figures: 'dob',
    dob_figures: 'dob',
    birth: 'dob',
    date_of_birth_in_words: 'dob_words',
    date_of_birth_inwords: 'dob_words',
    dob_in_words: 'dob_words',
    phone: 'contact_number',
    contact: 'contact_number',
    mobile: 'contact_number',
    language: 'mother_tongue',
    date_of_admission: 'admission_date',
    date_of_leaving: 'leaving_date',
    last_institution: 'last_school',
    reason: 'reason_leaving',
    employee_no: 'emp_no',
    personnel_no: 'emp_no',
    personal_no: 'emp_no',
    personal_id: 'emp_no',
    teacher_name: 'name',
    staff_name: 'name',
    teacher_cnic: 'cnic',
    scale: 'bps',
    post: 'designation',
    joining: 'joining_date',
    date_of_joining: 'joining_date',
    contact_no: 'contact',
    seat: 'seat',
    seat_no: 'seat',
    cls: 'class_name',
    class_section: 'class_section',
  };
  return aliases[key] || key;
}
