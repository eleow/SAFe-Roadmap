'use strict';
// fitFeatureLanes: given the heights the browser measured for wrapped feature bars, where does each lane go?
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const MIN = 28; // the minimum bar height
const TOP = 18; // the strip above each lane (holds the need-by marker)
const PAD = 16; // space under the last lane
// These cases were written for the 18 px gap used before M9 (the default is now 0 px), so they pass it.
const fit18 = (bars) => M.fitFeatureLanes(bars, TOP);

test('with every bar at the minimum height it reproduces the lane positions buildBoard gives (default gap)', () => {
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
  const flat = fit18([{ lane: 0, height: MIN }, { lane: 1, height: MIN }, { lane: 2, height: MIN }]);
  const tall = fit18([{ lane: 0, height: MIN }, { lane: 1, height: 70 }, { lane: 2, height: MIN }]);
  assert.equal(tall.lanes[0].top, flat.lanes[0].top); // above: unchanged
  assert.equal(tall.lanes[1].top, flat.lanes[1].top);
  assert.equal(tall.lanes[2].top, flat.lanes[2].top + (70 - MIN)); // below: pushed down by the extra
  assert.equal(tall.rowHeight, flat.rowHeight + (70 - MIN));
});

test('a lane is as tall as its tallest bar', () => {
  const fit = fit18([{ lane: 0, height: 40 }, { lane: 0, height: 90 }, { lane: 0, height: 56 }]);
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
    const fit = fit18(bars);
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
  assert.equal(fit18([{ lane: 0, height: 5 }]).lanes[0].height, TOP + MIN); // never below the minimum
  assert.equal(fit18([{ lane: 0, height: 41.2 }]).lanes[0].height, TOP + 42); // rounded UP so text is never clipped
  assert.equal(fit18([{ lane: 0, height: 56 }]).lanes[0].height, TOP + 56);
});

test('an empty lane in the middle still takes the minimum height', () => {
  const fit = fit18([{ lane: 0, height: MIN }, { lane: 2, height: MIN }]);
  assert.equal(fit.lanes.length, 3);
  assert.equal(fit.lanes[1].height, TOP + MIN);
});

test('no bars at all still gives one lane and a sensible row height', () => {
  const fit = fit18([]);
  assert.equal(fit.lanes.length, 1);
  assert.equal(fit.rowHeight, TOP + MIN + PAD);
  assert.deepEqual(fit.barTops, []);
});

