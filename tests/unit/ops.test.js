'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const ok = (r) => { assert.equal(r.ok, true, JSON.stringify(r.errors)); return r.data; };
const isFail = (r, re) => { assert.equal(r.ok, false); assert.match(r.errors.join(' | '), re); };

// ---------- every edit leaves the input alone and produces valid data ----------
test('no operation changes its input', () => {
  const d = sample();
  untouched(assert, d, () => M.setTitle(d, 'New'));
  untouched(assert, d, () => M.addItem(d, 'epic', M.newItem(d, 'epic')));
  untouched(assert, d, () => M.updateItem(d, 'epic', 'EP1', { name: 'Renamed', id: 'PORTAL' }));
  untouched(assert, d, () => M.deleteItem(d, 'epic', 'EP1'));
  untouched(assert, d, () => M.dragItem(d, 'feature', 'F1', 'single', 'move', 40));
  untouched(assert, d, () => M.setPis(d, d.pis));
  untouched(assert, d, () => M.setFundingSources(d, d.fundingSources));
});

// ---------- title ----------
test('setTitle trims, ignores blank, rejects over-long', () => {
  const d = sample();
  assert.equal(ok(M.setTitle(d, '  Plan 2027  ')).title, 'Plan 2027');
  assert.equal(ok(M.setTitle(d, '   ')).title, d.title);
  isFail(M.setTitle(d, 'x'.repeat(121)), /too long/);
  isFail(M.setTitle(d, 5), /text/);
});

// ---------- new items ----------
test('newItem builds valid defaults for each kind', () => {
  const d = sample();
  for (const kind of ['epic', 'feature', 'milestone']) {
    const it = M.newItem(d, kind);
    ok(M.addItem(d, kind, it));
  }
});

test('a new feature defaults to the highlighted epic, else the first epic, and takes its funding source', () => {
  const d = sample();
  const first = M.newItem(d, 'feature');
  assert.deepEqual(first.epicIds, ['EP1']);
  assert.equal(first.fundingSourceId, 'FS1');
  const picked = M.newItem(d, 'feature', { epicId: 'EP3' });
  assert.deepEqual(picked.epicIds, ['EP3']);
  assert.equal(picked.fundingSourceId, 'FS3');
  const stale = M.newItem(d, 'feature', { epicId: 'GONE' });
  assert.deepEqual(stale.epicIds, ['EP1']);
});

test('a new feature with no epics at all still gets a valid funding source', () => {
  const d = M.emptyRoadmap('2027-01-04');
  const f = M.newItem(d, 'feature');
  assert.deepEqual(f.epicIds, []);
  assert.equal(f.fundingSourceId, 'FS1');
  ok(M.addItem(d, 'feature', f));
});

test('newItem: enablers get a T id, start in the requested PI, and never exceed it', () => {
  const d = sample();
  const t = M.newItem(d, 'feature', { type: 'T', pi: 2 });
  assert.match(t.id, /^T\d+$/);
  assert.equal(t.type, 'T');
  assert.equal(t.start, d.pis[2].start);
  assert.ok(t.end <= d.pis[2].end);
  const outOfRange = M.newItem(d, 'epic', { pi: 99 });
  assert.equal(outOfRange.start, d.pis[0].start);
  assert.throws(() => M.newItem(d, 'banana'), /Unknown item kind/);
});

test('new item ids never collide, even after many are added', () => {
  let d = sample();
  for (let i = 0; i < 30; i++) d = ok(M.addItem(d, 'feature', M.newItem(d, 'feature', { type: i % 2 ? 'T' : 'F' })));
  const ids = M.allItems(d).map((x) => x.item.id.toLowerCase());
  assert.equal(new Set(ids).size, ids.length);
});

test('addItem rejects invalid items', () => {
  const d = sample();
  const f = M.newItem(d, 'feature');
  f.end = '2030-01-01';
  isFail(M.addItem(d, 'feature', f), /single PI/);
  const dupe = M.newItem(d, 'epic');
  dupe.id = 'F1';
  isFail(M.addItem(d, 'epic', dupe), /Duplicate id/);
});

// ---------- updating and id renames ----------
test('updateItem changes fields and reports whether the id changed', () => {
  const d = sample();
  const r = M.updateItem(d, 'epic', 'EP1', { name: 'Portal 3' });
  assert.equal(r.ok, true);
  assert.equal(r.idChanged, false);
  assert.equal(M.findItem(r.data, 'epic', 'EP1').name, 'Portal 3');
});

