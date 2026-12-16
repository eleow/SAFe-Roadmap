'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const bad = (mutate) => {
  const d = sample();
  mutate(d);
  return M.validateRoadmap(d);
};
const has = (errs, re) => errs.some((e) => re.test(e));

test('the sample roadmap is valid', () => {
  assert.deepEqual(M.validateRoadmap(sample()), []);
});

test('an empty roadmap is valid', () => {
  assert.deepEqual(M.validateRoadmap(M.emptyRoadmap('2027-01-04')), []);
});

test('validation never throws, whatever it is given', () => {
  for (const x of [null, undefined, 0, 'x', [], {}, { version: 1 }, { version: 1, pis: null }, { version: 1, pis: [], fundingSources: [], epics: [], features: [], milestones: [] }]) {
    assert.doesNotThrow(() => M.validateRoadmap(x));
  }
  const junk = sample();
  junk.epics = [null, 5, 'a', [], {}];
  junk.features = [null, 5, {}, { id: {} }];
  junk.milestones = [undefined, {}, { id: [] }];
  junk.pis = [null, 7, {}];
  junk.fundingSources = [null, {}, { id: 1 }];
  assert.doesNotThrow(() => M.validateRoadmap(junk));
  assert.ok(M.validateRoadmap(junk).length > 0);
});

test('validation does not change its input', () => {
  const d = sample();
  untouched(assert, d, () => M.validateRoadmap(d));
});

test('wrong shape and wrong version are rejected first', () => {
  assert.match(M.validateRoadmap([])[0], /JSON object/);
  assert.match(M.validateRoadmap(null)[0], /JSON object/);
  assert.match(bad((d) => { d.version = 2; })[0], /version/);
  assert.match(bad((d) => { delete d.version; })[0], /version/);
  assert.ok(has(bad((d) => { d.epics = {}; }), /"epics" must be a list/));
});

test('title rules', () => {
  assert.deepEqual(bad((d) => { delete d.title; }), []);
  assert.ok(has(bad((d) => { d.title = 5; }), /title/));
  assert.ok(has(bad((d) => { d.title = 'x'.repeat(121); }), /title/));
  assert.deepEqual(bad((d) => { d.title = 'x'.repeat(120); }), []);
});

// ---------- PIs ----------
test('PI rules: dates, order, overlap, sprint length', () => {
  assert.ok(has(bad((d) => { d.pis[0].end = '2026-09-01'; }), /ends before it starts/));
  assert.ok(has(bad((d) => { d.pis[0].start = '2027-02-30'; }), /valid start and end/));
  assert.ok(has(bad((d) => { d.pis[1].start = '2027-01-15'; }), /overlap/));
  assert.ok(has(bad((d) => { d.pis[0].sprintWeeks = 9; }), /sprintWeeks/));
  assert.ok(has(bad((d) => { d.pis[0].sprintWeeks = 1.5; }), /sprintWeeks/));
  assert.ok(has(bad((d) => { d.pis[0].name = ''; }), /needs a name/));
  assert.ok(has(bad((d) => { d.pis = []; }), /At least one PI/));
  assert.deepEqual(bad((d) => { delete d.pis[0].sprintWeeks; }), []); // optional
});

test('a PI sharing one day with the next is an overlap; adjacent days are fine', () => {
  assert.ok(has(bad((d) => { d.pis[1].start = d.pis[0].end; }), /overlap/));
  assert.deepEqual(bad((d) => { d.pis[1].start = '2027-02-01'; }), []);
});

test('normalizePis cleans and sorts, or reports problems', () => {
  const ok = M.normalizePis([
    { name: ' B ', start: '2027-02-01', end: '2027-02-28' },
    { name: 'A', start: '2027-01-01', end: '2027-01-31', sprintWeeks: 3 }
  ]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.pis.map((p) => p.name), ['A', 'B']);
  assert.deepEqual(ok.pis.map((p) => p.sprintWeeks), [3, 2]);
  assert.equal(M.normalizePis([]).ok, false);
  assert.equal(M.normalizePis('x').ok, false);
  assert.equal(M.normalizePis([{ name: 'A', start: '2027-01-31', end: '2027-01-01' }]).ok, false);
});

