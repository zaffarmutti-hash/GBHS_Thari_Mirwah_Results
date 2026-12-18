import { CASUAL_LIMIT } from './teacher-leave.js';

const fields = `teacher_id AS "teacherId", to_char(leave_date, 'YYYY-MM-DD') AS date,
                leave_type AS type, periods, note, revision`;

export async function listLeave(sql, month) {
  return sql.query(
    `SELECT ${fields} FROM teacher_leaves
     WHERE leave_date >= $1::date AND leave_date < $1::date + INTERVAL '1 month'
     ORDER BY leave_date DESC, teacher_id`,
    [month + '-01']
  );
}

export function leaveError(message, status) {
  return Object.assign(new Error(message), { status });
}

export async function writeLeave(sql, entry, original) {
  // Serialize allocation by teacher. The next statement sees the preceding writer's commit.
  const slot = `CASE WHEN $3 = 'CL' THEN COALESCE((
    SELECT min(s) FROM generate_series(1, ${CASUAL_LIMIT}) AS s
    WHERE NOT EXISTS (
      SELECT 1 FROM teacher_leaves
      WHERE teacher_id = $1 AND month_start = ($2::date - (extract(day FROM $2::date)::int - 1))
        AND casual_slot = s AND revision IS DISTINCT FROM $6::uuid
    )
  ), 0) END`;
  const values = [entry.teacherId, entry.date, entry.type, JSON.stringify(entry.periods), entry.note.trim(), original?.revision ?? null];
  const query = original
    ? `UPDATE teacher_leaves SET leave_date = $2, leave_type = $3, periods = $4::jsonb,
         note = $5, casual_slot = ${slot}, revision = gen_random_uuid()
       WHERE teacher_id = $1 AND leave_date = $7::date AND revision = $6::uuid`
    : `INSERT INTO teacher_leaves (teacher_id, leave_date, leave_type, periods, note, casual_slot)
       SELECT id, $2::date, $3, $4::jsonb, $5, ${slot} FROM teachers WHERE id = $1`;
  if (original) values.push(original.date);
  const [teachers, saved] = await sql.transaction((txn) => [
    txn.query('SELECT id FROM teachers WHERE id = $1 FOR UPDATE', [entry.teacherId]),
    txn.query(query + ' RETURNING ' + fields, values),
  ], { isolationLevel: 'ReadCommitted' });
  if (!teachers.length) throw leaveError('Teacher record unavailable. Save the teacher in the staff register first.', 409);
  if (!saved.length) throw leaveError('This entry has changed. Reopen it from the updated register.', 409);
  return saved[0];
}

export async function removeLeave(sql, teacherId, original) {
  const removed = await sql.query(
    'DELETE FROM teacher_leaves WHERE teacher_id = $1 AND leave_date = $2::date AND revision = $3::uuid RETURNING revision',
    [teacherId, original.date, original.revision]
  );
  if (!removed.length) throw leaveError('This entry has changed. Reopen it from the updated register.', 409);
}
