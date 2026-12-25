'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { M, sample } = require('../helpers/fixtures');

const APP = path.resolve(__dirname, '..', '..', 'src', 'app');

test('every theme has an id, a label and (except Light) a CSS block, so a new theme cannot be half added', () => {
  const css = fs.readFileSync(path.join(APP, 'styles.css'), 'utf8');
  const ids = M.THEMES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'theme ids are unique');
  assert.equal(ids[0], 'light', 'Light is first and is the base');
  for (const t of M.THEMES) {
    assert.match(t.id, /^[a-z0-9-]{1,30}$/, 'id is safe to use as an attribute value');
    assert.ok(t.label && t.label.length > 0);
    if (t.id !== 'light') assert.ok(css.includes(`:root[data-theme="${t.id}"]`), `styles.css has a block for ${t.id}`);
  }
  assert.ok(ids.includes(M.DEFAULT_LIGHT_THEME) && ids.includes(M.DEFAULT_DARK_THEME));
});

test('resolveTheme uses a saved known theme, otherwise follows the system setting', () => {
  assert.equal(M.resolveTheme('terminal', false), 'terminal');
  assert.equal(M.resolveTheme('atomic', true), 'atomic');
  assert.equal(M.resolveTheme(null, false), 'light');
  assert.equal(M.resolveTheme(null, true), 'dark');
  assert.equal(M.resolveTheme('no-such-theme', true), 'dark');
  assert.equal(M.resolveTheme('', false), 'light');
  assert.equal(M.resolveTheme(undefined, false), 'light');
  assert.equal(M.resolveTheme({ id: 'dark' }, false), 'light');
});

test('the storage key is global, not tied to a roadmap file', () => {
  assert.equal(M.THEME_KEY, 'safeRoadmap.theme');
  assert.ok(!/:/.test(M.THEME_KEY));
});

test('tintColour keeps hue, moves lightness into the theme range, and leaves Light alone', () => {
  assert.equal(M.tintColour('light', '#2f6fd0'), '#2f6fd0');
  assert.equal(M.tintColour('atomic', '#2f6fd0'), '#2f6fd0');
  assert.equal(M.tintColour(undefined, '#2f6fd0'), '#2f6fd0');
  assert.equal(M.tintColour('no-such-theme', '#2f6fd0'), '#2f6fd0');
  assert.equal(M.tintColour('terminal', 'not a colour'), 'not a colour');
  const range = (id) => M.THEMES.find((t) => t.id === id).tint;
  for (const id of ['dark', 'terminal']) {
    for (const c of ['#ffffff', '#000000', '#2f6fd0', '#e8913a', '#8a5cc7', '#2a9d8f', '#c0392b', '#808080']) {
      const out = M.tintColour(id, c);
      assert.match(out, /^#[0-9a-f]{6}$/);
      const n = parseInt(out.slice(1), 16);
      const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
      assert.ok(l >= range(id).light[0] - 0.02 && l <= range(id).light[1] + 0.02, `${id} ${c} -> ${out} lightness ${l.toFixed(2)}`);
    }
  }
  // greys stay grey (no invented hue)
  const grey = M.tintColour('terminal', '#808080');
  assert.equal(grey.slice(1, 3), grey.slice(3, 5));
  assert.equal(grey.slice(3, 5), grey.slice(5, 7));
});

test('different funding colours stay different after tinting (sources remain tellable apart)', () => {
  for (const id of ['dark', 'terminal']) {
    const out = ['#2f6fd0', '#e8913a', '#8a5cc7', '#2a9d8f'].map((c) => M.tintColour(id, c));
    assert.equal(new Set(out).size, 4, `${id}: ${out.join(' ')}`);
  }
});

test('the board uses the tinted colour for bars and legend, and picks the text colour on it', () => {
  const data = sample();
  const plain = M.buildBoard(data, '3pi', 0, 6);
  const themed = M.buildBoard(data, '3pi', 0, 6, 'terminal');
  assert.ok(plain.features.items.length > 0);
  const f0 = plain.features.items[0];
  const f1 = themed.features.items.find((f) => f.id === f0.id);
  assert.equal(f1.colour, M.tintColour('terminal', f0.colour));
  assert.equal(f1.textColour, M.textColourOn(f1.colour));
  assert.equal(themed.legend.fundingSources[0].colour, M.tintColour('terminal', plain.legend.fundingSources[0].colour));
  // no theme given: exactly what it was before themes existed
  assert.deepEqual(M.buildBoard(data, '3pi', 0, 6, 'light'), plain);
});

test('text on every tinted funding colour keeps the APCA contrast the app promises (Lc 54)', () => {
  for (const id of ['dark', 'terminal']) {
    for (let h = 0; h < 360; h += 15) {
      for (const s of [0.2, 0.6, 1]) for (const l of [0.05, 0.5, 0.95]) {
        const hex = hsl(h, s, l);
        const bg = M.tintColour(id, hex);
        const text = M.textColourOn(bg);
        assert.ok(Math.abs(M.apcaContrast(text, bg)) >= 54, `${id} ${hex} -> ${bg} text ${text}`);
      }
    }
  }
});

function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
