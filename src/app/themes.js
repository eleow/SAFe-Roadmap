// Colour themes: the list of themes, which one to use, and how funding colours are adapted. PURE: no DOM, no storage.
// main.js applies the result to the page and saves the choice (key THEME_KEY, one per browser, never in the roadmap).
//
// ADDING A THEME takes two things, and tests fail if either is missing:
//   1. one entry in THEMES below ('light' is the base and has no CSS block of its own);
//   2. a `:root[data-theme="<id>"] { ... }` block in the THEME BLOCKS section at the end of styles.css.
// Everything else (the Theme picker, validation of a saved id, tinting) is driven by this list.
//
// tint (optional): how a funding colour is adapted so it sits well on this theme's surfaces. Hue is always kept, so
// two sources stay as different as they were; saturation and lightness are moved into the given ranges.
//   { sat: [min, max], light: [min, max] }, both 0..1. No tint means the stored colour is used as it is.

var THEME_KEY = 'safeRoadmap.theme';
var DEFAULT_LIGHT_THEME = 'light';
var DEFAULT_DARK_THEME = 'dark';

var THEMES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark', tint: { sat: [0.35, 0.85], light: [0.42, 0.66] } },
  { id: 'terminal', label: 'Terminal (Pip-Boy green)', tint: { sat: [0.6, 0.85], light: [0.26, 0.38] } },
  { id: 'vault', label: 'Vault-Tec (atomic-age)' }
];

function findTheme(id) {
  for (var i = 0; i < THEMES.length; i++) {
    if (THEMES[i].id === id) return THEMES[i];
  }
  return null;
}

// The theme to show: the saved one if it is still a known theme, otherwise Light or Dark following the system setting.
function resolveTheme(saved, systemPrefersDark) {
  if (typeof saved === 'string' && findTheme(saved)) return saved;
  return systemPrefersDark ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME;
}

function clamp(n, range) {
  return Math.min(range[1], Math.max(range[0], n));
}

function hexToHsl(hex) {
  var n = parseInt(hex.slice(1), 16);
  var r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
  if (max !== min) {
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h, s: s, l: l };
}

function hslToHex(c) {
  function f(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  var q = c.l < 0.5 ? c.l * (1 + c.s) : c.l + c.s - c.l * c.s;
  var p = 2 * c.l - q;
  var rgb = [f(p, q, c.h + 1 / 3), f(p, q, c.h), f(p, q, c.h - 1 / 3)];
  return '#' + rgb.map(function (v) {
    var x = Math.round(v * 255).toString(16);
    return x.length < 2 ? '0' + x : x;
  }).join('');
}

// A funding colour (#rrggbb) as it is drawn on the given theme. Greys (no saturation) stay grey.
function tintColour(themeId, colour) {
  var theme = findTheme(themeId);
  if (!theme || !theme.tint || !/^#[0-9a-f]{6}$/i.test(colour)) return colour;
  var c = hexToHsl(colour);
  return hslToHex({
    h: c.h,
    s: c.s === 0 ? 0 : clamp(c.s, theme.tint.sat),
    l: clamp(c.l, theme.tint.light)
  });
}
