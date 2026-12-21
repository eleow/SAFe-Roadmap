'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const item = (d, kind, id) => M.findItem(d, kind, id);

// ---------- pointer to days ----------
test('pixelsToDays rounds to whole days for the track width and the days shown', () => {
  assert.equal(M.pixelsToDays(100, 1000, 100), 10);
  assert.equal(M.pixelsToDays(-100, 1000, 100), -10);
  assert.equal(M.pixelsToDays(14, 1000, 100), 1);   // 1.4 days
  assert.equal(M.pixelsToDays(16, 1000, 100), 2);   // 1.6 days
  assert.ok(Object.is(M.pixelsToDays(-1, 1000, 100), 0), 'no -0');
});

test('pixelsToDays is 0 for a track that has no size yet, or nonsense input', () => {
  assert.equal(M.pixelsToDays(50, 0, 100), 0);
  assert.equal(M.pixelsToDays(50, 1000, 0), 0);
  assert.equal(M.pixelsToDays(NaN, 1000, 100), 0);
});

test('a press only becomes a drag after a few pixels sideways', () => {
  assert.equal(M.isDragDistance(0), false);
  assert.equal(M.isDragDistance(M.DRAG_THRESHOLD_PX), false);
  assert.equal(M.isDragDistance(M.DRAG_THRESHOLD_PX + 1), true);
  assert.equal(M.isDragDistance(-(M.DRAG_THRESHOLD_PX + 1)), true);
});

test('milestones only move; epics and features move and resize', () => {
  assert.equal(M.allowedDragMode('milestone', 'move'), true);
  assert.equal(M.allowedDragMode('milestone', 'resize-end'), false);
  for (const kind of ['epic', 'feature']) {
    for (const mode of ['move', 'resize-start', 'resize-end']) assert.equal(M.allowedDragMode(kind, mode), true);
  }
  assert.equal(M.allowedDragMode('feature', 'spin'), false);
  assert.equal(M.allowedDragMode('pi', 'move'), false);
});

// ---------- previews ----------
test('dragPreview leaves its input alone and returns valid data', () => {
  const d = sample();
  const r = untouched(assert, d, () => M.dragPreview(d, 'feature', 'F2', 'single', 'move', 14));
  assert.equal(r.ok, true);
  assert.deepEqual(M.validateRoadmap(r.data), []);
});

test('dragPreview reports whether the item actually changed', () => {
  const d = sample();
  // F2 ends mid-week, so in the 3-PI view even a drag back to the start snaps it (and counts)
  assert.equal(M.dragPreview(d, 'feature', 'F2', '3pi', 'move', 0).changed, true);
  assert.equal(item(M.dragPreview(d, 'feature', 'F2', '3pi', 'move', 0).data, 'feature', 'F2').end, '2027-05-02');
  // F2 is off the sprint grid, so in the single view even a drag back to the start snaps it (and counts)
  assert.equal(M.dragPreview(d, 'feature', 'F2', 'single', 'move', 0).changed, true);
  assert.equal(M.dragPreview(d, 'feature', 'F2', 'single', 'move', 14).changed, true);
  assert.equal(M.dragPreview(d, 'milestone', 'M1', '3pi', 'move', 0).changed, false);
  assert.equal(M.dragPreview(d, 'milestone', 'M1', '3pi', 'move', 3).changed, true);
  assert.equal(item(M.dragPreview(d, 'milestone', 'M1', '3pi', 'move', 3).data, 'milestone', 'M1').date, '2027-01-25');
});

test('a whole drag is computed from where it began, so moving back returns the item exactly', () => {
  const d = sample();
  // M.findItem returns a detached copy (see tests/helpers/load.js), so set the dates on the data itself
  const f = d.features.find((x) => x.id === 'F2');
  f.start = '2027-02-01'; f.end = '2027-05-02'; // whole weeks in PI 08, so the round trip is exact
  const o = { start: f.start, end: f.end };
  const mid = M.dragPreview(d, 'feature', 'F2', '3pi', 'move', 20, o).data;
  const back = M.dragPreview(mid, 'feature', 'F2', '3pi', 'move', 0, o);
  assert.deepEqual(item(back.data, 'feature', 'F2'), item(d, 'feature', 'F2'));
  assert.equal(back.changed, false);
});

test('dragPreview refuses gestures the item does not allow', () => {
  const d = sample();
  const r = M.dragPreview(d, 'milestone', 'M1', 'single', 'resize-start', 5);
  assert.equal(r.ok, false);
  assert.equal(M.dragPreview(d, 'feature', 'NOPE', 'single', 'move', 5).ok, false);
});