test('hostile or broken measurements cannot produce a wild layout', () => {
  for (const bad of [NaN, Infinity, -Infinity, -50, undefined, null, 'tall', {}]) {
    const fit = fit18([{ lane: 0, height: bad }]);
    assert.equal(fit.lanes[0].height, TOP + MIN, `height ${String(bad)}`);
    assert.ok(Number.isFinite(fit.rowHeight));
  }
  for (const lane of [-3, NaN, undefined, null, 'x', 1.9, 1e9, Infinity]) {
    const fit = fit18([{ lane, height: MIN }, { lane: 1, height: MIN }]);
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
  const out = untouched(assert, bars, () => fit18(bars));
  assert.deepEqual(fit18(bars), out);
});

// ---------- the gap between lanes (M9 setting) ----------
const GAPS = [0, 1, 4, 5, 6, 9, 10, 12, 18];

test('featureGeometry: 18 px gives the positions used before M9; the default is now 0 px', () => {
  assert.deepEqual(M.featureGeometry(18), { barTop: 18, step: 46, markerTop: 8, lift: 0 });
  assert.equal(M.DEFAULT_FEATURE_GAP, 0);
  assert.deepEqual(M.featureGeometry(), M.featureGeometry(0));
  for (const bad of [null, -1, 19, 4.5, NaN, '10', Infinity]) assert.deepEqual(M.featureGeometry(bad), M.featureGeometry(0), String(bad));
});

test('featureGeometry: the need-by triangle sits in the gap from 10 px, overlaps the bar edge below that', () => {
  const H = M.NEED_BY_MARKER_HEIGHT;
  assert.equal(H, 10);
  let last = null;
  for (let g = 0; g <= 18; g++) {
    const geo = M.featureGeometry(g);
    assert.equal(geo.barTop, g);
    assert.equal(geo.step, g + MIN);
    const into = geo.markerTop + H - g;                       // how far the triangle reaches into its bar
    if (g >= 10) assert.equal(into, 0, g + ': tip on the bar edge');
    else assert.ok(into > 0 && into <= H / 2, g + ': at most half the triangle in the bar');
    assert.equal(geo.markerTop < 0, g < 5, g + ': above the lane only under 5 px');
    assert.equal(geo.lift, Math.max(0, 5 - g), g + ': lift');
    assert.ok(geo.lift + geo.markerTop >= 0, g + ': never above the row');
    if (last) assert.ok(Math.abs(geo.markerTop - last.markerTop) <= 1, g + ': no jump');
    last = geo;
  }
  assert.deepEqual(M.featureGeometry(0), { barTop: 0, step: 28, markerTop: -5, lift: 5 });
  assert.deepEqual(M.featureGeometry(6), { barTop: 6, step: 34, markerTop: 0, lift: 0 });
});

test('at every gap, fitFeatureLanes with minimum heights matches buildBoard, markers included', () => {
  for (const gap of GAPS) {
    for (const view of ['single', '3pi', 'product']) {
      for (let s = 0; s < 6; s++) {
        const b = M.buildBoard(sample(), view, s, 6, undefined, gap);
        const fit = M.fitFeatureLanes(b.features.items.map((f) => ({ lane: f.lane, height: MIN })), gap);
        const at = `${gap}px ${view}/${s}`;
        b.features.items.forEach((f, i) => assert.equal(fit.barTops[i], f.top, `${at} ${f.id}`));
        if (b.features.items.length) assert.equal(fit.rowHeight, b.features.height, `${at} row height`);
        b.features.needBy.forEach((n) => assert.equal(fit.lanes[n.lane].marker, n.top, `${at} marker ${n.id}`));
      }
    }
  }
});

test('at every gap, bars never overlap and markers are never cut off at the top of the row', () => {
  for (const gap of GAPS) {
    const bars = [{ lane: 0, height: MIN }, { lane: 1, height: 70 }, { lane: 2, height: MIN }, { lane: 3, height: 41.2 }];
    const fit = M.fitFeatureLanes(bars, gap);
    for (let i = 1; i < bars.length; i++) {
      const bottom = fit.barTops[i - 1] + Math.max(MIN, Math.ceil(bars[i - 1].height));
      assert.equal(fit.barTops[i] - bottom, gap, `${gap}px: the gap between lane ${i - 1} and ${i}`);
    }
    assert.ok(fit.lanes[0].marker >= 0, `${gap}px: first marker inside the row`);
    const last = fit.barTops[3] + 42;
    assert.equal(fit.rowHeight, last + PAD, `${gap}px: row ends ${PAD}px under the last bar`);
  }
});

test('without a gap, buildBoard and fitFeatureLanes use the default 0 px; at 18 px the markers sit as before M9', () => {
  for (const view of ['single', '3pi', 'product']) {
    assert.deepEqual(M.buildBoard(sample(), view, 0, 6, undefined, 0), M.buildBoard(sample(), view, 0, 6));
  }
  const bars = [{ lane: 0, height: MIN }, { lane: 1, height: 70 }];
  assert.deepEqual(M.fitFeatureLanes(bars, 0), M.fitFeatureLanes(bars));
  assert.deepEqual(M.fitFeatureLanes(bars).lanes.map((l) => l.marker), [0, MIN]);     // lift 5, then 5 px above each bar
  assert.deepEqual(M.fitFeatureLanes(bars, 18).lanes.map((l) => l.marker), [8, 18 + MIN + 8]);
});
