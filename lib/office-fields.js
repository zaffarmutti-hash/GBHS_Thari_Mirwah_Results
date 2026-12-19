import { formatDateFigures, formatDobInWords, normalizeIsoDate } from './dob.js';

export const SEMIS = '415060805';
export const CURRENT_GR_CLASSES = ['VI', 'VII', 'VIII', 'IX', 'X'];
export const GR_ARCHIVE_CLASSES = ['Alumni', 'Archived'];
export const GR_STATUS_OPTIONS = ['Active', 'Left', 'Transferred', 'Struck off', 'Alumni', 'Archived'];

export function normalizeGrClass(value) {
  const text = String(value ?? '').trim().toUpperCase();
  if (text === 'ALUMNI') return 'Alumni';
  if (text === 'ARCHIVED') return 'Archived';
  if (/\b(XI|XII)\b/.test(text) || text.includes('XI') || text.includes('XII')) return 'Alumni';
  const match = text.match(/\b(VI|VII|VIII|IX|X)\b/);
  return match ? match[1] : '';
}

export const GR_COLUMNS = [
  { key: 'sr_no', label: 'S.No' },
  { key: 'gr_no', label: 'GR No' },
  { key: 'student_name', label: 'Name of student' },
  { key: 'father_name', label: "Father's name" },
  { key: 'cnic_bform', label: 'B-Form / CNIC' },
  { key: 'gender', label: 'Gender' },
  { key: 'religion', label: 'Religion' },
  { key: 'guardian_cnic', label: 'Guardian CNIC' },
  { key: 'caste', label: 'Caste' },
  { key: 'student_class', label: 'Class' },
  { key: 'class_section', label: 'Sec' },
  { key: 'dob', label: 'Date of birth' },
  { key: 'dob_words', label: 'Date of birth (in words)' },
  { key: 'contact_number', label: 'Contact' },
  { key: 'mother_tongue', label: 'Mother tongue' },
  { key: 'address', label: 'Residence' },
  { key: 'admission_date', label: 'Date of admission' },
  { key: 'last_school', label: 'Last school' },
  { key: 'leaving_date', label: 'Date of leaving' },
  { key: 'reason_leaving', label: 'Reason of leaving' },
  { key: 'status', label: 'Status' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'semis_code', label: 'SEMIS' },
];

export const TEACHER_COLUMNS = [
  { key: 'emp_no', label: 'Personal ID' },
  { key: 'name', label: 'Teacher name' },
  { key: 'father_name', label: "Father's name" },
  { key: 'cnic', label: 'CNIC' },
  { key: 'gender', label: 'Gender' },
  { key: 'designation', label: 'Designation' },
  { key: 'cadre', label: 'Cadre' },
  { key: 'bps', label: 'BPS' },
  { key: 'subject', label: 'Subject' },
  { key: 'qualification', label: 'Qualification' },
  { key: 'date_of_birth', label: 'Date of birth' },
  { key: 'joining_date', label: 'Date of joining' },
  { key: 'contact', label: 'Contact' },
  { key: 'status', label: 'Status' },
  { key: 'remarks', label: 'Remarks' },
];

export const GR_KEYS = GR_COLUMNS.map((c) => c.key);
export const TEACHER_KEYS = TEACHER_COLUMNS.map((c) => c.key);

export function blockName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
}

export function normalizeGrRow(row = {}) {
  const cleanDob = normalizeIsoDate(row.dob);
  const cleanClass = normalizeGrClass(row.student_class);
  return {
    ...row,
    gr_no: String(row.gr_no ?? '').trim(),
    student_name: blockName(row.student_name),
    father_name: blockName(row.father_name),
    student_class: cleanClass,
    dob: cleanDob,
    dob_words: formatDobInWords(cleanDob),
    admission_date: normalizeIsoDate(row.admission_date),
    leaving_date: normalizeIsoDate(row.leaving_date),
    status: cleanClass === 'Alumni' ? 'Alumni' : row.status || 'Active',
  };
}

export function formatGrCellValue(key, row = {}) {
  if (!row) return '';
  if (key === 'dob') return formatDateFigures(row.dob);
  if (key === 'dob_words') return formatDobInWords(row.dob) || row.dob_words || '';
  if (key === 'admission_date' || key === 'leaving_date') return formatDateFigures(row[key]);
  return row[key] ?? '';
}

export function blankGr(partial = {}) {
  const docstatus =
    partial.docstatus !== undefined && partial.docstatus !== '' ? Number(partial.docstatus) : 1;
  return {
    id: partial.id || `gr-${Date.now()}`,
    sr_no: Number(partial.sr_no) || 0,
    docstatus: Number.isFinite(docstatus) ? docstatus : 1,
    gr_no: '',
    student_name: '',
    father_name: '',
    cnic_bform: '',
    gender: 'Male',
    religion: 'Islam',
    guardian_cnic: '',
    semis_code: SEMIS,
    class_section: 'A',
    student_class: '',
    dob: '',
    dob_words: '',
    contact_number: '',
    mother_tongue: '',
    admission_date: '',
    leaving_date: '',
    status: 'Active',
    remarks: '',
    address: '',
    caste: '',
    last_school: '',
    reason_leaving: '',
    ...normalizeGrRow(partial),
  };
}

export function blankTeacher(partial = {}) {
  return {
    id: partial.id || `t-${Date.now()}`,
    sort_order: Number(partial.sort_order) || 0,
    emp_no: '',
    name: '',
    father_name: '',
    cnic: '',
    gender: 'Male',
    designation: '',
    cadre: '',
    bps: '',
    subject: '',
    qualification: '',
    date_of_birth: '',
    joining_date: '',
    contact: '',
    status: 'Active',
    remarks: '',
    ...partial,
  };
}

export function rowFromCsv(obj, kind, index) {
  if (kind === 'teacher') {
    const t = blankTeacher({
      id: obj.id || `t-imp-${index}-${Date.now()}`,
      sort_order: Number(obj.sort_order || obj.sr_no || index) || index,
    });
    TEACHER_KEYS.forEach((k) => {
      if (obj[k] !== undefined) t[k] = obj[k];
    });
    if (obj.student_name && !obj.name) t.name = obj.student_name;
    if (obj.name_of_teacher && !t.name) t.name = obj.name_of_teacher;
    if (obj.cnic_bform && !t.cnic) t.cnic = obj.cnic_bform;
    if (obj.dob && !t.date_of_birth) t.date_of_birth = obj.dob;
    if (obj.contact_number && !t.contact) t.contact = obj.contact_number;
    return t;
  }
  let g = blankGr({
    id: obj.id || `gr-imp-${obj.gr_no || index}-${Date.now()}`,
    sr_no: Number(obj.sr_no) || index + 1,
  });
  GR_KEYS.forEach((k) => {
    if (obj[k] !== undefined) g[k] = obj[k];
  });
  g = normalizeGrRow(g);
  g.student_name = blockName(g.student_name);
  g.father_name = blockName(g.father_name);
  if (!g.semis_code) g.semis_code = SEMIS;
  return g;
}