test('renaming an epic id repoints every feature that supports it', () => {
  const d = sample();
  const before = d.features.filter((f) => f.epicIds.includes('EP1')).map((f) => f.id);
  const r = M.updateItem(d, 'epic', 'EP1', { id: 'PORTAL' });
  assert.equal(r.idChanged, true);
  assert.deepEqual(r.data.features.filter((f) => f.epicIds.includes('PORTAL')).map((f) => f.id), before);
  assert.equal(r.data.features.filter((f) => f.epicIds.includes('EP1')).length, 0);
  assert.deepEqual(M.validateRoadmap(r.data), []);
});

test('renaming a milestone id repoints every feature linked to it', () => {
  const d = sample();
  const before = d.features.filter((f) => f.milestoneId === 'M2').map((f) => f.id);
  assert.ok(before.length > 0);
  const r = M.updateItem(d, 'milestone', 'M2', { id: 'AUDIT' });
  assert.deepEqual(r.data.features.filter((f) => f.milestoneId === 'AUDIT').map((f) => f.id), before);
  assert.equal(r.data.features.filter((f) => f.milestoneId === 'M2').length, 0);
});

test('an id cannot be changed to one already used by any item type, in any case', () => {
  const d = sample();
  isFail(M.updateItem(d, 'epic', 'EP1', { id: 'ep2' }), /already used/);
  isFail(M.updateItem(d, 'feature', 'F1', { id: 'M1' }), /already used/);
  isFail(M.updateItem(d, 'milestone', 'M1', { id: 'F1' }), /already used/);
  isFail(M.updateItem(d, 'epic', 'EP1', { id: 'bad id' }), /no spaces/);
  isFail(M.updateItem(d, 'epic', 'EP1', { id: '' }), /required/);
});