// ---------- funding sources ----------
test('funding source rules', () => {
  assert.ok(has(bad((d) => { d.fundingSources = []; }), /At least one funding source/));
  assert.ok(has(bad((d) => { d.fundingSources[0].colour = 'purple'; }), /colour/));
  assert.ok(has(bad((d) => { d.fundingSources[1].id = 'FS1'; }), /Duplicate funding source id/));
  assert.ok(has(bad((d) => { d.fundingSources[1].name = 'b1'; }), /Duplicate funding source name/));
  assert.ok(has(bad((d) => { d.epics[0].fundingSourceId = 'NOPE'; }), /unknown funding source/));
  assert.ok(has(bad((d) => { d.features[0].fundingSourceId = 'NOPE'; }), /unknown funding source/));
});

// ---------- ids ----------
test('ids are unique across ALL item types, ignoring case', () => {
  assert.ok(has(bad((d) => { d.milestones[0].id = 'EP1'; }), /Duplicate id/));
  assert.ok(has(bad((d) => { d.features[0].id = 'ep1'; }), /Duplicate id/));
  assert.ok(has(bad((d) => { d.features[1].id = d.features[0].id; }), /Duplicate id/));
});

test('id format', () => {
  for (const id of ['my id', '', 'a/b', 'x'.repeat(31), 'é', 'a,b', 'a b']) {
    assert.ok(bad((d) => { d.epics[0].id = id; }).length > 0, `"${id}" should be rejected`);
  }
  for (const id of ['A', 'a.b-c_d', 'PORTAL-100', 'x'.repeat(30), '1']) {
    // renaming an epic id here would break links, so only check the id rule itself
    assert.equal(M.idProblem(sample(), id, { kind: 'epic', id: 'EP1' }), '', `"${id}" should be accepted`);
  }
});

test('names, descriptions and Jira keys have limits and must be text', () => {
  assert.ok(has(bad((d) => { d.epics[0].name = '   '; }), /needs a name/));
  assert.ok(has(bad((d) => { d.epics[0].name = 'x'.repeat(201); }), /too long/));
  assert.ok(has(bad((d) => { d.epics[0].description = 5; }), /description/));
  assert.ok(has(bad((d) => { d.epics[0].description = 'x'.repeat(5001); }), /description/));
  assert.ok(has(bad((d) => { d.epics[0].jiraKey = 5; }), /jiraKey/));
  assert.ok(has(bad((d) => { d.features[0].jiraKey = 'x'.repeat(41); }), /jiraKey/));
  assert.deepEqual(bad((d) => { delete d.epics[0].description; delete d.epics[0].jiraKey; }), []);
});

test('Jira keys are NOT checked for uniqueness', () => {
  assert.deepEqual(bad((d) => { d.epics[0].jiraKey = 'DUP-1'; d.features[0].jiraKey = 'DUP-1'; d.milestones[0].jiraKey = 'DUP-1'; }), []);
});

// ---------- epics ----------
test('epics must start at a PI start and end at a PI end, in order', () => {
  assert.ok(has(bad((d) => { d.epics[0].start = '2026-10-15'; }), /start on a PI start/));
  assert.ok(has(bad((d) => { d.epics[0].end = '2027-05-30'; }), /end on a PI end/));
  assert.ok(has(bad((d) => { d.epics[0].start = '2027-02-01'; d.epics[0].end = '2027-01-31'; }), /ends before it starts/));
  assert.ok(has(bad((d) => { d.epics[0].status = 'zz'; }), /invalid status/));
  assert.ok(has(bad((d) => { d.epics[0].status = 'constructor'; }), /invalid status/));
});

// ---------- features ----------
test('features must sit inside one PI', () => {
  assert.ok(has(bad((d) => { d.features[0].end = '2027-03-01'; }), /single PI/));
  assert.ok(has(bad((d) => { d.features[0].start = '2025-01-01'; d.features[0].end = '2025-01-05'; }), /single PI/));
  assert.ok(has(bad((d) => { d.features[0].end = '2026-10-01'; }), /ends before it starts/));
  assert.deepEqual(bad((d) => { d.features[0].start = '2026-10-01'; d.features[0].end = '2027-01-31'; }), []); // exactly the PI
});

