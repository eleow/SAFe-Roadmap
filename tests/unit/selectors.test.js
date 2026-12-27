'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

test('isLate and lateDays', () => {
  assert.equal(M.isLate({ end: '2027-05-28', needBy: '2027-05-14' }), true);
  assert.equal(M.lateDays({ end: '2027-05-28', needBy: '2027-05-14' }), 14);
  assert.equal(M.isLate({ end: '2027-05-14', needBy: '2027-05-14' }), false); // finishing ON the date is on time
  assert.equal(M.isLate({ end: '2027-05-13', needBy: '2027-05-14' }), false);
  assert.equal(M.isLate({ end: '2027-05-28', needBy: null }), false);
  assert.equal(M.isLate({ end: '2027-05-28', needBy: '' }), false);
  assert.equal(M.lateDays({ end: '2027-05-10', needBy: '2027-05-14' }), 0);
  assert.equal(M.lateDays({ end: '2027-05-28' }), 0);
});

test('in the sample data F5 is late and F2 is not', () => {
  const d = sample();
  assert.equal(M.isLate(M.findItem(d, 'feature', 'F5')), true); // ends 28 May, needed by 14 May
  assert.equal(M.isLate(M.findItem(d, 'feature', 'F2')), false);
});

test('linkedItems: epic -> its features; feature -> its epics and milestone; milestone -> its features', () => {
  const d = sample();
  assert.deepEqual(M.linkedItems(d, 'epic', 'EP4').map((x) => x.id), ['F1', 'F7']);
  assert.deepEqual(M.linkedItems(d, 'feature', 'F2'), [{ kind: 'epic', id: 'EP1' }, { kind: 'milestone', id: 'M2' }]);
  assert.deepEqual(M.linkedItems(d, 'feature', 'F1'), [{ kind: 'epic', id: 'EP1' }, { kind: 'epic', id: 'EP4' }]);
  assert.deepEqual(M.linkedItems(d, 'milestone', 'M2').map((x) => x.id), ['F2', 'F5']);
  assert.deepEqual(M.linkedItems(d, 'feature', 'NOPE'), []);
  assert.deepEqual(M.linkedItems(d, 'banana', 'x'), []);
});

test('linkedItems is symmetric: if an epic lists a feature, that feature lists the epic', () => {
  const d = sample();
  for (const e of d.epics) {
    for (const link of M.linkedItems(d, 'epic', e.id)) {
      assert.ok(M.linkedItems(d, 'feature', link.id).some((x) => x.kind === 'epic' && x.id === e.id));
    }
  }
});

test('packLanes: no two features in the same lane overlap, and the result is deterministic', () => {
  const d = sample();
  const a = M.packLanes(d.features);
  const b = M.packLanes([...d.features].reverse());
  assert.deepEqual(a, b);
  for (const x of d.features) {
    for (const y of d.features) {
      if (x.id < y.id && a.lanes[x.id] === a.lanes[y.id]) {
        assert.ok(x.end < y.start || y.end < x.start, `${x.id} and ${y.id} overlap in lane ${a.lanes[x.id]}`);
      }
    }
  }
  assert.ok(a.count >= 1);
  assert.equal(Math.max(...Object.values(a.lanes)) + 1, a.count);
});

test('packLanes: a feature can start the day after another ends but not the same day', () => {
  const next = M.packLanes([{ id: 'A', start: '2027-01-01', end: '2027-01-10' }, { id: 'B', start: '2027-01-11', end: '2027-01-20' }]);
  assert.equal(next.count, 1);
  const same = M.packLanes([{ id: 'A', start: '2027-01-01', end: '2027-01-10' }, { id: 'B', start: '2027-01-10', end: '2027-01-20' }]);
  assert.equal(same.count, 2);
});

test('packLanes on no features gives one empty lane', () => {
  assert.deepEqual(M.packLanes([]), { lanes: {}, count: 1 });
});

