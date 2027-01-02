'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, pis, untouched } = require('../helpers/fixtures');

const P = pis(); // PI 07 (2026-10-01..2027-01-31) .. PI 12

// ---------- sprints ----------
test('sprints exactly fill every PI with no gaps or overlaps', () => {
  for (const pi of P) {
    const sp = M.sprintsOf(pi);
    assert.equal(sp[0].start, pi.start);
    assert.equal(sp[sp.length - 1].end, pi.end);
    for (let i = 1; i < sp.length; i++) assert.equal(M.addDays(sp[i - 1].end, 1), sp[i].start);
  }
});

test('the last sprint of a PI is the IP sprint and it is the only one', () => {
  for (const pi of P) {
    const sp = M.sprintsOf(pi);
    assert.equal(sp.filter((s) => s.ip).length, 1);
    assert.equal(sp[sp.length - 1].ip, true);
    assert.equal(sp[sp.length - 1].number, null);
    assert.equal(M.daysBetween(sp[sp.length - 1].start, sp[sp.length - 1].end) + 1, 14);
  }
});

test('PI 07 layout: 7 delivery sprints (the last absorbs leftover days) then the IP sprint', () => {
  const sp = M.sprintsOf(P[0]);
  assert.equal(sp.length, 8);
  assert.deepEqual(sp[0], { number: 1, ip: false, start: '2026-10-01', end: '2026-10-14' });
  assert.deepEqual(sp[6], { number: 7, ip: false, start: '2026-12-24', end: '2027-01-17' });
  assert.deepEqual(sp[7], { number: null, ip: true, start: '2027-01-18', end: '2027-01-31' });
});

test('sprint length follows sprintWeeks', () => {
  const pi = { name: 'X', start: '2027-01-04', end: '2027-04-04', sprintWeeks: 3 };
  const sp = M.sprintsOf(pi);
  assert.equal(M.daysBetween(sp[0].start, sp[0].end) + 1, 21);
  assert.equal(M.daysBetween(sp[sp.length - 1].start, sp[sp.length - 1].end) + 1, 21);
});

test('missing sprintWeeks defaults to 2 weeks', () => {
  const a = M.sprintsOf({ name: 'X', start: '2027-01-04', end: '2027-04-04' });
  const b = M.sprintsOf({ name: 'X', start: '2027-01-04', end: '2027-04-04', sprintWeeks: 2 });
  assert.deepEqual(a, b);
});

test('a PI that cannot hold a delivery sprint plus an IP sprint has no IP sprint', () => {
  const tooShort = { name: 'X', start: '2027-01-04', end: '2027-01-31', sprintWeeks: 2 }; // 28 days = exactly 2 sprints
  assert.equal(M.sprintsOf(tooShort).some((s) => s.ip), true);
  const shorter = { name: 'X', start: '2027-01-04', end: '2027-01-30', sprintWeeks: 2 }; // 27 days
  assert.equal(M.sprintsOf(shorter).some((s) => s.ip), false);
  assert.equal(M.ipSprintOf(shorter), null);
  const sp = M.sprintsOf(shorter);
  assert.equal(sp[0].start, '2027-01-04');
  assert.equal(sp[sp.length - 1].end, '2027-01-30');
});

test('a one-day PI still produces a valid single sprint', () => {
  const sp = M.sprintsOf({ name: 'X', start: '2027-01-04', end: '2027-01-04', sprintWeeks: 2 });
  assert.equal(sp.length, 1);
  assert.equal(sp[0].start, '2027-01-04');
  assert.equal(sp[0].end, '2027-01-04');
});

test('every PI length from 1 to 400 days gives sprints that exactly fill it', () => {
  for (let days = 1; days <= 400; days++) {
    for (const w of [1, 2, 3, 6]) {
      const pi = { name: 'X', start: '2027-01-04', end: M.addDays('2027-01-04', days - 1), sprintWeeks: w };
      const sp = M.sprintsOf(pi);
      assert.equal(sp[0].start, pi.start, `${days}d/${w}w`);
      assert.equal(sp[sp.length - 1].end, pi.end, `${days}d/${w}w`);
      for (let i = 1; i < sp.length; i++) assert.equal(M.addDays(sp[i - 1].end, 1), sp[i].start, `${days}d/${w}w`);
    }
  }
});

