-- GBHS Result System schema for Neon Lakebase Postgres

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