test('an item may change the case of its own id', () => {
  const d = sample();
  const r = M.updateItem(d, 'epic', 'EP1', { id: 'ep1' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.features.find((f) => f.id === 'F1').epicIds, ['ep1', 'EP4']);
});

test('swapping ids between two items needs an intermediate step (and is refused directly)', () => {
  const d = sample();
  isFail(M.updateItem(d, 'epic', 'EP1', { id: 'EP2' }), /already used/);
});

test('updateItem rejects invalid changes and missing items', () => {
  const d = sample();
  isFail(M.updateItem(d, 'feature', 'F1', { end: '2030-01-01' }), /single PI/);
  isFail(M.updateItem(d, 'feature', 'F1', { fundingSourceId: 'NOPE' }), /funding source/);
  isFail(M.updateItem(d, 'epic', 'NOPE', { name: 'x' }), /no longer exists/);
});

test('Jira key is stored and can be duplicated', () => {
  const d = sample();
  const r = M.updateItem(d, 'feature', 'F1', { jiraKey: 'PORTAL-100' }); // same as EP1's
  assert.equal(r.ok, true);
});

// ---------- deleting ----------
test('deleting an epic removes it from features and keeps features that had other epics', () => {
  const d = sample();
  const r = ok(M.deleteItem(d, 'epic', 'EP4'));
  assert.equal(M.findItem(r, 'epic', 'EP4'), null);
  assert.deepEqual(M.findItem(r, 'feature', 'F1').epicIds, ['EP1']);
  assert.deepEqual(M.findItem(r, 'feature', 'F7').epicIds, []); // its only epic - allowed, now unlinked
});

test('deleteImpact warns which features would be left without an epic or lose a milestone', () => {
  const d = sample();
  assert.deepEqual(M.deleteImpact(d, 'epic', 'EP4').featuresLeftWithoutEpic, ['F7']);
  assert.deepEqual(M.deleteImpact(d, 'epic', 'EP1').featuresLeftWithoutEpic, ['F2', 'F3']);
  assert.deepEqual(M.deleteImpact(d, 'milestone', 'M2').featuresLosingMilestone, ['F2', 'F5']);
  assert.deepEqual(M.deleteImpact(d, 'feature', 'F1'), { featuresLeftWithoutEpic: [], featuresLosingMilestone: [] });
});

test('deleting a milestone unlinks features but keeps their need-by date', () => {
  const r = ok(M.deleteItem(sample(), 'milestone', 'M2'));
  const f = M.findItem(r, 'feature', 'F2');
  assert.equal(f.milestoneId, null);
  assert.equal(f.needBy, '2027-05-14');
});

test('deleting a feature and deleting a missing item', () => {
  const r = ok(M.deleteItem(sample(), 'feature', 'F1'));
  assert.equal(M.findItem(r, 'feature', 'F1'), null);
  isFail(M.deleteItem(sample(), 'feature', 'NOPE'), /no longer exists/);
});

// ---------- dragging ----------
test('dragging a feature in the single view snaps to sprints; other views snap to weeks', () => {
  const d = sample();
  const single = ok(M.dragItem(d, 'feature', 'F1', 'single', 'move', 5));
  assert.equal(M.findItem(single, 'feature', 'F1').start, '2026-10-15');
  const weeks = ok(M.dragItem(d, 'feature', 'F1', '3pi', 'move', 5));
  assert.equal(M.findItem(weeks, 'feature', 'F1').start, '2026-10-08');
  const prod = ok(M.dragItem(d, 'feature', 'F1', 'product', 'move', 5));
  assert.equal(M.findItem(prod, 'feature', 'F1').start, '2026-10-08');
});

test('dragging an epic always lands on whole PIs, in every view', () => {
  const d = sample();
  for (const view of ['single', '3pi', 'product']) {
    const r = ok(M.dragItem(d, 'epic', 'EP1', view, 'move', 45));
    const e = M.findItem(r, 'epic', 'EP1');
    assert.ok(d.pis.some((p) => p.start === e.start));
    assert.ok(d.pis.some((p) => p.end === e.end));
  }
});

test('dragging a milestone moves by day, never resizes, and is clamped to the allowed date range', () => {
  const d = sample();
  assert.equal(M.findItem(ok(M.dragItem(d, 'milestone', 'M1', '3pi', 'move', 10)), 'milestone', 'M1').date, '2027-02-01');
  isFail(M.dragItem(d, 'milestone', 'M1', '3pi', 'resize-end', 10), /can only be moved/);
  assert.equal(M.findItem(ok(M.dragItem(d, 'milestone', 'M1', '3pi', 'move', 999999)), 'milestone', 'M1').date, '2099-12-31');
  assert.equal(M.findItem(ok(M.dragItem(d, 'milestone', 'M1', '3pi', 'move', -999999)), 'milestone', 'M1').date, '2000-01-01');
});

test('a drag is computed from the dates the drag began with, so it is repeatable and reversible', () => {
  const d = sample();
  // M.findItem returns a detached copy (see tests/helpers/load.js), so set the dates on the data itself
  const f = d.features.find((x) => x.id === 'F2');
  f.start = '2027-02-01'; f.end = '2027-05-02'; // whole weeks in PI 08, so the round trip is exact
  const original = { start: f.start, end: f.end };
  const during = ok(M.dragItem(d, 'feature', 'F2', '3pi', 'move', 20, original));
  const further = ok(M.dragItem(during, 'feature', 'F2', '3pi', 'move', 35, original));
  const back = ok(M.dragItem(further, 'feature', 'F2', '3pi', 'move', 0, original));
  assert.equal(M.findItem(back, 'feature', 'F2').start, original.start);
  assert.equal(M.findItem(back, 'feature', 'F2').end, original.end);
});

test('dragging rejects a missing item and a non-integer delta', () => {
  const d = sample();
  isFail(M.dragItem(d, 'feature', 'NOPE', 'single', 'move', 1), /no longer exists/);
  isFail(M.dragItem(d, 'feature', 'F1', 'single', 'move', 1.5), /whole number/);
  isFail(M.dragItem(d, 'feature', 'F1', 'single', 'move', NaN), /whole number/);
});

test('random drags never produce invalid data (all views, all kinds, all modes)', () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  let d = sample();
  const views = ['single', '3pi', 'product'];
  const modes = ['move', 'resize-start', 'resize-end'];
  for (let i = 0; i < 1500; i++) {
    const kind = ['epic', 'feature', 'milestone'][rnd(3)];
    const list = d[kind === 'epic' ? 'epics' : kind === 'feature' ? 'features' : 'milestones'];
    const item = list[rnd(list.length)];
    const mode = kind === 'milestone' ? 'move' : modes[rnd(3)];
    const r = M.dragItem(d, kind, item.id, views[rnd(3)], mode, rnd(1200) - 600);
    assert.equal(r.ok, true, `step ${i}: ${JSON.stringify(r.errors)}`);
    d = r.data;
  }
  assert.deepEqual(M.validateRoadmap(d), []);
});

// ---------- PI changes ----------
test('previewPiChange reports what would move; setPis applies it', () => {
  const d = sample();
  const edited = d.pis.map((p) => ({ ...p }));
  edited[0].end = '2027-01-15'; // PI 07 gets shorter
  const prev = M.previewPiChange(d, edited);
  assert.equal(prev.ok, true);
  // EP4 ended 31 Jan, which is now in a gap after PI 07. Epics always end at a PI end, so it snaps to the
  // NEAREST PI end, which is PI 08's (31 May), not 15 Jan. This is the "epics are whole PIs" rule at work.
  assert.deepEqual(prev.epicsChanged.map((c) => [c.id, c.to.end]), [['EP4', '2027-05-31']]);
  assert.ok(prev.featuresChanged.some((c) => c.id === 'T1')); // ended 2027-01-29, now past the PI end
  const applied = ok(M.setPis(d, edited));
  assert.equal(M.findItem(applied, 'feature', 'T1').end, '2027-01-15');
  assert.equal(M.findItem(applied, 'epic', 'EP4').end, '2027-05-31');
  assert.deepEqual(M.validateRoadmap(applied), []);
});

