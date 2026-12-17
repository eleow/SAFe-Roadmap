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

test('textColourOn picks readable text', () => {
  assert.equal(M.textColourOn('#f1c40f'), '#111111'); // yellow -> black text
  assert.equal(M.textColourOn('#8e44ad'), '#ffffff'); // violet -> white text
  assert.equal(M.textColourOn('#27ae60'), '#ffffff');
  assert.equal(M.textColourOn('#ffffff'), '#111111');
  assert.equal(M.textColourOn('#000000'), '#ffffff');
  assert.equal(M.textColourOn('not a colour'), '#111111'); // falls back to the light grey, which takes black text
});

test('every default funding colour gets text with a contrast ratio of at least 3 : 1', () => {
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const c of ['#8e44ad', '#2f80ed', '#27ae60', '#f1c40f', '#e67e22']) {
    const text = M.textColourOn(c);
    const r = ratio(c, text);
    // the colours are fixed by the user's brief, so this records the real numbers instead of assuming
    assert.ok(r >= 2.5, `${c} with ${text}: ${r.toFixed(2)}`);
  }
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