// ---------- IP warning ----------
test('overlapsIpSprint: only work touching the IP sprint warns', () => {
  assert.equal(M.overlapsIpSprint(P, { start: '2026-10-12', end: '2027-01-29' }), true); // T1
  assert.equal(M.overlapsIpSprint(P, { start: '2026-10-05', end: '2026-12-18' }), false); // F1
  assert.equal(M.overlapsIpSprint(P, { start: '2027-01-18', end: '2027-01-18' }), true); // first IP day
  assert.equal(M.overlapsIpSprint(P, { start: '2027-01-17', end: '2027-01-17' }), false); // day before IP
  assert.equal(M.overlapsIpSprint(P, { start: '2027-01-31', end: '2027-01-31' }), true); // last IP day
});

test('overlapsIpSprint is false when the start is in no PI', () => {
  assert.equal(M.overlapsIpSprint(P, { start: '2025-01-01', end: '2025-01-05' }), false);
});

// ---------- finding PIs ----------
test('piIndexContaining finds boundaries and gaps', () => {
  assert.equal(M.piIndexContaining(P, '2026-10-01'), 0);
  assert.equal(M.piIndexContaining(P, '2027-01-31'), 0);
  assert.equal(M.piIndexContaining(P, '2027-02-01'), 1);
  assert.equal(M.piIndexContaining(P, '2026-09-30'), -1);
  const gappy = [{ name: 'A', start: '2027-01-01', end: '2027-01-31' }, { name: 'B', start: '2027-03-01', end: '2027-03-31' }];
  assert.equal(M.piIndexContaining(gappy, '2027-02-15'), -1);
});

test('nearestPiIndex picks the closest PI and handles an empty list', () => {
  assert.equal(M.nearestPiIndex(P, '2020-01-01'), 0);
  assert.equal(M.nearestPiIndex(P, '2035-01-01'), P.length - 1);
  assert.equal(M.nearestPiIndex([], '2027-01-01'), -1);
});

test('piLabelForRange names one PI, a span, or a gap', () => {
  assert.equal(M.piLabelForRange(P, '2026-10-05', '2026-12-18'), 'PI 07');
  assert.equal(M.piLabelForRange(P, '2026-10-01', '2027-05-31'), 'PI 07 - PI 08');
  assert.equal(M.piLabelForRange(P, '2020-01-01', '2020-02-01'), 'between PIs');
});

// ---------- snapping: features in the single view (sprints) ----------
const grid = (pi) => M.sprintsOf(pi);
const onGrid = (s, e) => {
  const all = P.flatMap((pi) => grid(pi));
  return all.some((x) => x.start === s) && all.some((x) => x.end === e);
};

test('single view: moving snaps to whole sprints and keeps the length in sprints', () => {
  for (let delta = -400; delta <= 400; delta += 3) {
    const r = M.snapFeatureToSprints(P, 'move', '2026-10-15', '2026-11-25', delta); // S2..S4 (3 sprints)
    assert.ok(onGrid(r.start, r.end), `delta ${delta}: ${r.start}..${r.end}`);
    const pi = M.piIndexContaining(P, r.start);
    assert.ok(pi >= 0 && r.end <= P[pi].end, `delta ${delta} left its PI`);
  }
});

test('single view: a small move snaps to the nearest sprint start', () => {
  const r = M.snapFeatureToSprints(P, 'move', '2026-10-05', '2026-12-18', 5); // F1
  assert.equal(r.start, '2026-10-15');
});

test('single view: moving far right lands in a later PI, never straddling two', () => {
  const r = M.snapFeatureToSprints(P, 'move', '2026-10-05', '2026-12-18', 120);
  assert.equal(M.piIndexContaining(P, r.start), 1);
  assert.equal(M.piIndexContaining(P, r.end), 1);
});

test('single view: resizing right clamps at the end of the PI and never shrinks below one sprint', () => {
  assert.equal(M.snapFeatureToSprints(P, 'resize-end', '2026-10-01', '2026-12-18', 500).end, '2027-01-31');
  const tiny = M.snapFeatureToSprints(P, 'resize-end', '2026-10-01', '2026-12-18', -500);
  assert.equal(tiny.start, '2026-10-01');
  assert.equal(tiny.end, '2026-10-14');
});

