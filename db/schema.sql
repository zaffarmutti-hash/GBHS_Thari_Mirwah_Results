-- GBHS Result System & General Register schema for Neon Lakebase Postgres

CREATE TABLE IF NOT EXISTS app_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school TEXT NOT NULL DEFAULT 'Government Boys High School, Thari Mirwah',
  exam TEXT NOT NULL DEFAULT 'Mid Term Examination 2026-27',
  max_marks SMALLINT NOT NULL DEFAULT 100,
  pass_pct SMALLINT NOT NULL DEFAULT 33,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  class_name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  seat TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  father TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_class_order
  ON students (class_name, sort_order, id);

CREATE TABLE IF NOT EXISTS marks (
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  mark TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, subject)
);

CREATE TABLE IF NOT EXISTS inquiries (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  class_interest TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS general_register (
  id TEXT PRIMARY KEY,
  sr_no INTEGER NOT NULL DEFAULT 0,
  docstatus SMALLINT NOT NULL DEFAULT 1,
  gr_no TEXT NOT NULL DEFAULT '',
  student_name TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  cnic_bform TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT 'Male',
  religion TEXT NOT NULL DEFAULT 'Islam',
  guardian_cnic TEXT NOT NULL DEFAULT '',
  semis_code TEXT NOT NULL DEFAULT '415060805',
  class_section TEXT NOT NULL DEFAULT 'A',
  student_class TEXT NOT NULL DEFAULT '',
  dob TEXT NOT NULL DEFAULT '',
  contact_number TEXT NOT NULL DEFAULT '',
  mother_tongue TEXT NOT NULL DEFAULT '',
  admission_date TEXT NOT NULL DEFAULT '',
  leaving_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  remarks TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gr_no
  ON general_register (gr_no);

CREATE INDEX IF NOT EXISTS idx_gr_class
  ON general_register (student_class, class_section);

CREATE INDEX IF NOT EXISTS idx_gr_sr
  ON general_register (sr_no);

ALTER TABLE general_register ADD COLUMN IF NOT EXISTS leaving_date TEXT NOT NULL DEFAULT '';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS remarks TEXT NOT NULL DEFAULT '';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS caste TEXT NOT NULL DEFAULT '';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS last_school TEXT NOT NULL DEFAULT '';
ALTER TABLE general_register ADD COLUMN IF NOT EXISTS reason_leaving TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL DEFAULT 0,
  emp_no TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  cnic TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT 'Male',
  designation TEXT NOT NULL DEFAULT '',
  bps TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  qualification TEXT NOT NULL DEFAULT '',
  date_of_birth TEXT NOT NULL DEFAULT '',
  joining_date TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  remarks TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teachers_order
  ON teachers (sort_order, id);

CREATE TABLE IF NOT EXISTS staff_credentials (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  must_change BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subject_teacher_pins (
  id TEXT PRIMARY KEY,
  teacher_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  allowed_classes TEXT NOT NULL DEFAULT '*',
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_pins_subject
  ON subject_teacher_pins (subject, active);

CREATE TABLE IF NOT EXISTS subject_settings (
  subject TEXT PRIMARY KEY,
  max_marks SMALLINT NOT NULL DEFAULT 100,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_timetable (
  class_level TEXT NOT NULL,
  subject TEXT NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  exam_date TEXT NOT NULL DEFAULT '',
  exam_time TEXT NOT NULL DEFAULT '09:00 AM - 12:00 PM',
  room TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_level, subject)
);

CREATE TABLE IF NOT EXISTS exam_attendance (
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'P' CHECK (status IN ('P', 'A')),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned_by TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT 'qr',
  PRIMARY KEY (student_id, subject)
);

CREATE INDEX IF NOT EXISTS idx_exam_attendance_subject
  ON exam_attendance (subject, status);
