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

// Screen luminance of a #rrggbb colour for APCA (0 black .. 1 white). APCA uses a plain 2.4 power curve,
// not the sRGB curve of the older WCAG formula, and different channel weights.
function apcaLuminance(colour) {
  var n = parseInt(safeColour(colour).slice(1), 16);
  function channel(v) { return Math.pow(v / 255, 2.4); }
  return 0.2126729 * channel(n >> 16) + 0.7151522 * channel((n >> 8) & 255) + 0.072175 * channel(n & 255);
}

// APCA lightness contrast (Lc) of text on a background, from about -108 to +106. Positive means dark text on a
// light background, negative light text on a dark one; the SIZE is what matters (0 = unreadable, 60 is a common
// target for body text, 75 for small text). Algorithm: APCA-W3 0.0.98G-4g (the Silver/WCAG 3 candidate method),
// without the optional polarity-specific font-size tables.
function apcaContrast(textColour, backgroundColour) {
  var yText = apcaLuminance(textColour);
  var yBack = apcaLuminance(backgroundColour);
  var blackThreshold = 0.022;
  var blackClamp = 1.414;
  if (yText < blackThreshold) yText += Math.pow(blackThreshold - yText, blackClamp); // soft clamp near black
  if (yBack < blackThreshold) yBack += Math.pow(blackThreshold - yBack, blackClamp);
  if (Math.abs(yBack - yText) < 0.0005) return 0;
  var out;
  if (yBack > yText) { // dark text on a light background
    var dark = (Math.pow(yBack, 0.56) - Math.pow(yText, 0.57)) * 1.14;
    out = dark < 0.1 ? 0 : dark - 0.027;
  } else {             // light text on a dark background
    var light = (Math.pow(yBack, 0.65) - Math.pow(yText, 0.62)) * 1.14;
    out = light > -0.1 ? 0 : light + 0.027;
  }
  return out * 100;
}

var TEXT_DARK = '#111111';
var TEXT_LIGHT = '#ffffff';

// The text colour (near-black or white) that APCA scores as more readable on the given background.
// It models how text actually looks, so it prefers white on saturated mid-tones such as green, orange and blue,
// where the older WCAG 2 ratio favoured black. Decided 22 December 2026: no separate WCAG 2 minimum is applied.
// For every possible colour the better of the two scores at least Lc 54 (checked in the format tests); the
// weakest spots are saturated mid-tones such as #00ba6f, where neither black nor white is ideal.
function textColourOn(colour) {
  return Math.abs(apcaContrast(TEXT_DARK, colour)) > Math.abs(apcaContrast(TEXT_LIGHT, colour)) ? TEXT_DARK : TEXT_LIGHT;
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
