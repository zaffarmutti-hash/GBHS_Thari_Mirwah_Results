export const CLASSES = ['VI-A','VI-B','VII-A','VII-B','VIII-A','VIII-B','IX-A','IX-B','IX-C','X-A','X-B'];
const JUNIOR = ['English','Mathematics','Urdu','Sindhi','General Science','Agriculture','Social Studies','Computer','Islamiat','Arabic'];
const CORE = ['English','Physics','Mathematics','Biology','Chemistry'];
export function subjectsFor(cls) {
  const lv = String(cls || '').split('-')[0];
  if (lv === 'IX') return [...CORE, 'Sindhi', 'Islamiat'];       // Sindhi & Islamiat: IX only
  if (lv === 'X') return [...CORE, 'Urdu', 'Pak Study'];         // Urdu & Pak Study: X only
  return JUNIOR;                                                 // VI - VIII
}
export const ALL_SUBJECTS = Array.from(
  new Set(CLASSES.flatMap((c) => subjectsFor(c)))
);
export function classesForSubject(subject) {
  return CLASSES.filter((c) => subjectsFor(c).includes(subject));
}
export function examLimits(cfg) {
  const max = Math.min(100, Math.max(1, Math.floor(Number(cfg?.max)) || 100));
  const passPct = Number(cfg?.pass) || 33;
  const passMark = Math.ceil((max * passPct) / 100);
  return { max, passPct, passMark };
}
export function subjectLimits(cls, subject, cfg) {
  const lv = String(cls || '').split('-')[0].toUpperCase();
  if ((lv === 'IX' || lv === 'X') && String(subject || '').trim() === 'Urdu') {
    return { max: 75, passMark: 17, passPct: Math.round((17 / 75) * 100) };
  }
  return examLimits(cfg);
}
export function gradeOf(p) {
  return p >= 80 ? 'A-1' : p >= 70 ? 'A' : p >= 60 ? 'B' : p >= 50 ? 'C' : p >= 40 ? 'D' : p >= 33 ? 'E' : 'F';
}
