'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M } = require('../helpers/fixtures');

test('escapeHtml neutralises every character that can break out of HTML text or an attribute', () => {
  assert.equal(M.escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(M.escapeHtml('"onmouseover="x"'), '&quot;onmouseover=&quot;x&quot;');
  assert.equal(M.escapeHtml("'a'"), '&#39;a&#39;');
  assert.equal(M.escapeHtml('a & b'), 'a &amp; b');
  assert.equal(M.escapeHtml('&lt;'), '&amp;lt;'); // already-escaped text is escaped again, never trusted
  assert.equal(M.escapeHtml(null), '');
  assert.equal(M.escapeHtml(undefined), '');
  assert.equal(M.escapeHtml(0), '0');
  assert.equal(M.escapeHtml(['<b>']), '&lt;b&gt;');
});

test('escaped text contains none of the dangerous characters', () => {
  const nasty = '<>"\'& </script><img src=x onerror=1> "><svg/onload=1> \'-alert(1)-\'';
  assert.doesNotMatch(M.escapeHtml(nasty), /[<>"']/);
});

test('safeColour accepts only #rrggbb', () => {
  assert.equal(M.safeColour('#8E44AD'), '#8e44ad');
  for (const bad of ['red', '#fff', '#12345g', 'url(javascript:1)', '#123456;background:red', 'rgb(0,0,0)', '', null, undefined, 5, '#1234567']) {
    assert.equal(M.safeColour(bad), '#9aa5b1', String(bad));
  }
});

test('textColourOn picks the text colour APCA scores as more readable', () => {
  assert.equal(M.textColourOn('#f1c40f'), '#111111'); // yellow -> black text
  assert.equal(M.textColourOn('#8e44ad'), '#ffffff'); // violet -> white text
  assert.equal(M.textColourOn('#27ae60'), '#ffffff'); // green: white Lc 60, black Lc 49
  assert.equal(M.textColourOn('#e67e22'), '#ffffff'); // orange: white Lc 59, black Lc 49
  assert.equal(M.textColourOn('#2f80ed'), '#ffffff'); // blue: white Lc 71, black Lc 38
  assert.equal(M.textColourOn('#ffffff'), '#111111');
  assert.equal(M.textColourOn('#000000'), '#ffffff');
  assert.equal(M.textColourOn('not a colour'), '#ffffff'); // falls back to the mid grey #9aa5b1, which APCA gives white text
});

test('apcaContrast gives exactly what the official apca-w3 code gives (version 0.1.9, G-4g constants)', () => {
  // Every number below was produced by the official apca-w3 source (github.com/Myndex/apca-w3, src/apca-w3.js,
  // APCAcontrast + sRGBtoY). A sweep of 636,056 colours showed no difference at all, and no different text colour pick.
  const lc = (t, b) => Math.round(M.apcaContrast(t, b) * 100) / 100;
  assert.equal(lc('#000000', '#ffffff'), 106.04);
  assert.equal(lc('#ffffff', '#000000'), -107.88);
  assert.equal(lc('#888888', '#ffffff'), 63.06);
  assert.equal(lc('#ffffff', '#888888'), -68.54); // APCA is not symmetric, unlike the WCAG 2 ratio
  assert.equal(lc('#aaaaaa', '#ffffff'), 45.83);
  assert.equal(lc('#444444', '#ffffff'), 92.61);
  assert.equal(M.apcaContrast('#336699', '#336699'), 0);
});

test('APCA is not symmetric, so the same pair scores differently with text and background swapped', () => {
  assert.notEqual(Math.abs(M.apcaContrast('#888888', '#ffffff')), Math.abs(M.apcaContrast('#ffffff', '#888888')));
});

test('text on ANY funding colour scores at least APCA Lc 54', () => {
  let worst = 999;
  let at = '';
  for (let r = 0; r < 256; r += 5) {
    for (let g = 0; g < 256; g += 5) {
      for (let b = 0; b < 256; b += 5) {
        const c = '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
        const q = Math.abs(M.apcaContrast(M.textColourOn(c), c));
        if (q < worst) { worst = q; at = c; }
        assert.ok(q >= 54, `${c} with ${M.textColourOn(c)}: Lc ${q.toFixed(1)}`);
      }
    }
  }
  assert.ok(worst < 60, 'saturated mid-tones such as ' + at + ' are the weak spot, at Lc ' + worst.toFixed(1));
});

test('the default funding colours score well: at least Lc 59, and violet, blue and yellow at least 70', () => {
  const lc = (c) => Math.abs(M.apcaContrast(M.textColourOn(c), c));
  for (const c of ['#8e44ad', '#2f80ed', '#27ae60', '#f1c40f', '#e67e22']) assert.ok(lc(c) >= 59, `${c}: ${lc(c).toFixed(1)}`);
  for (const c of ['#8e44ad', '#2f80ed', '#f1c40f']) assert.ok(lc(c) >= 70, `${c}: ${lc(c).toFixed(1)}`);
});

test('formatDay and formatDayYear are locale-independent and tolerate bad input', () => {
  assert.equal(M.formatDay('2026-10-05'), '5 Oct');
  assert.equal(M.formatDay('2027-01-31'), '31 Jan');
  assert.equal(M.formatDayYear('2027-01-31'), '31 Jan 2027');
  for (const bad of ['', null, undefined, '2027-02-30', 'x', 5]) {
    assert.equal(M.formatDay(bad), '');
    assert.equal(M.formatDayYear(bad), '');
  }
});

test('cssNumber gives short stable numbers', () => {
  assert.equal(M.cssNumber(100 / 3), '33.3333');
  assert.equal(M.cssNumber(0), '0');
  assert.equal(M.cssNumber(12.5), '12.5');
  assert.equal(M.cssNumber(NaN), '0');
  assert.equal(M.cssNumber(Infinity), '0');
  assert.equal(M.cssNumber('7'), '7');
});

test('docs/text-colour-apca.svg shows what the app does now (regenerate with: node scripts/text-colour-image.js)', () => {
  const fs = require('fs');
  const { buildSvg, OUT } = require('../../scripts/text-colour-image');
  assert.equal(fs.readFileSync(OUT, 'utf8'), buildSvg());
});