test('feature type, status and links', () => {
  assert.ok(has(bad((d) => { d.features[0].type = 'E'; }), /type/));
  assert.ok(has(bad((d) => { d.features[0].status = 'nope'; }), /invalid status/));
  assert.ok(has(bad((d) => { d.features[0].epicIds = ['EPX']; }), /unknown epic/));
  assert.ok(has(bad((d) => { d.features[0].epicIds = ['EP1', 'EP1']; }), /twice/));
  assert.ok(has(bad((d) => { d.features[0].epicIds = 'EP1'; }), /epicIds must be a list/));
  assert.ok(has(bad((d) => { d.features[0].milestoneId = 'MX'; }), /unknown milestone/));
  assert.ok(has(bad((d) => { d.features[0].needBy = '2027-13-01'; }), /needBy/));
  assert.deepEqual(bad((d) => { d.features[0].epicIds = []; }), []); // a feature may have no epic
  assert.deepEqual(bad((d) => { d.features[0].needBy = ''; d.features[0].milestoneId = ''; }), []);
  assert.deepEqual(bad((d) => { d.features[0].needBy = null; d.features[0].milestoneId = null; }), []);
});

test('a need-by date and milestone link are independent and both optional', () => {
  assert.deepEqual(bad((d) => { d.features[0].needBy = '2027-01-01'; d.features[0].milestoneId = null; }), []);
  assert.deepEqual(bad((d) => { d.features[0].needBy = null; d.features[0].milestoneId = 'M1'; }), []);
});

// ---------- milestones ----------
test('milestone rules', () => {
  assert.ok(has(bad((d) => { d.milestones[0].kind = 'other'; }), /kind/));
  assert.ok(has(bad((d) => { d.milestones[0].date = 'tomorrow'; }), /valid date/));
  assert.ok(has(bad((d) => { d.milestones[0].date = '1999-12-31'; }), /valid date/));
  assert.deepEqual(bad((d) => { d.milestones[0].kind = 'deliverable'; }), []);
});

test('a milestone may sit outside every PI', () => {
  assert.deepEqual(bad((d) => { d.milestones[0].date = '2035-01-01'; }), []);
});

test('error list is capped so a hopeless file cannot flood the screen', () => {
  const d = sample();
  d.features = Array.from({ length: 500 }, () => ({ id: '' }));
  assert.ok(M.validateRoadmap(d).length <= 25);
});

// ---------- looking things up ----------
test('findItem and allItems', () => {
  const d = sample();
  assert.equal(M.findItem(d, 'epic', 'EP1').name, 'Customer Portal v2');
  assert.equal(M.findItem(d, 'epic', 'ep1'), null); // lookups are exact; only the uniqueness rule ignores case
  assert.equal(M.findItem(d, 'feature', 'nope'), null);
  assert.equal(M.allItems(d).length, d.epics.length + d.features.length + d.milestones.length);
  assert.throws(() => M.findItem(d, 'banana', 'x'), /Unknown item kind/);
});

test('idConflict and idProblem', () => {
  const d = sample();
  assert.equal(M.idConflict(d, 'ep2').item.id, 'EP2');
  assert.equal(M.idConflict(d, 'EP2', { kind: 'epic', id: 'EP2' }), null); // not a conflict with itself
  assert.equal(M.idConflict(d, 'ep2', { kind: 'epic', id: 'EP2' }), null); // changing only the case of its own id is fine
  assert.match(M.idProblem(d, 'EP2', { kind: 'epic', id: 'EP1' }), /already used by "Payments Modernisation"/);
  assert.match(M.idProblem(d, 'M1', { kind: 'feature', id: 'F1' }), /already used by "Beta launch"/); // across types
  assert.match(M.idProblem(d, '', null), /required/);
  assert.match(M.idProblem(d, 'a b', null), /no spaces/);
  assert.equal(M.idProblem(d, 'BRAND-NEW', null), '');
});

test('suggestId continues numbering and never returns a taken id', () => {
  const d = sample();
  assert.equal(M.suggestId(d, 'EP'), 'EP5');
  assert.equal(M.suggestId(d, 'F'), 'F11');
  assert.equal(M.suggestId(d, 'T'), 'T3');
  assert.equal(M.suggestId(d, 'M'), 'M4');
  d.milestones.push({ id: 'F11', name: 'x', kind: 'milestone', date: '2027-01-01' }); // a milestone already took F11
  assert.equal(M.suggestId(d, 'F'), 'F12');
  assert.equal(M.suggestId(M.emptyRoadmap('2027-01-04'), 'EP'), 'EP1');
});

test('fundingSourceUsage lists the epics and features using a source', () => {
  const u = M.fundingSourceUsage(sample(), 'FS1');
  assert.deepEqual(u.epics, ['EP1', 'EP4']);
  assert.ok(u.features.includes('F1'));
  assert.deepEqual(M.fundingSourceUsage(sample(), 'NOPE'), { epics: [], features: [] });
});
