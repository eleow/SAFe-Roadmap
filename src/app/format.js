// Text and colour helpers for display. PURE: no DOM, no browser globals.
// Nothing here depends on the user's locale or time zone, so the board looks the same on every machine.

var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

var HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Makes any text safe to place inside HTML content OR inside a quoted attribute.
// Every piece of user-entered text MUST go through this before it is put in a page.
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return HTML_ESCAPES[ch]; });
}

// A colour that is safe to put in a style attribute: exactly #rrggbb, otherwise a neutral grey.
// (Validated data only contains #rrggbb, but a style attribute is an injection point, so it is checked again.)
function safeColour(colour) {
  return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? colour.toLowerCase() : '#9aa5b1';
}

// Black or white text, whichever reads better on the given background colour.
function textColourOn(colour) {
  var n = parseInt(safeColour(colour).slice(1), 16);
  var r = n >> 16;
  var g = (n >> 8) & 255;
  var b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111111' : '#ffffff';
}

// "2026-10-05" -> "5 Oct". Returns '' for anything that is not a valid date, so drawing never fails on it.
function formatDay(iso) {
  if (!isValidIsoDate(iso)) return '';
  return +iso.slice(8, 10) + ' ' + MONTH_SHORT[+iso.slice(5, 7) - 1];
}

// "2026-10-05" -> "5 Oct 2026".
function formatDayYear(iso) {
  return isValidIsoDate(iso) ? formatDay(iso) + ' ' + iso.slice(0, 4) : '';
}

// Rounds a number for use in CSS so output stays short and stable (no 3.3333333333333335%).
function cssNumber(x) {
  var n = Math.round(Number(x) * 10000) / 10000;
  return String(isFinite(n) ? n : 0);
}