test('changing nothing in the PIs changes nothing', () => {
  const d = sample();
  const prev = M.previewPiChange(d, d.pis);
  assert.deepEqual(prev.epicsChanged, []);
  assert.deepEqual(prev.featuresChanged, []);
  assert.deepEqual(ok(M.setPis(d, d.pis)), d);
});

test('invalid PI lists are rejected with reasons', () => {
  const d = sample();
  isFail(M.setPis(d, []), /At least one PI/);
  isFail(M.setPis(d, [{ name: 'A', start: '2027-01-01', end: '2027-01-31' }, { name: 'B', start: '2027-01-20', end: '2027-02-28' }]), /overlap/);
  assert.equal(M.previewPiChange(d, []).ok, false);
});

test('extending PI dates keeps every epic and feature valid', () => {
  const d = sample();
  const edited = d.pis.map((p, i) => ({ ...p, start: i === 1 ? '2027-01-20' : p.start, end: i === 0 ? '2027-01-19' : p.end }));
  const r = ok(M.setPis(d, edited));
  assert.deepEqual(M.validateRoadmap(r), []);
});

// ---------- funding sources ----------
test('funding sources can be renamed and recoloured; unused ones removed; used ones cannot be', () => {
  const d = sample();
  const list = d.fundingSources.map((f) => ({ ...f }));
  list[0].name = 'Build'; list[0].colour = '#AA00BB';
  const r = ok(M.setFundingSources(d, list));
  assert.equal(r.fundingSources[0].name, 'Build');
  assert.equal(r.fundingSources[0].colour, '#aa00bb'); // lower-cased
  // every sample source is in use, so add an unused one first, then remove it
  const withSpare = ok(M.setFundingSources(d, [...d.fundingSources, { id: 'FS6', name: 'B6', colour: '#123456' }]));
  assert.equal(withSpare.fundingSources.length, 6);
  const removed = ok(M.setFundingSources(withSpare, withSpare.fundingSources.filter((f) => f.id !== 'FS6')));
  assert.equal(removed.fundingSources.length, 5);
});

test('removing a used funding source is refused and says who uses it', () => {
  const d = sample();
  isFail(M.setFundingSources(d, d.fundingSources.filter((f) => f.id !== 'FS1')), /still used by EP1/);
  isFail(M.setFundingSources(d, d.fundingSources.filter((f) => f.id !== 'FS5')), /still used by F10/);
  isFail(M.setFundingSources(d, []), /At least one/);
});

test('funding source names must stay unique and colours valid', () => {
  const d = sample();
  const dup = d.fundingSources.map((f) => ({ ...f }));
  dup[1].name = 'B1';
  isFail(M.setFundingSources(d, dup), /Duplicate funding source name/);
  const colour = d.fundingSources.map((f) => ({ ...f }));
  colour[0].colour = 'red';
  isFail(M.setFundingSources(d, colour), /colour/);
});

test('nextFundingSourceId never collides', () => {
  const d = sample();
  assert.equal(M.nextFundingSourceId(d), 'FS6');
  d.fundingSources.push({ id: 'FS6', name: 'B6', colour: '#000000' });
  assert.equal(M.nextFundingSourceId(d), 'FS7');
});

test('newItem: a feature or enabler is as long as the length option; epics and milestones ignore it', () => {
  const d = sample();
  assert.equal(M.newItem(d, 'feature').end, M.addDays(d.pis[0].start, 27), 'default is 2 sprints, as before M9');
  for (const len of M.NEW_FEATURE_LENGTHS) {
    const f = M.newItem(d, 'feature', { type: 'T', pi: 1, length: len });
    assert.equal(f.start, d.pis[1].start);
    assert.equal(f.end, M.newFeatureEnd(d.pis[1], len), len);
    ok(M.addItem(d, 'feature', f));
  }
  assert.deepEqual(M.newItem(d, 'epic', { pi: 1, length: '1sprint' }), M.newItem(d, 'epic', { pi: 1 }));
  assert.deepEqual(M.newItem(d, 'milestone', { pi: 1, length: '1sprint' }), M.newItem(d, 'milestone', { pi: 1 }));
});
