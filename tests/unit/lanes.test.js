'use strict';
// fitFeatureLanes: given the heights the browser measured for wrapped feature bars, where does each lane go?
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const MIN = 28; // the minimum bar height
const TOP = 18; // the strip above each lane (holds the need-by marker)
const PAD = 16; // space under the last lane

test('with every bar at the minimum height it reproduces the original lane positions', () => {
  for (const view of ['single', '3pi', 'product']) {
    for (let s = 0; s < 6; s++) {
      const b = M.buildBoard(sample(), view, s, 6);
      const fit = M.fitFeatureLanes(b.features.items.map((f) => ({ lane: f.lane, height: MIN })));
      b.features.items.forEach((f, i) => assert.equal(fit.barTops[i], f.top, `${view}/${s} ${f.id}`));
      if (b.features.items.length) assert.equal(fit.rowHeight, b.features.height, `${view}/${s} row height`);
    }
  }
});

test('a taller bar makes its lane taller and pushes every lane below it down by exactly the extra height', () => {
  const flat = M.fitFeatureLanes([{ lane: 0, height: MIN }, { lane: 1, height: MIN }, { lane: 2, height: MIN }]);
  const tall = M.fitFeatureLanes([{ lane: 0, height: MIN }, { lane: 1, height: 70 }, { lane: 2, height: MIN }]);
  assert.equal(tall.lanes[0].top, flat.lanes[0].top); // above: unchanged
  assert.equal(tall.lanes[1].top, flat.lanes[1].top);
  assert.equal(tall.lanes[2].top, flat.lanes[2].top + (70 - MIN)); // below: pushed down by the extra
  assert.equal(tall.rowHeight, flat.rowHeight + (70 - MIN));
});

test('a lane is as tall as its tallest bar', () => {
  const fit = M.fitFeatureLanes([{ lane: 0, height: 40 }, { lane: 0, height: 90 }, { lane: 0, height: 56 }]);
  assert.equal(fit.lanes[0].height, TOP + 90);
  assert.equal(fit.rowHeight, TOP + 90 + PAD);
  // every bar in the lane starts at the same place
  assert.deepEqual(fit.barTops, [TOP, TOP, TOP]);
});

test('no two lanes ever overlap, whatever the heights', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let round = 0; round < 300; round++) {
    const bars = Array.from({ length: 1 + rnd(25) }, () => ({ lane: rnd(8), height: 10 + rnd(200) }));
    const fit = M.fitFeatureLanes(bars);
    for (let i = 1; i < fit.lanes.length; i++) {
      assert.equal(fit.lanes[i].top, fit.lanes[i - 1].top + fit.lanes[i - 1].height, 'lanes are stacked with no gap or overlap');
    }
    bars.forEach((bar, i) => {
      const lane = fit.lanes[bar.lane];
      assert.ok(fit.barTops[i] >= lane.top + TOP, 'bar starts below its lane marker strip');
      assert.ok(fit.barTops[i] + Math.max(MIN, Math.ceil(bar.height)) <= lane.top + lane.height, 'bar ends inside its lane');
      assert.ok(fit.barTops[i] + Math.ceil(bar.height) <= fit.rowHeight - PAD + 0.0001 || bar.height < MIN, 'bar ends inside the row');
    });
    const last = fit.lanes[fit.lanes.length - 1];
    assert.equal(fit.rowHeight, last.top + last.height + PAD);
  }
});

test('bars shorter than the minimum, and heights with fractions, are handled', () => {
  assert.equal(M.fitFeatureLanes([{ lane: 0, height: 5 }]).lanes[0].height, TOP + MIN); // never below the minimum
  assert.equal(M.fitFeatureLanes([{ lane: 0, height: 41.2 }]).lanes[0].height, TOP + 42); // rounded UP so text is never clipped
  assert.equal(M.fitFeatureLanes([{ lane: 0, height: 56 }]).lanes[0].height, TOP + 56);
});

test('an empty lane in the middle still takes the minimum height', () => {
  const fit = M.fitFeatureLanes([{ lane: 0, height: MIN }, { lane: 2, height: MIN }]);
  assert.equal(fit.lanes.length, 3);
  assert.equal(fit.lanes[1].height, TOP + MIN);
});

test('no bars at all still gives one lane and a sensible row height', () => {
  const fit = M.fitFeatureLanes([]);
  assert.equal(fit.lanes.length, 1);
  assert.equal(fit.rowHeight, TOP + MIN + PAD);
  assert.deepEqual(fit.barTops, []);
});

test('hostile or broken measurements cannot produce a wild layout', () => {
  for (const bad of [NaN, Infinity, -Infinity, -50, undefined, null, 'tall', {}]) {
    const fit = M.fitFeatureLanes([{ lane: 0, height: bad }]);
    assert.equal(fit.lanes[0].height, TOP + MIN, `height ${String(bad)}`);
    assert.ok(Number.isFinite(fit.rowHeight));
  }
  for (const lane of [-3, NaN, undefined, null, 'x', 1.9, 1e9, Infinity]) {
    const fit = M.fitFeatureLanes([{ lane, height: MIN }, { lane: 1, height: MIN }]);
    assert.ok(fit.lanes.length <= 3, `lane ${String(lane)} must not create a huge number of lanes (got ${fit.lanes.length})`);
    assert.ok(fit.barTops.every(Number.isFinite));
  }
});

test('featureShowsText: a bar shows its name only when it is wide enough, and the rule depends on width alone', () => {
  assert.equal(M.featureShowsText(109), false);
  assert.equal(M.featureShowsText(110), true);
  assert.equal(M.featureShowsText(600), true);
  assert.equal(M.featureShowsText(0), false);
  for (const bad of [NaN, undefined, null, 'wide', Infinity, -Infinity, -5]) assert.equal(M.featureShowsText(bad), false, String(bad));
  // monotonic: once a width is wide enough, every wider width is too (so a bar cannot flicker while resizing)
  let seen = false;
  for (let w = 0; w <= 400; w++) {
    const shows = M.featureShowsText(w);
    if (seen) assert.equal(shows, true, `width ${w} regressed`);
    if (shows) seen = true;
  }
});

test('fitting does not change its input and is repeatable', () => {
  const bars = [{ lane: 0, height: 60 }, { lane: 1, height: 30 }];
  const out = untouched(assert, bars, () => M.fitFeatureLanes(bars));
  assert.deepEqual(M.fitFeatureLanes(bars), out);
});
