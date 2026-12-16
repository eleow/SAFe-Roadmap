// Date helpers. PURE: no DOM, no browser globals.
//
// Dates are ISO strings ("YYYY-MM-DD"). All arithmetic uses UTC "day numbers" (whole days since
// 1970-01-01) so time zones and daylight saving can never shift a date. Never use local Date maths.

var DAY_MS = 86400000;

// True only for a real calendar date written exactly as YYYY-MM-DD (rejects 2027-02-30, "2027-1-5", etc.).
function isValidIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  var t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// "2027-02-01" -> whole days since 1970-01-01. Throws on an invalid date so bad data is never silently used.
function dayNumber(iso) {
  if (!isValidIsoDate(iso)) throw new Error('Invalid date: ' + iso);
  return Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY_MS);
}

// Inverse of dayNumber.
function isoFromDay(n) {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

// Whole days from a to b (b - a), both ISO strings.
function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a);
}

// ISO date n days after (or before, if negative) the given ISO date.
function addDays(iso, n) {
  return isoFromDay(dayNumber(iso) + n);
}
