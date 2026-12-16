'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const roundTrip = (d) => {
  const r = M.parseRoadmapText(M.exportJson(d));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  return r.data;
};

test('export then import gives back identical data (sample and empty)', () => {
  assert.deepEqual(roundTrip(sample()), sample());
  const empty = M.emptyRoadmap('2027-01-04');
  assert.deepEqual(roundTrip(empty), empty);
});

test('export is stable: exporting twice gives the same text', () => {
  assert.equal(M.exportJson(sample()), M.exportJson(sample()));
});

test('exporting does not change its input and refuses invalid data', () => {
  const d = sample();
  untouched(assert, d, () => M.exportJson(d));
  d.epics[0].fundingSourceId = 'NOPE';
  assert.throws(() => M.exportJson(d), /Cannot export invalid data/);
  assert.throws(() => M.embedJson(d), /Cannot embed invalid data/);
});

test('import fills in optional fields, trims text and lower-cases colours', () => {
  const j = JSON.parse(M.exportJson(sample()));
  delete j.title;
  delete j.pis[0].sprintWeeks;
  delete j.epics[0].jiraKey;
  delete j.epics[0].description;
  delete j.features[0].needBy;
  delete j.features[0].milestoneId;
  j.fundingSources[0].colour = '#AABBCC';
  j.epics[0].name = '  padded  ';
  const r = M.parseRoadmapText(JSON.stringify(j));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.data.title, 'SAFe Roadmap');
  assert.equal(r.data.pis[0].sprintWeeks, 2);
  assert.equal(r.data.epics[0].jiraKey, '');
  assert.equal(r.data.epics[0].description, '');
  assert.equal(r.data.features[0].needBy, null);
  assert.equal(r.data.features[0].milestoneId, null);
  assert.equal(r.data.fundingSources[0].colour, '#aabbcc');
  assert.equal(r.data.epics[0].name, 'padded');
});

test('import ignores unknown extra fields instead of keeping them', () => {
  const j = JSON.parse(M.exportJson(sample()));
  j.surprise = 1;
  j.epics[0].secret = 'x';
  j.__proto__ = { hacked: true };
  const r = M.parseRoadmapText(JSON.stringify(j));
  assert.equal(r.ok, true);
  assert.equal('surprise' in r.data, false);
  assert.equal('secret' in r.data.epics[0], false);
});

test('import sorts PIs by start date', () => {
  const j = JSON.parse(M.exportJson(sample()));
  j.pis.reverse();
  const r = M.parseRoadmapText(JSON.stringify(j));
  assert.deepEqual(r.data.pis.map((p) => p.name), ['PI 07', 'PI 08', 'PI 09', 'PI 10', 'PI 11', 'PI 12']);
});

test('a leading byte-order mark is tolerated', () => {
  assert.equal(M.parseRoadmapText('﻿' + M.exportJson(sample())).ok, true);
});

test('bad input is rejected with a clear message and never throws', () => {
  const cases = [
    ['', /not valid JSON/], ['not json', /not valid JSON/], ['{', /not valid JSON/], ['[]', /JSON object/],
    ['null', /JSON object/], ['42', /JSON object/], ['"text"', /JSON object/], ['{}', /version/],
    ['{"version":2}', /version/]
  ];
  for (const [text, re] of cases) {
    const r = M.parseRoadmapText(text);
    assert.equal(r.ok, false, text);
    assert.match(r.errors[0], re, text);
  }
  for (const x of [undefined, null, 5, {}, []]) {
    const r = M.parseRoadmapText(x);
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /could not be read/);
  }
});

test('a huge file is refused before it is parsed', () => {
  const r = M.parseRoadmapText('x'.repeat(10000001));
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /too large/);
});

test('import reports the same errors as validation', () => {
  const j = JSON.parse(M.exportJson(sample()));
  j.features[0].end = '2030-01-01';
  const r = M.parseRoadmapText(JSON.stringify(j));
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /single PI/);
});

test('hostile content stays harmless text: scripts, markup and prototype tricks', () => {
  const d = sample();
  d.title = '<script>alert(1)</script> & "quotes"';
  d.epics[0].name = '<img src=x onerror=alert(1)>';
  d.epics[0].description = '</script><!-- x -->';
  const back = roundTrip(d);
  assert.equal(back.title, d.title); // kept exactly; escaping is the page's job when it displays text
  assert.equal(back.epics[0].description, d.epics[0].description);
  const j = JSON.parse(M.exportJson(sample()));
  const polluted = JSON.stringify(j).replace('"version":1', '"__proto__":{"polluted":true},"version":1');
  assert.equal(M.parseRoadmapText(polluted).ok, true);
  assert.equal({}.polluted, undefined);
});

test('embedJson can be placed inside a page without closing the tag, and reads back identically', () => {
  const d = sample();
  d.title = '</script><script>alert(1)</script> <!-- &lt; -->';
  d.epics[0].description = 'a < b </script> c';
  const text = M.embedJson(d);
  assert.equal(text.includes('<'), false);
  assert.doesNotMatch(text, /<\/script/i);
  const r = M.parseRoadmapText(text);
  assert.equal(r.ok, true);
  assert.equal(r.data.title, d.title);
  assert.equal(r.data.epics[0].description, d.epics[0].description);
});

test('summarize counts what is in the roadmap', () => {
  assert.deepEqual(M.summarize(sample()), { title: 'SAFe Roadmap', pis: 6, fundingSources: 5, epics: 4, features: 10, milestones: 3 });
});

test('slugify and exportFileName make safe file names', () => {
  assert.equal(M.slugify('Payments Programme 2027'), 'payments-programme-2027');
  assert.equal(M.slugify('  --Hello, World!--  '), 'hello-world');
  assert.equal(M.slugify('???'), 'safe-roadmap');
  assert.equal(M.slugify(''), 'safe-roadmap');
  assert.equal(M.slugify('a/b\\c:d*e?"<>|'), 'a-b-c-d-e');
  assert.ok(M.slugify('x'.repeat(200)).length <= 60);
  assert.equal(M.exportFileName('Plan', '2026-12-16'), 'plan-2026-12-16.json');
  assert.doesNotMatch(M.exportFileName('../../etc/passwd', '2026-12-16'), /[\\/]/);
  assert.doesNotMatch(M.slugify('CON'), /[\\/:*?"<>|]/);
});

test('sample and empty roadmaps are valid and independent of each other', () => {
  assert.deepEqual(M.validateRoadmap(M.sampleRoadmap()), []);
  assert.deepEqual(M.validateRoadmap(M.emptyRoadmap('2027-01-04')), []);
  const a = M.sampleRoadmap();
  a.epics[0].name = 'changed';
  assert.notEqual(M.sampleRoadmap().epics[0].name, 'changed');
  assert.equal(M.emptyRoadmap('garbage').pis[0].start, '2026-10-01'); // invalid start falls back
  assert.equal(M.emptyRoadmap('2027-01-04').pis[0].end, '2027-04-04');
});