test('single view: resizing left clamps at the start of the PI and the end stays exactly where it was', () => {
  const r = M.snapFeatureToSprints(P, 'resize-start', '2026-10-05', '2026-12-18', -100);
  assert.equal(r.start, '2026-10-01');
  assert.equal(r.end, '2026-12-18'); // off the sprint grid, but it was not the edge being dragged
});

test('single view: resizing an off-sprint feature snaps only the dragged edge', () => {
  // F10 (2026-11-04..2026-12-09) is off the sprint grid at both ends
  assert.deepEqual(M.snapFeatureToSprints(P, 'resize-end', '2026-11-04', '2026-12-09', 14), { start: '2026-11-04', end: '2026-12-23' });
  assert.deepEqual(M.snapFeatureToSprints(P, 'resize-start', '2026-11-04', '2026-12-09', -14), { start: '2026-10-15', end: '2026-12-09' });
});

test('single view: an off-sprint feature snaps entirely on its first move', () => {
  const r = M.snapFeatureToSprints(P, 'move', '2026-11-04', '2026-12-09', 0); // F10
  assert.ok(onGrid(r.start, r.end));
});

test('snapping does not change its inputs and is repeatable', () => {
  const a = M.snapFeatureToSprints(P, 'move', '2026-10-15', '2026-11-25', 40);
  const b = M.snapFeatureToSprints(P, 'move', '2026-10-15', '2026-11-25', 40);
  assert.deepEqual(a, b);
  untouched(assert, P, () => M.snapFeatureToSprints(P, 'move', '2026-10-15', '2026-11-25', 40));
});

test('an unknown drag mode is rejected', () => {
  assert.throws(() => M.snapFeatureToSprints(P, 'wiggle', '2026-10-15', '2026-11-25', 1), /drag mode/);
  assert.throws(() => M.snapFeatureToWeeks(P, 'wiggle', '2026-10-15', '2026-11-25', 1), /drag mode/);
  assert.throws(() => M.moveEpic(P, 'wiggle', '2026-10-01', '2027-01-31', 1), /drag mode/);
});

// ---------- snapping: features in other views (weeks) ----------
// Weeks are counted from each sprint start, so week edges always line up with sprint edges. In PI 07:
// Oct 1-7, Oct 8-14, ... Dec 24-30, Dec 31-Jan 6, Jan 7-17 (11 days: S7 holds the leftover days),
// then the IP sprint Jan 18-24, Jan 25-31.
test('week grid: weeks exactly fill every PI, are never shorter than 7 days, and line up with every sprint edge', () => {
  const grid = M.weekGrid(P);
  P.forEach((pi, i) => {
    const own = grid.filter((w) => w.piIndex === i);
    assert.equal(M.isoFromDay(own[0].s), pi.start);
    assert.equal(M.isoFromDay(own[own.length - 1].e), pi.end);
    for (let k = 1; k < own.length; k++) assert.equal(own[k].s, own[k - 1].e + 1, pi.name + ' has a gap or overlap');
    for (const w of own) assert.ok(w.e - w.s + 1 >= 7 && w.e - w.s + 1 <= 13, pi.name + ' week of ' + (w.e - w.s + 1) + ' days');
    const starts = own.map((w) => M.isoFromDay(w.s));
    for (const sp of M.sprintsOf(pi)) assert.ok(starts.includes(sp.start), pi.name + ' sprint ' + sp.start + ' is not a week start');
  });
  assert.deepEqual(grid.filter((w) => w.piIndex === 0).slice(-3).map((w) => [M.isoFromDay(w.s), M.isoFromDay(w.e)]),
    [['2027-01-07', '2027-01-17'], ['2027-01-18', '2027-01-24'], ['2027-01-25', '2027-01-31']]);
});

test('week view: a move snaps to whole weeks inside one PI', () => {
  const r = M.snapFeatureToWeeks(P, 'move', '2026-10-05', '2026-12-18', 10);
  assert.deepEqual(r, { start: '2026-10-15', end: '2027-01-06' });
});

