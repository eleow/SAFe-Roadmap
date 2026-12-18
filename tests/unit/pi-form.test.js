'use strict';
// forms.js: the PI dates dialog (HTML, proposing the next PI, reading rows back, the "what would move" list).
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';
const rowsOf = (d) => d.pis.map((p) => ({ name: p.name, start: p.start, end: p.end, sprintWeeks: p.sprintWeeks }));

test('PI form: names and dates are escaped and only our own markup appears', () => {
  const rows = rowsOf(sample());
  rows[0].name = HOSTILE;
  rows[0].start = HOSTILE;
  const out = M.piFormHtml(rows);
  assert.doesNotMatch(out, /<img|<script/i);
  assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
  const tags = new Set([...out.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]));
  assert.deepEqual([...tags].filter((t) => !['h2', 'div', 'input', 'button', 'span', 'ul'].includes(t)), []);
  assert.equal((out.match(/id="pi-name-\d+"/g) || []).length, rows.length);
});

test('PI form: the last remaining PI cannot be removed', () => {
  const one = M.piFormHtml([rowsOf(sample())[0]]);
  assert.match(one, /id="pi-del-0" disabled/);
  const two = M.piFormHtml(rowsOf(sample()).slice(0, 2));
  assert.doesNotMatch(two, /id="pi-del-0" disabled/);
});

test('proposeNextPi: same length, next number, zero padding kept', () => {
  const next = M.proposeNextPi(rowsOf(sample()));
  assert.equal(next.name, 'PI 13');
  assert.equal(next.start, '2028-10-01');
  assert.equal(next.end, '2029-01-30', 'same number of days as PI 12 (122), not the same calendar end');
  assert.equal(M.daysBetween(next.start, next.end), M.daysBetween('2028-06-01', '2028-09-30'));
  assert.equal(M.proposeNextPi([{ name: 'PI 09', start: '2027-01-01', end: '2027-01-14', sprintWeeks: 1 }]).name, 'PI 10');
  assert.equal(M.proposeNextPi([{ name: 'PI 099', start: '2027-01-01', end: '2027-01-14', sprintWeeks: 1 }]).name, 'PI 100');
  const p = M.proposeNextPi([{ name: 'Alpha', start: '2027-01-01', end: '2027-01-14', sprintWeeks: 3 }]);
  assert.equal(p.name, '');
  assert.equal(p.start, '2027-01-15');
  assert.equal(p.end, '2027-01-28');
  assert.equal(p.sprintWeeks, 3);
});

test('proposeNextPi: uses the latest PI by date, not the last row; copes with no rows or the end of the calendar', () => {
  const rows = [
    { name: 'PI 02', start: '2027-02-01', end: '2027-02-28', sprintWeeks: 2 },
    { name: 'PI 01', start: '2027-01-01', end: '2027-01-31', sprintWeeks: 2 }
  ];
  assert.equal(M.proposeNextPi(rows).start, '2027-03-01');
  assert.equal(M.proposeNextPi([]).start, '');
  const late = M.proposeNextPi([{ name: 'PI 1', start: '2099-10-01', end: '2099-12-31', sprintWeeks: 2 }]);
  assert.equal(late.start, '');
  assert.equal(late.end, '');
});

test('readPiForm: accepts good rows and sorts them by start', () => {
  const r = M.readPiForm([
    { name: ' B ', start: '2027-02-01', end: '2027-02-28', sprintWeeks: '2' },
    { name: 'A', start: '2027-01-01', end: '2027-01-31', sprintWeeks: 3 }
  ]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.value.map((p) => p.name), ['A', 'B']);
  assert.equal(r.value[1].sprintWeeks, 2);
});

