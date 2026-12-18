'use strict';
// persist.js: storage keys, the start-up choice, broken saved data, view settings, Save as HTML and the banner.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');
const { build } = require('../../scripts/build');

const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';
const tagsOf = (out) => [...new Set([...out.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]))].sort();
const attrsOf = (out) => [...new Set([...out.matchAll(/\s([a-zA-Z-]+)="/g)].map((m) => m[1]))].sort();
const PAGE = build();
const ID = 'abc123def456';

function savedText(d) { return M.storageText(d); }

// ---------- keys ----------

test('keys: the released file uses the base key; a copy with a file ID gets its own three keys', () => {
  assert.deepEqual(M.storageKeys(''), { data: 'safeRoadmap.v1', broken: 'safeRoadmap.v1.broken', view: 'safeRoadmap.v1.view' });
  assert.deepEqual(M.storageKeys(ID), { data: 'safeRoadmap.v1:' + ID, broken: 'safeRoadmap.v1:' + ID + '.broken', view: 'safeRoadmap.v1:' + ID + '.view' });
  assert.notEqual(M.storageKeys(ID).data, M.storageKeys('zzzz9999').data, 'two copies never share a key');
});

test('keys: a malformed file ID is ignored (the base key is used), so odd page text cannot pick another key', () => {
  for (const bad of [null, undefined, 'short', 'ABCDEFGHIJ', 'abc123def456"x', 'a'.repeat(33), 'abc def 1234', 42]) {
    assert.equal(M.storageKeys(bad).data, 'safeRoadmap.v1', String(bad));
  }
});

// ---------- built-in data ----------

test('built-in data: blank text means none; good text is read; bad text reports why', () => {
  assert.deepEqual(M.readBuiltIn(''), { present: false });
  assert.deepEqual(M.readBuiltIn('  \n '), { present: false });
  assert.deepEqual(M.readBuiltIn(null), { present: false });
  const good = M.readBuiltIn(M.embedJson(sample()));
  assert.equal(good.present, true);
  assert.equal(good.ok, true);
  assert.deepEqual(good.data, M.canonicalize(sample()));
  const bad = M.readBuiltIn('{"version":1');
  assert.equal(bad.present, true);
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /not valid JSON/);
});

// ---------- start-up choice ----------

test('start: nothing saved and no built-in data shows the sample with the sample note', () => {
  const r = M.chooseStart(null, M.readBuiltIn(''), true);
  assert.equal(r.source, 'sample');
  assert.deepEqual(r.data, M.sampleRoadmap());
  assert.equal(r.brokenText, null);
  assert.deepEqual(r.notes.map((n) => n.code), ['sample']);
});

test('start: readable saved data wins over built-in data (the agreed conflict rule)', () => {
  const mine = sample();
  mine.title = 'Mine';
  const theirs = sample();
  theirs.title = 'Built in';
  const r = M.chooseStart(savedText(mine), M.readBuiltIn(M.embedJson(theirs)), true);
  assert.equal(r.source, 'saved');
  assert.equal(r.data.title, 'Mine');
  assert.deepEqual(r.notes, []);
});

test('start: with nothing saved, built-in data is used and no sample note is shown', () => {
  const theirs = sample();
  theirs.title = 'Built in';
  const r = M.chooseStart(null, M.readBuiltIn(M.embedJson(theirs)), true);
  assert.equal(r.source, 'built-in');
  assert.equal(r.data.title, 'Built in');
  assert.deepEqual(r.notes, []);
});

test('start: unreadable saved data is handed back to be set aside, and the reason is given', () => {
  for (const text of ['{"version":1', '', '{"version":99}', 'null', JSON.stringify({ version: 1, title: 5 })]) {
    const r = M.chooseStart(text, M.readBuiltIn(''), true);
    assert.equal(r.brokenText, text, JSON.stringify(text));
    assert.equal(r.source, 'sample');
    assert.deepEqual(r.notes.map((n) => n.code), ['saved-broken'], 'no sample note on top of the warning');
    assert.ok(r.notes[0].detail.length > 0);
    assert.equal(r.notes[0].shown, 'sample');
  }
});

test('start: unreadable saved data falls back to the built-in data when there is some', () => {
  const theirs = sample();
  theirs.title = 'Built in';
  const r = M.chooseStart('garbage', M.readBuiltIn(M.embedJson(theirs)), true);
  assert.equal(r.source, 'built-in');
  assert.equal(r.data.title, 'Built in');
  assert.equal(r.brokenText, 'garbage');
  assert.equal(r.notes[0].shown, 'built-in');
});

test('start: bad built-in data shows the sample with a warning, but readable saved data still wins', () => {
  const r = M.chooseStart(null, M.readBuiltIn('{oops'), true);
  assert.equal(r.source, 'sample');
  assert.deepEqual(r.notes.map((n) => n.code), ['built-in-broken']);
  const mine = sample();
  mine.title = 'Mine';
  const s = M.chooseStart(savedText(mine), M.readBuiltIn('{oops'), true);
  assert.equal(s.source, 'saved');
  assert.deepEqual(s.notes.map((n) => n.code), ['built-in-broken'], 'the file is still faulty, so say so');
});

test('start: storage that cannot be used is reported first', () => {
  const r = M.chooseStart(null, M.readBuiltIn(''), false);
  assert.deepEqual(r.notes.map((n) => n.code), ['storage-off', 'sample']);
});

test('start: the sample is a fresh copy each time', () => {
  const a = M.chooseStart(null, M.readBuiltIn(''), true);
  assert.deepEqual(a.data, M.sampleRoadmap());
});

// ---------- saved text ----------

test('saved text: compact, reads back as the same roadmap, and invalid data is never written', () => {
  const d = sample();
  const text = untouched(assert, d, () => M.storageText(d));
  assert.ok(!text.includes('\n'));
  assert.deepEqual(M.parseRoadmapText(text).data, M.canonicalize(d));
  const bad = sample();
  bad.epics[0].fundingSourceId = 'NOPE';
  assert.throws(() => M.storageText(bad), /Cannot save invalid data/);
});

// ---------- view settings ----------

test('view settings: round trip, and anything odd falls back to the default', () => {
  const s = { view: 'product', startIndex: 3, productCount: 9 };
  assert.deepEqual(M.readViewSettings(M.viewSettingsText(s)), s);
  const def = { view: 'single', startIndex: 0, productCount: 6 };
  assert.deepEqual(M.readViewSettings(null), def);
  assert.deepEqual(M.readViewSettings('nonsense'), def);
  assert.deepEqual(M.readViewSettings('[1,2]'), def);
  assert.deepEqual(M.readViewSettings(JSON.stringify({ view: 'kanban', startIndex: -1, productCount: 2 })), def);
  assert.deepEqual(M.readViewSettings(JSON.stringify({ view: '3pi', startIndex: 1.5, productCount: 13 })), { view: '3pi', startIndex: 0, productCount: 6 });
  assert.deepEqual(M.readViewSettings(JSON.stringify({ productCount: 3 })).productCount, 3);
  assert.deepEqual(M.readViewSettings(JSON.stringify({ productCount: 12 })).productCount, 12);
  assert.equal(M.viewSettingsText({ view: 'x', startIndex: 'y', productCount: null, extra: 1 }), JSON.stringify(def), 'only known, valid fields are written');
});

// ---------- Save as HTML ----------

test('Save as HTML: the copy carries the roadmap and a new file ID, and reads back as the same roadmap', () => {
  const d = sample();
  d.title = 'Payments programme';
  const copy = M.pageWithData(PAGE, d, ID);
  const block = M.findBuiltIn(copy);
  assert.ok(block);
  assert.equal(block.fileId, ID);
  const back = M.readBuiltIn(block.text);
  assert.equal(back.ok, true);
  assert.deepEqual(back.data, M.canonicalize(d));
  assert.match(copy, /<title>Payments programme<\/title>/);
  assert.equal(copy.length - PAGE.length > 0, true);
});

test('Save as HTML: a copy of a copy replaces the block and the ID, never adds a second one', () => {
  const first = M.pageWithData(PAGE, sample(), ID);
  const d = sample();
  d.title = 'Second';
  const second = M.pageWithData(first, d, 'zzzz9999');
  assert.equal(second.split('<script type="application/json" id="embedded-data"').length - 1, 1);
  assert.equal(M.findBuiltIn(second).fileId, 'zzzz9999');
  assert.equal(M.readBuiltIn(M.findBuiltIn(second).text).data.title, 'Second');
  assert.equal(second.replace(M.findBuiltIn(second).text, '').replace(/<title>[^<]*/, ''),
    PAGE.replace('id="embedded-data">', 'id="embedded-data" data-file-id="zzzz9999">').replace(/<title>[^<]*/, ''),
    'nothing else in the page changes');
});

test('Save as HTML: hostile text cannot close the data block or inject into the title', () => {
  const d = sample();
  d.title = HOSTILE.slice(0, 120);
  d.epics[0].name = HOSTILE;
  d.epics[0].description = '</script><script>alert(1)</script>';
  const copy = M.pageWithData(PAGE, d, ID);
  const block = M.findBuiltIn(copy);
  assert.ok(!block.text.includes('<'), 'no "<" inside the data block');
  assert.equal(M.readBuiltIn(block.text).data.epics[0].description, '</script><script>alert(1)</script>');
  assert.equal((copy.match(/<script\b/g) || []).length, (PAGE.match(/<script\b/g) || []).length, 'no extra script tags');
  const title = copy.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(!/[<>"]/.test(title));
});

test('Save as HTML: refuses a bad file ID, invalid data, or a page without exactly one block', () => {
  assert.throws(() => M.pageWithData(PAGE, sample(), 'bad id'), /file ID/);
  const bad = sample();
  bad.pis = [];
  assert.throws(() => M.pageWithData(PAGE, bad, ID), /invalid/);
  assert.throws(() => M.pageWithData('<html><body></body></html>', sample(), ID), /no built-in data block/);
  const twice = PAGE.replace('<script>\n', '<script type="application/json" id="embedded-data"></script><script>\n');
  assert.throws(() => M.pageWithData(twice, sample(), ID), /no built-in data block/);
  const odd = PAGE.replace('id="embedded-data">', 'id="embedded-data" onload="x">');
  assert.equal(M.findBuiltIn(odd), null, 'unexpected attributes on the block are refused');
});

test('Save as HTML: file ID from random numbers, and the file name', () => {
  const id = M.makeFileId([123456789, 987654321, 555555555, 4294967295]);
  assert.match(id, /^[a-z0-9]{8,16}$/);
  assert.equal(M.storageKeys(id).data, 'safeRoadmap.v1:' + id);
  assert.notEqual(M.makeFileId([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), id);
  assert.throws(() => M.makeFileId([1]), /Not enough/);
  assert.equal(M.htmlFileName('Payments programme 2027', '2026-12-18'), 'payments-programme-2027-2026-12-18.html');
});

// ---------- banner ----------

test('banner: each note has its text and buttons; other-tab cannot be dismissed', () => {
  const out = M.bannerHtml([
    { code: 'storage-off', detail: '' },
    { code: 'saved-broken', detail: 'This file is not valid JSON.', shown: 'built-in' },
    { code: 'built-in-broken', detail: 'x' },
    { code: 'other-tab', detail: '' },
    { code: 'sample', detail: '' }
  ]);
  assert.match(out, /not saving your work/);
  assert.match(out, /Use Export/);
  assert.match(out, /could not be read \(This file is not valid JSON\.\), so the roadmap built into this file is shown/);
  assert.match(out, /data-act="download-broken"/);
  assert.match(out, /built into this file could not be read/);
  assert.match(out, /changed in another tab/);
  assert.match(out, /data-act="reload"/);
  assert.match(out, /This is sample data/);
  assert.match(out, /data-act="new-empty"/);
  assert.equal((out.match(/data-act="dismiss"/g) || []).length, 4);
  assert.doesNotMatch(out, /data-act="dismiss" data-code="other-tab"/);
  assert.match(M.bannerHtml([{ code: 'saved-broken', detail: 'x', shown: 'sample' }]), /so the sample roadmap is shown/);
  assert.equal(M.bannerHtml([]), '');
  assert.equal(M.bannerHtml([{ code: 'unknown' }]), '');
});

test('banner: reasons are escaped and only the expected tags and attributes appear', () => {
  const out = M.bannerHtml([{ code: 'saved-broken', detail: HOSTILE, shown: 'sample' }, { code: 'built-in-broken', detail: HOSTILE }]);
  assert.deepEqual(tagsOf(out), ['button', 'p']);
  assert.deepEqual(attrsOf(out), ['data-act', 'data-code', 'type']);
  assert.ok(!out.includes('<img') && !out.includes('<script'));
});