test('week view: a move is clamped so the feature never leaves its PI', () => {
  const r = M.snapFeatureToWeeks(P, 'move', '2026-10-05', '2026-12-18', 60);
  assert.deepEqual(r, { start: '2026-11-05', end: '2027-01-31' });
});

test('week view: moving to a later PI works and a feature longer than the PI is shortened', () => {
  const r = M.snapFeatureToWeeks(P, 'move', '2026-10-05', '2026-12-18', 130);
  assert.equal(M.piIndexContaining(P, r.start), 1);
  assert.equal(M.piIndexContaining(P, r.end), 1);
});

test('week view: a feature planned in the IP sprint stays exactly in the IP sprint', () => {
  assert.deepEqual(M.snapFeatureToWeeks(P, 'move', '2027-01-18', '2027-01-31', 0), { start: '2027-01-18', end: '2027-01-31' });
  assert.deepEqual(M.snapFeatureToWeeks(P, 'move', '2027-01-18', '2027-01-31', 3), { start: '2027-01-18', end: '2027-01-31' });
});

test('week view: a one-week feature is never shrunk below a week, wherever it is moved', () => {
  for (let delta = -200; delta <= 400; delta++) {
    const r = M.snapFeatureToWeeks(P, 'move', '2026-10-08', '2026-10-14', delta);
    assert.ok(M.daysBetween(r.start, r.end) + 1 >= 7, `delta ${delta}: ${r.start}..${r.end}`);
  }
});

test('week view: resizing snaps only the dragged edge, never crosses the other, and never leaves the PI', () => {
  // 2026-10-05..2026-12-18 is off the week grid at both ends
  assert.deepEqual(M.snapFeatureToWeeks(P, 'resize-end', '2026-10-05', '2026-12-18', 7), { start: '2026-10-05', end: '2026-12-23' });
  assert.deepEqual(M.snapFeatureToWeeks(P, 'resize-end', '2026-10-05', '2026-12-18', 999), { start: '2026-10-05', end: '2027-01-31' });
  assert.deepEqual(M.snapFeatureToWeeks(P, 'resize-end', '2026-10-05', '2026-12-18', -999), { start: '2026-10-05', end: '2026-10-07' });
  assert.deepEqual(M.snapFeatureToWeeks(P, 'resize-start', '2026-10-05', '2026-12-18', -999), { start: '2026-10-01', end: '2026-12-18' });
  assert.deepEqual(M.snapFeatureToWeeks(P, 'resize-start', '2026-10-05', '2026-12-18', 999), { start: '2026-12-17', end: '2026-12-18' });
});

test('fitFeatureToPi pulls dates inside the nearest PI', () => {
  assert.deepEqual(M.fitFeatureToPi(P, '2026-10-05', '2027-03-01'), { start: '2026-10-05', end: '2027-01-31' });
  assert.deepEqual(M.fitFeatureToPi(P, '2026-09-01', '2026-09-10'), { start: '2026-10-01', end: '2026-10-01' });
  assert.deepEqual(M.fitFeatureToPi([], '2026-10-05', '2026-10-06'), { start: '2026-10-05', end: '2026-10-06' });
});

// ---------- snapping: epics ----------
test('epics: results always start at a PI start and end at a PI end', () => {
  const starts = new Set(P.map((p) => p.start));
  const ends = new Set(P.map((p) => p.end));
  for (const mode of ['move', 'resize-start', 'resize-end']) {
    for (let delta = -500; delta <= 500; delta += 7) {
      const r = M.moveEpic(P, mode, '2026-10-01', '2027-05-31', delta);
      assert.ok(starts.has(r.start), `${mode} ${delta} start ${r.start}`);
      assert.ok(ends.has(r.end), `${mode} ${delta} end ${r.end}`);
      assert.ok(r.start <= r.end, `${mode} ${delta} ordering`);
    }
  }
});

test('epics: moving keeps the length in PIs and stays within the available PIs', () => {
  const r = M.moveEpic(P, 'move', '2026-10-01', '2027-05-31', 130); // 2 PIs long, moved one PI later
  assert.deepEqual(r, { start: '2027-02-01', end: '2027-09-30' });
  const far = M.moveEpic(P, 'move', '2026-10-01', '2027-05-31', 5000);
  assert.equal(far.end, P[P.length - 1].end);
  assert.equal(M.piLabelForRange(P, far.start, far.end), 'PI 11 - PI 12');
});