test('readPiForm: plain-English messages for each kind of problem', () => {
  const good = { name: 'A', start: '2027-01-01', end: '2027-01-31', sprintWeeks: 2 };
  const msgs = (row) => M.readPiForm([row]).errors;
  assert.deepEqual(msgs({ ...good, name: ' ' }), ['PI 1 needs a name.']);
  assert.deepEqual(msgs({ ...good, start: '' }), ['A needs a start and an end date.']);
  assert.deepEqual(msgs({ ...good, end: '2026-12-31' }), ['A ends before it starts.']);
  // the form's own wording (rules.js would also refuse these, but with a technical message)
  const weeks = /^A: sprint length must be a whole number of weeks from 1 to 6\.$/;
  assert.match(msgs({ ...good, sprintWeeks: '0' })[0], weeks);
  assert.match(msgs({ ...good, sprintWeeks: '2.5' })[0], weeks);
  assert.match(msgs({ ...good, sprintWeeks: '7' })[0], weeks);
  assert.match(msgs({ ...good, sprintWeeks: '' })[0], weeks);
  assert.match(msgs({ ...good, name: 'x'.repeat(M.MAX_NAME_LENGTH + 1) })[0], /too long/);
  assert.deepEqual(M.readPiForm([]).errors, ['At least one PI is required.']);
});

test('readPiForm: overlapping PIs are reported', () => {
  const r = M.readPiForm([
    { name: 'A', start: '2027-01-01', end: '2027-02-15', sprintWeeks: 2 },
    { name: 'B', start: '2027-02-01', end: '2027-02-28', sprintWeeks: 2 }
  ]);
  assert.equal(r.value, null);
  assert.match(r.errors[0], /A and B overlap/);
});

test('piChangeLines: lists every epic and feature that would move, with old and new dates', () => {
  const d = sample();
  const pis = rowsOf(d);
  pis[0].end = '2027-01-15'; // PI 07 shortens by about two weeks
  const read = M.readPiForm(pis);
  const preview = M.previewPiChange(d, read.value);
  const change = M.piChangeLines(d, preview);
  assert.equal(change.count, preview.epicsChanged.length + preview.featuresChanged.length);
  assert.ok(change.count > 0, 'fixture: shortening PI 07 moves something');
  const f = preview.featuresChanged[0] || preview.epicsChanged[0];
  const line = change.lines.find((l) => l.startsWith(f.id + ' '));
  assert.ok(line && / becomes /.test(line), JSON.stringify(change.lines));
  assert.equal(M.piChangeLines(d, M.previewPiChange(d, M.readPiForm(rowsOf(d)).value)).count, 0, 'no change, nothing listed');
});

test('piPreviewHtml: escapes item names and counts correctly', () => {
  const one = M.piPreviewHtml({ count: 1, lines: [HOSTILE] });
  assert.doesNotMatch(one, /<img|<script/i);
  assert.match(one, /This change moves 1 item</);
  assert.match(one, /Save and move 1 item</);
  const three = M.piPreviewHtml({ count: 3, lines: ['a', 'b', 'c'] });
  assert.match(three, /Save and move 3 items</);
  assert.equal((three.match(/<li>/g) || []).length, 3);
});

test('PI dialog flow: removing a PI that holds items lists them, and setPis agrees with the preview', () => {
  const d = sample();
  const read = M.readPiForm(rowsOf(d).slice(1)); // drop PI 07
  assert.deepEqual(read.errors, []);
  const preview = M.previewPiChange(d, read.value);
  assert.equal(preview.ok, true);
  const change = M.piChangeLines(d, preview);
  assert.ok(change.count > 0, 'items in PI 07 must move, so the dialog shows the second step');
  const r = M.setPis(d, read.value);
  assert.equal(r.ok, true);
  const moved = new Set(preview.epicsChanged.concat(preview.featuresChanged).map((c) => c.id));
  const changedInResult = d.epics.concat(d.features).filter((x) => {
    const after = r.data.epics.concat(r.data.features).find((y) => y.id === x.id);
    return after.start !== x.start || after.end !== x.end;
  }).map((x) => x.id);
  assert.deepEqual([...moved].sort(), changedInResult.sort(), 'the preview lists exactly what setPis changes');
});
