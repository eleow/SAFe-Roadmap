'use strict';
// forms.js: the funding sources dialog (HTML, escaping, reasons for blocked removal) and reading it back.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';
const rowsOf = (d) => d.fundingSources.map((f) => ({ id: f.id, name: f.name, colour: f.colour }));
const valuesOf = (rows) => rows.map((r) => ({ name: r.name, colour: r.colour }));

test('funding form: names are escaped and only our own markup appears', () => {
  const d = sample();
  d.fundingSources[0].name = HOSTILE;
  d.fundingSources[0].colour = '"><script>x</script>';
  const out = M.fundingFormHtml(d, rowsOf(d));
  assert.doesNotMatch(out, /<img|<script/i);
  assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(out.includes('value="#9aa5b1"'), 'a bad colour falls back to grey');
  const tags = new Set([...out.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]));
  assert.deepEqual([...tags].filter((t) => !['h2', 'div', 'input', 'button', 'span', 'ul'].includes(t)), []);
});

test('funding form: a source in use cannot be removed, and the reason is shown', () => {
  const d = sample();
  const unused = { id: 'FS9', name: 'Spare', colour: '#123456' };
  const rows = rowsOf(d).concat([unused]);
  const out = M.fundingFormHtml(d, rows);
  const usage = M.fundingSourceUsage(d, rows[0].id);
  assert.ok(usage.epics.length + usage.features.length > 0, 'fixture: first source is in use');
  assert.match(out, /id="fs-del-0" disabled/);
  assert.ok(out.includes('Used by ' + usage.epics.concat(usage.features).join(', ')));
  assert.doesNotMatch(out, new RegExp('id="fs-del-' + (rows.length - 1) + '" disabled'), 'an unused source can be removed');
});

test('funding form: the reason text is escaped too', () => {
  const d = sample();
  d.epics[0].id = HOSTILE; // validation would refuse this; the page must still be safe
  const out = M.fundingFormHtml(d, rowsOf(d));
  assert.doesNotMatch(out, /<img|<script/i);
});

test('funding form: reading values back', () => {
  const rows = [{ id: 'FS1' }, { id: 'FS2' }];
  const ok = M.readFundingForm(rows, [{ name: '  Alpha ', colour: '#AABBCC' }, { name: 'Beta', colour: '#112233' }]);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.value, [{ id: 'FS1', name: 'Alpha', colour: '#aabbcc' }, { id: 'FS2', name: 'Beta', colour: '#112233' }]);
});

test('funding form: empty, too long, duplicate (ignoring case) and bad colours are reported in plain English', () => {
  const rows = [{ id: 'FS1' }, { id: 'FS2' }, { id: 'FS3' }];
  const empty = M.readFundingForm(rows, [{ name: ' ', colour: '#aabbcc' }, { name: 'B', colour: '#aabbcc' }, { name: 'C', colour: 'red' }]);
  assert.deepEqual(empty.errors, ['Funding source 1 needs a name.', 'Funding source 3 needs a colour.']);
  const dup = M.readFundingForm(rows, [{ name: 'Alpha', colour: '#aabbcc' }, { name: 'alpha', colour: '#aabbcc' }, { name: 'ALPHA', colour: '#aabbcc' }]);
  assert.equal(dup.errors.length, 1, 'reported once per name');
  assert.match(dup.errors[0], /Two funding sources are called "alpha"/);
  const long = M.readFundingForm([{ id: 'FS1' }], [{ name: 'x'.repeat(M.MAX_NAME_LENGTH + 1), colour: '#aabbcc' }]);
  assert.match(long.errors[0], /too long/);
  assert.deepEqual(M.readFundingForm([], []).errors, ['At least one funding source is required.']);
});

test('funding form: the result is accepted by setFundingSources, and removing a used source is refused', () => {
  const d = sample();
  const rows = rowsOf(d);
  rows[1].name = 'Renamed';
  const read = M.readFundingForm(rows, valuesOf(rows));
  const r = M.setFundingSources(d, read.value);
  assert.equal(r.ok, true);
  assert.equal(r.data.fundingSources[1].name, 'Renamed');
  const gone = M.setFundingSources(d, read.value.slice(1));
  assert.equal(gone.ok, false);
});

test('funding form: a new source gets a free ID', () => {
  const d = sample();
  const id = M.nextFundingSourceId({ fundingSources: rowsOf(d).concat(d.fundingSources) });
  assert.ok(!d.fundingSources.some((f) => f.id === id));
});
