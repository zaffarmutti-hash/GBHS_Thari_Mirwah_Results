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
