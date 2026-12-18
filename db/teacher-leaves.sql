CREATE TABLE IF NOT EXISTS teacher_leaves (
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT,
  leave_date DATE NOT NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('CL', 'EL', 'ML')),
  month_start DATE GENERATED ALWAYS AS
    (leave_date - (EXTRACT(DAY FROM leave_date)::integer - 1)) STORED,
  casual_slot SMALLINT,
  periods JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(periods) = 'array'),
  note TEXT NOT NULL DEFAULT '',
  revision UUID NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY (leave_date, teacher_id),
  CONSTRAINT teacher_leave_allowance CHECK (
    (leave_type = 'CL' AND casual_slot IS NOT NULL AND casual_slot IN (1, 2))
    OR (leave_type <> 'CL' AND casual_slot IS NULL)
  ),
  UNIQUE (teacher_id, month_start, casual_slot)
);
