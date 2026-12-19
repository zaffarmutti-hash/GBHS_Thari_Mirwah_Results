const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_INDEX_BY_NAME = new Map();
MONTHS_SHORT.forEach((m, i) => MONTH_INDEX_BY_NAME.set(m.toLowerCase(), i + 1));
MONTHS_LONG.forEach((m, i) => MONTH_INDEX_BY_NAME.set(m.toLowerCase(), i + 1));
MONTH_INDEX_BY_NAME.set('sept', 9);

const ORDINAL_DAYS = [
  '',
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth',
  'Eleventh',
  'Twelfth',
  'Thirteenth',
  'Fourteenth',
  'Fifteenth',
  'Sixteenth',
  'Seventeenth',
  'Eighteenth',
  'Nineteenth',
  'Twentieth',
  'Twenty-First',
  'Twenty-Second',
  'Twenty-Third',
  'Twenty-Fourth',
  'Twenty-Fifth',
  'Twenty-Sixth',
  'Twenty-Seventh',
  'Twenty-Eighth',
  'Twenty-Ninth',
  'Thirtieth',
  'Thirty-First',
];

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidYmd(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  return true;
}

/**
 * Parses ISO (YYYY-MM-DD), DD-MMM-YYYY (01-Jan-2012), DD/MM/YYYY, or DD-MM-YYYY
 * without timezone drift. Returns { year, month, day } or null.
 */
export function parseDateParts(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;

  // 1. ISO YYYY-MM-DD (or YYYY/MM/DD)
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    return isValidYmd(year, month, day) ? { year, month, day } : null;
  }

  // 2. DD-MMM-YYYY or DD MMM YYYY (e.g. 01-Jan-2012, 1 January 2012)
  m = s.match(/^(\d{1,2})[-/\s.,]+([A-Za-z]{3,9})[-/\s.,]+(\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTH_INDEX_BY_NAME.get(m[2].toLowerCase()) || 0;
    const year = Number(m[3]);
    return isValidYmd(year, month, day) ? { year, month, day } : null;
  }

  // 3. DD-MM-YYYY or DD/MM/YYYY (Pakistani / British day-first convention)
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    return isValidYmd(year, month, day) ? { year, month, day } : null;
  }

  return null;
}

function twoDigitWords(n) {
  if (n <= 0) return '';
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const rem = n % 10;
  return rem ? `${TENS[ten]}-${ONES[rem]}` : TENS[ten];
}

export function yearToWords(year) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1900 || y > 2100) return '';

  if (y >= 2000 && y <= 2099) {
    const rem = y - 2000;
    return rem === 0 ? 'Two Thousand' : `Two Thousand ${twoDigitWords(rem)}`;
  }

  if (y === 2100) {
    return 'Two Thousand One Hundred';
  }

  // 1900..1999 -> Nineteen Hundred [Ninety-Nine]
  const century = Math.floor(y / 100);
  const rem = y % 100;
  const head = `${twoDigitWords(century)} Hundred`;
  return rem === 0 ? head : `${head} ${twoDigitWords(rem)}`;
}

/**
 * Normalizes a date string to canonical ISO YYYY-MM-DD when parseable (so <input type="date"> works),
 * otherwise returns trimmed original text.
 */
export function normalizeIsoDate(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const parts = parseDateParts(s);
  if (!parts) return s;
  const mm = String(parts.month).padStart(2, '0');
  const dd = String(parts.day).padStart(2, '0');
  return `${parts.year}-${mm}-${dd}`;
}

/**
 * Formats a date in figures as DD-MMM-YYYY (e.g. 01-Jan-2012).
 */
export function formatDateFigures(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const parts = parseDateParts(s);
  if (!parts) return s;
  const dd = String(parts.day).padStart(2, '0');
  const mmm = MONTHS_SHORT[parts.month - 1];
  return `${dd}-${mmm}-${parts.year}`;
}

/**
 * Converts a date of birth into official register words, e.g.:
 *   2012-01-01 -> "First January Two Thousand Twelve"
 */
export function formatDobInWords(raw) {
  const parts = parseDateParts(raw);
  if (!parts) return '';
  const dayWords = ORDINAL_DAYS[parts.day];
  const monthWords = MONTHS_LONG[parts.month - 1];
  const yrWords = yearToWords(parts.year);
  if (!dayWords || !monthWords || !yrWords) return '';
  return `${dayWords} ${monthWords} ${yrWords}`;
}