test('epics: resizing never makes the epic end before it starts', () => {
  const r = M.moveEpic(P, 'resize-end', '2026-10-01', '2027-05-31', -999);
  assert.deepEqual(r, { start: '2026-10-01', end: '2027-01-31' });
  const l = M.moveEpic(P, 'resize-start', '2026-10-01', '2027-05-31', 9999);
  assert.deepEqual(l, { start: '2027-02-01', end: '2027-05-31' });
});

test('snapEpicToPis snaps typed or stale dates to whole PIs and fixes reversed ranges', () => {
  assert.deepEqual(M.snapEpicToPis(P, '2026-10-15', '2027-02-10'), { start: '2026-10-01', end: '2027-05-31' });
  assert.deepEqual(M.snapEpicToPis(P, '2027-03-01', '2026-10-05'), { start: '2027-02-01', end: '2027-05-31' });
});

// ---------- length of a new feature or enabler (M9 setting) ----------
test('newFeatureEnd: each length in PI 07 (2-week sprints, 7 delivery sprints and an IP sprint)', () => {
  const pi = P[0]; // 2026-10-01..2027-01-31, IP sprint 2027-01-18..31
  assert.equal(M.newFeatureEnd(pi, '1sprint'), '2026-10-14');
  assert.equal(M.newFeatureEnd(pi, '2sprints'), '2026-10-28');
  assert.equal(M.newFeatureEnd(pi, 'halfpi'), '2026-11-11');   // 7 / 2 rounded down = 3 sprints
  assert.equal(M.newFeatureEnd(pi, '1pi'), '2027-01-17');      // up to, not into, the IP sprint
});

test('newFeatureEnd: 2 sprints is the old 28 days whenever sprint 2 is an ordinary 2-week sprint', () => {
  for (const pi of P) assert.equal(M.newFeatureEnd(pi, '2sprints'), M.addDays(pi.start, 27), pi.name);
});

test('newFeatureEnd: follows the sprint grid for other sprint lengths', () => {
  const pi = { name: 'X', start: '2027-03-01', end: '2027-06-27', sprintWeeks: 3 }; // 119 days: 4 delivery (last one 5 weeks) + IP
  assert.equal(M.newFeatureEnd(pi, '1sprint'), '2027-03-21');
  assert.equal(M.newFeatureEnd(pi, '2sprints'), '2027-04-11');  // 6 weeks
  assert.equal(M.newFeatureEnd(pi, 'halfpi'), '2027-04-11');    // 4 / 2 = 2 sprints
  assert.equal(M.newFeatureEnd(pi, '1pi'), '2027-06-06');       // IP sprint is 2027-06-07..27
});

test('newFeatureEnd: short PIs, PIs with no IP sprint, and unknown lengths', () => {
  const noIp = { name: 'S', start: '2027-03-01', end: '2027-03-21', sprintWeeks: 2 }; // 21 days: one sprint, no IP
  for (const len of M.NEW_FEATURE_LENGTHS) assert.equal(M.newFeatureEnd(noIp, len), '2027-03-21', len);
  const tiny = { name: 'T', start: '2027-03-01', end: '2027-03-05', sprintWeeks: 2 };
  for (const len of M.NEW_FEATURE_LENGTHS) assert.equal(M.newFeatureEnd(tiny, len), '2027-03-05', len);
  const two = { name: 'W', start: '2027-03-01', end: '2027-04-18', sprintWeeks: 2 }; // 49 days: 2 delivery + IP
  assert.equal(M.newFeatureEnd(two, 'halfpi'), '2027-03-14');   // half of 2 = 1
  assert.equal(M.newFeatureEnd(two, '2sprints'), '2027-04-04'); // sprint 2 also takes the leftover week
  for (const bad of [undefined, null, '', '3sprints', 'HALFPI', 2]) assert.equal(M.newFeatureEnd(P[0], bad), '2026-10-28', String(bad));
  for (const pi of P) for (const len of M.NEW_FEATURE_LENGTHS) {
    const end = M.newFeatureEnd(pi, len);
    assert.ok(end >= pi.start && end <= pi.end, pi.name + ' ' + len);
  }
});