test('packEpicLanes: epics in different PIs share a lane, epics in the same PI do not', () => {
  const r = M.packEpicLanes([
    { id: 'A', start: '2027-01-01', end: '2027-03-31' },
    { id: 'B', start: '2027-04-01', end: '2027-06-30' },
    { id: 'C', start: '2027-07-01', end: '2027-09-30' }
  ]);
  assert.deepEqual(r, { lanes: { A: 0, B: 0, C: 0 }, count: 1 });
  const same = M.packEpicLanes([
    { id: 'A', start: '2027-01-01', end: '2027-03-31' },
    { id: 'B', start: '2027-01-01', end: '2027-03-31' }
  ]);
  assert.equal(same.count, 2);
});

test('packEpicLanes: epics starting in the same PI keep list order, whatever their ids', () => {
  const r = M.packEpicLanes([
    { id: 'Z', start: '2027-01-01', end: '2027-03-31' },
    { id: 'M', start: '2027-01-01', end: '2027-03-31' },
    { id: 'A', start: '2027-01-01', end: '2027-03-31' }
  ]);
  assert.deepEqual(r.lanes, { Z: 0, M: 1, A: 2 });
});

test('packEpicLanes: an epic spanning several PIs goes by start date, not list order', () => {
  // listed: late long epic first, then an epic in the first PI, then one in the second PI
  const r = M.packEpicLanes([
    { id: 'LONG', start: '2027-04-01', end: '2027-09-30' },
    { id: 'P1', start: '2027-01-01', end: '2027-03-31' },
    { id: 'P2', start: '2027-04-01', end: '2027-06-30' }
  ]);
  assert.equal(r.lanes.P1, 0);   // earliest start is placed first, in the top lane
  assert.equal(r.lanes.LONG, 0); // starts after P1 ends, so it shares the lane
  assert.equal(r.lanes.P2, 1);   // same start as LONG but listed later, so it goes below
  assert.equal(r.count, 2);
});

test('packEpicLanes: a PI-long epic and the ones it overlaps never share a lane', () => {
  const r = M.packEpicLanes([
    { id: 'A', start: '2027-01-01', end: '2027-06-30' },
    { id: 'B', start: '2027-04-01', end: '2027-06-30' },
    { id: 'C', start: '2027-07-01', end: '2027-09-30' }
  ]);
  assert.notEqual(r.lanes.A, r.lanes.B);
  assert.equal(r.lanes.C, 0);
  assert.deepEqual(M.packEpicLanes([]), { lanes: {}, count: 1 });
});

test('piCountForView and viewRange', () => {
  assert.equal(M.piCountForView('single'), 1);
  assert.equal(M.piCountForView('3pi'), 3);
  assert.equal(M.piCountForView('product'), 6);
  assert.equal(M.piCountForView('product', 12), 12);
  assert.equal(M.piCountForView('product', 99), 12); // clamped
  assert.equal(M.piCountForView('product', 1), 3);
  assert.throws(() => M.piCountForView('wide'), /Unknown view/);

  const d = sample();
  assert.deepEqual(M.viewRange(d.pis, 'single', 2), { startIndex: 2, count: 1, start: '2027-06-01', end: '2027-09-30' });
  assert.deepEqual(M.viewRange(d.pis, '3pi', 1), { startIndex: 1, count: 3, start: '2027-02-01', end: '2028-01-31' });
  assert.equal(M.viewRange(d.pis, '3pi', 5).startIndex, 3); // pulled back so it never runs past the last PI
  assert.equal(M.viewRange(d.pis, 'single', -4).startIndex, 0);
  assert.equal(M.viewRange(d.pis, 'single', 'x').startIndex, 0);
  assert.equal(M.viewRange(d.pis.slice(0, 2), 'product', 0).count, 2); // fewer PIs than the view wants
  assert.throws(() => M.viewRange([], 'single', 0), /no PIs/);
});

test('intersectsRange is true for any overlap, including touching the edges', () => {
  const r = { start: '2027-02-01', end: '2027-05-31' };
  assert.equal(M.intersectsRange(r, '2027-01-01', '2027-02-01'), true);
  assert.equal(M.intersectsRange(r, '2027-05-31', '2027-07-01'), true);
  assert.equal(M.intersectsRange(r, '2027-01-01', '2027-01-31'), false);
  assert.equal(M.intersectsRange(r, '2027-06-01', '2027-06-30'), false);
  assert.equal(M.intersectsRange(r, '2027-03-01', '2027-03-02'), true);
});