test('epic drags land on whole PIs; feature drags in the single view land on whole sprints', () => {
  const d = sample();
  const e = item(M.dragPreview(d, 'epic', 'EP1', '3pi', 'move', 125).data, 'epic', 'EP1');
  assert.deepEqual([e.start, e.end], ['2027-02-01', '2027-09-30']);
  const f = item(M.dragPreview(d, 'feature', 'F2', 'single', 'resize-end', 10).data, 'feature', 'F2');
  const grid = M.sprintGrid(d.pis).map((s) => M.isoFromDay(s.e));
  assert.ok(grid.includes(f.end), f.end + ' is a sprint end');
});

// ---------- "Shortened to fit" notice ----------
function withShortPi() {
  const d = sample();
  // PI 09 becomes one month long; its features and the epic ending there are moved out of the way first
  d.features = d.features.filter((f) => f.start < '2027-06-01');
  d.epics = d.epics.filter((e) => e.end < '2027-06-01');
  const kept = d.epics.map((e) => e.id);
  d.features.forEach((f) => { f.epicIds = f.epicIds.filter((id) => kept.includes(id)); });
  d.pis = d.pis.slice(0, 2).concat([{ name: 'PI 09', start: '2027-06-01', end: '2027-06-30', sprintWeeks: 2 }]);
  assert.deepEqual(M.validateRoadmap(d), [], 'test data is valid');
  return d;
}

test('a feature moved into a PI shorter than itself fills that PI and says so', () => {
  for (const view of ['single', '3pi']) {
    const d = withShortPi();
    const r = M.dragPreview(d, 'feature', 'F5', view, 'move', 120);
    const f = item(r.data, 'feature', 'F5');
    assert.deepEqual([f.start, f.end], ['2027-06-01', '2027-06-30'], view);
    assert.match(r.notice, /^Shortened to fit PI 09\./, view);
  }
});

test('no notice for ordinary moves, resizes, epics or milestones', () => {
  const d = withShortPi();
  assert.equal(M.dragPreview(d, 'feature', 'F5', '3pi', 'move', 2).notice, '');
  assert.equal(M.dragPreview(d, 'feature', 'F5', '3pi', 'resize-end', -30).notice, '');
  assert.equal(M.dragPreview(d, 'epic', 'EP1', '3pi', 'move', 120).notice, '');
  assert.equal(M.dragPreview(d, 'milestone', 'M1', '3pi', 'move', 120).notice, '');
});

test('the notice is only ever for moves, even when a resize result happens to fill the PI', () => {
  const P = sample().pis;
  const before = { start: '2027-01-01', end: '2027-07-01' };
  const after = { start: '2027-02-01', end: '2027-05-31' }; // all of PI 08, and shorter
  assert.match(M.shortenedNotice(P, 'feature', 'move', before, after), /^Shortened to fit PI 08\./);
  assert.equal(M.shortenedNotice(P, 'feature', 'resize-end', before, after), '');
  assert.equal(M.shortenedNotice(P, 'feature', 'resize-start', before, after), '');
});

test('losing the leftover days of a long sprint or week is ordinary snapping, not "shortened to fit"', () => {
  const d = sample();
  const f = d.features.find((x) => x.id === 'F1');
  f.start = '2027-05-10'; f.end = '2027-05-17'; // the 8-day last week of S7 in PI 08
  const w = M.dragPreview(d, 'feature', 'F1', '3pi', 'move', 8);
  assert.deepEqual([item(w.data, 'feature', 'F1').start, item(w.data, 'feature', 'F1').end], ['2027-05-18', '2027-05-24']);
  assert.equal(w.notice, '');
  f.start = '2026-12-24'; f.end = '2027-01-17'; // S7 of PI 07, 25 days
  const s = M.dragPreview(d, 'feature', 'F1', 'single', 'move', -14);
  assert.deepEqual([item(s.data, 'feature', 'F1').start, item(s.data, 'feature', 'F1').end], ['2026-12-10', '2026-12-23']);
  assert.equal(s.notice, '');
});

test('sprint snapping of an off-grid feature lengthens it to whole sprints, so it is never reported as shortened', () => {
  const d = sample();
  for (const id of ['F1', 'F2', 'F7', 'F10', 'T1']) {
    const before = item(d, 'feature', id);
    for (const delta of [-20, -1, 0, 1, 20]) {
      const r = M.dragPreview(d, 'feature', id, 'single', 'move', delta);
      const f = item(r.data, 'feature', id);
      assert.ok(M.dayNumber(f.end) - M.dayNumber(f.start) >= M.dayNumber(before.end) - M.dayNumber(before.start), id + ' ' + delta);
      assert.equal(r.notice, '', id + ' ' + delta);
    }
  }
});
