'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample, untouched } = require('../helpers/fixtures');

const board = (view, start = 0, count) => M.buildBoard(sample(), view, start, count);
const ids = (items) => items.map((x) => x.id);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test('buildBoard does not change its input and is deterministic', () => {
  const d = sample();
  untouched(assert, d, () => M.buildBoard(d, 'single', 0, 6));
  assert.deepEqual(M.buildBoard(d, '3pi', 1, 6), M.buildBoard(d, '3pi', 1, 6));
});

// ---------- what each view shows ----------
test('single view: one PI, weeks and sprints, status icons and IP warnings', () => {
  const b = board('single', 0);
  assert.equal(b.range.count, 1);
  assert.equal(b.showStatus, true);
  assert.equal(b.piRow.blocks.length, 1);
  assert.equal(b.piRow.blocks[0].name, 'PI 07');
  assert.equal(b.piRow.blocks[0].dates, '1 Oct - 31 Jan');
  assert.ok(b.header.weeks && b.header.sprints);
  assert.equal(b.header.sprints.length, 8);
  assert.equal(b.header.sprints.filter((s) => s.ip).length, 1);
  assert.equal(b.header.sprints[7].label, 'IP');
  assert.equal(b.header.sprints[0].label, 'S1');
  assert.equal(b.header.note, 'weeks, sprints');
  assert.equal(b.legend.showStatus, true);
  assert.equal(b.legend.showSprints, true);
});

test('3-PI view: three PIs by month, no status, no sprints', () => {
  const b = board('3pi', 0);
  assert.equal(b.range.count, 3);
  assert.equal(b.showStatus, false);
  assert.equal(b.header.weeks, null);
  assert.equal(b.header.sprints, null);
  assert.deepEqual(b.header.periods.map((p) => p.label), ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']);
  assert.equal(b.legend.showStatus, false);
  assert.equal(b.legend.showSprints, false);
  assert.equal(b.lines.ipBands.length, 0);
  assert.equal(b.lines.sprint.length, 0);
  assert.equal(b.features.items.some((f) => f.ipWarning), false); // IP warnings are single-view only
});

test('product view: quarters, count configurable from 3 to 12 PIs', () => {
  const b = board('product', 0);
  assert.equal(b.range.count, 6);
  assert.deepEqual(b.header.periods.map((p) => p.label), ['Q4', 'Q1', 'Q2', 'Q3', 'Q4', 'Q1', 'Q2', 'Q3']);
  assert.equal(b.header.label, 'Quarter / Year');
  assert.equal(board('product', 0, 3).range.count, 3);
  assert.equal(board('product', 0, 99).range.count, 6); // only 6 PIs exist
  const many = sample();
  for (let i = 0; i < 8; i++) {
    const last = many.pis[many.pis.length - 1];
    many.pis.push({ name: 'PI X' + i, start: M.addDays(last.end, 1), end: M.addDays(last.end, 90), sprintWeeks: 2 });
  }
  assert.equal(M.buildBoard(many, 'product', 0, 12).range.count, 12);
  assert.equal(M.buildBoard(many, 'product', 0, 50).range.count, 12); // capped at 12
  assert.equal(M.buildBoard(many, 'product', 0, 1).range.count, 3); // floor of 3
});

test('five rows exist in every view and an unknown view is rejected', () => {
  for (const v of ['single', '3pi', 'product']) {
    const b = board(v, 0);
    assert.ok(b.header && b.piRow && b.milestones && b.epics && b.features, v);
  }
  assert.throws(() => board('wide', 0), /Unknown view/);
});

// ---------- positions ----------
test('items are positioned as exact percentages of the visible range', () => {
  const b = board('3pi', 0); // 2026-10-01 .. 2027-09-30 = 365 days
  const span = 365;
  const f1 = b.features.items.find((f) => f.id === 'F1'); // 2026-10-05 .. 2026-12-18
  near(f1.left, (4 / span) * 100, 'F1 left');
  near(f1.width, (75 / span) * 100, 'F1 width');
  const ep1 = b.epics.items.find((e) => e.id === 'EP1'); // 2026-10-01 .. 2027-05-31
  near(ep1.left, 0, 'EP1 left');
  near(ep1.width, (243 / span) * 100, 'EP1 width');
});

test('PI blocks tile the range exactly with no gaps', () => {
  for (const v of ['single', '3pi', 'product']) {
    const b = board(v, 0);
    let edge = 0;
    for (const p of b.piRow.blocks) {
      near(p.left, edge, `${v} ${p.name} starts where the previous ended`);
      edge += p.width;
    }
    near(edge, 100, `${v} total width`);
  }
});

test('header strips tile the range exactly with no gaps or overlaps', () => {
  for (const v of ['single', '3pi', 'product']) {
    const b = board(v, 0);
    const strips = { years: b.header.years, periods: b.header.periods };
    if (b.header.weeks) strips.weeks = b.header.weeks;
    if (b.header.sprints) strips.sprints = b.header.sprints;
    for (const [name, cells] of Object.entries(strips)) {
      let edge = 0;
      for (const c of cells) {
        near(c.left, edge, `${v}/${name} "${c.label}"`);
        edge += c.width;
      }
      near(edge, 100, `${v}/${name} total`);
    }
  }
});

test('month and quarter cells are clipped at the range edges, not extended past them', () => {
  const b = M.buildBoard(sample(), 'single', 1, 6); // PI 08: 2027-02-01 .. 2027-05-31
  assert.deepEqual(b.header.periods.map((p) => p.label), ['Feb', 'Mar', 'Apr', 'May']);
  const edge = M.buildBoard(Object.assign(sample(), {}), 'single', 0, 6); // PI 07 ends 31 Jan
  assert.deepEqual(edge.header.periods.map((p) => p.label), ['Oct', 'Nov', 'Dec', 'Jan']);
});

test('weeks run W1, W2, ... from the start of the visible range', () => {
  const b = board('single', 0);
  assert.equal(b.header.weeks[0].label, 'W1');
  assert.equal(b.header.weeks[1].label, 'W2');
  assert.equal(b.header.weeks.length, 18); // 123 days -> 17 full weeks + a part week
});

test('milestones sit in the middle of their day', () => {
  const b = board('3pi', 0);
  const m1 = b.milestones.items.find((m) => m.id === 'M1'); // 2027-01-22 -> day 113
  near(m1.left, ((113 + 0.5) / 365) * 100, 'M1 left');
});

test('milestone labels near an edge are anchored to it so they stay on the board', () => {
  const b = board('3pi', 0);
  const m3 = b.milestones.items.find((m) => m.id === 'M3'); // 17 Sep, ~96% across
  assert.equal(m3.edge, 'end');
  assert.equal(b.milestones.items.find((m) => m.id === 'M1').edge, '');
  const d = sample();
  d.milestones.push({ id: 'M9', jiraKey: '', name: 'Early', description: '', kind: 'milestone', date: '2026-10-02' });
  assert.equal(M.buildBoard(d, '3pi', 0, 6).milestones.items.find((m) => m.id === 'M9').edge, 'start');
});

// ---------- filtering to the visible range ----------
test('only items that overlap the visible range are included', () => {
  const b = board('single', 0); // PI 07
  assert.deepEqual(ids(b.epics.items), ['EP1', 'EP3', 'EP4', 'EP2'].filter((id) => ids(b.epics.items).includes(id)));
  assert.equal(ids(b.epics.items).includes('EP3'), false); // EP3 starts 2027-02-01
  assert.deepEqual(ids(b.milestones.items), ['M1']);
  assert.equal(ids(b.features.items).includes('F9'), false); // PI 09
  assert.equal(ids(b.features.items).includes('F1'), true);
  const later = board('single', 2); // PI 09
  assert.deepEqual(ids(later.milestones.items), ['M3']);
  assert.equal(ids(later.features.items).includes('F6'), true);
});

test('epics running past the visible range are clipped and marked', () => {
  const b = board('single', 0); // EP1 runs to 2027-05-31, beyond PI 07
  const ep1 = b.epics.items.find((e) => e.id === 'EP1');
  assert.equal(ep1.clipEnd, true);
  assert.equal(ep1.clipStart, false);
  near(ep1.left + ep1.width, 100, 'EP1 right edge is the range edge');
  const mid = board('single', 1);
  const ep1mid = mid.epics.items.find((e) => e.id === 'EP1');
  assert.equal(ep1mid.clipStart, true);
});

test('a PI with nothing in it is still shown, with empty rows', () => {
  const b = board('single', 5); // PI 12 has no data
  assert.equal(b.piRow.blocks[0].name, 'PI 12');
  assert.equal(b.epics.empty, true);
  assert.equal(b.features.empty, true);
  assert.deepEqual(b.milestones.items, []);
  assert.ok(b.epics.height > 0 && b.features.height > 0);
});

// ---------- epics: stacking ----------
test('epics in the same lane never overlap in time, and the row is as tall as its lanes', () => {
  for (const v of ['single', '3pi', 'product']) {
    for (let s = 0; s < 6; s++) {
      const b = board(v, s);
      const byId = Object.fromEntries(sample().epics.map((e) => [e.id, e]));
      for (const x of b.epics.items) {
        for (const y of b.epics.items) {
          if (x.id < y.id && x.lane === y.lane) {
            const a = byId[x.id];
            const c = byId[y.id];
            assert.ok(a.end < c.start || c.end < a.start, `${v}/${s}: ${x.id} and ${y.id} overlap in lane ${x.lane}`);
          }
        }
      }
      const lanes = b.epics.items.length ? Math.max(...b.epics.items.map((e) => e.lane)) + 1 : 1;
      assert.equal(b.epics.lanes, lanes, `${v}/${s} lane count`);
      assert.equal(b.epics.height, lanes * 36 + 10, `${v}/${s} height`);
    }
  }
});

test('epics in different PIs share a line, items stay in list order, and a later epic can sit above', () => {
  const d = sample();
  const pis = d.pis;
  const epic = (id, from, to) => ({ ...d.epics[0], id, start: pis[from].start, end: pis[to].end });
  d.epics = [epic('LATE', 2, 3), epic('A', 0, 0), epic('B', 1, 1), epic('B2', 1, 1)];
  const b = M.buildBoard(d, 'product', 0, 6);
  const lane = Object.fromEntries(b.epics.items.map((e) => [e.id, e.lane]));
  assert.deepEqual(ids(b.epics.items), ['LATE', 'A', 'B', 'B2']); // list order is kept
  assert.equal(lane.A, 0);
  assert.equal(lane.B, 0);   // next PI after A: shares the line
  assert.equal(lane.B2, 1);  // same PI as B, listed later: below it
  assert.equal(lane.LATE, 0); // starts after B ends: shares the first line although it is listed first
  assert.equal(b.epics.lanes, 2);
});

// ---------- features: stacking, markers, warnings ----------
test('features in the same line never overlap in time', () => {
  for (const v of ['single', '3pi', 'product']) {
    for (let s = 0; s < 6; s++) {
      const b = board(v, s);
      const byId = Object.fromEntries(sample().features.map((f) => [f.id, f]));
      for (const x of b.features.items) {
        for (const y of b.features.items) {
          if (x.id < y.id && x.lane === y.lane) {
            const a = byId[x.id];
            const c = byId[y.id];
            assert.ok(a.end < c.start || c.end < a.start, `${v}/${s}: ${x.id} and ${y.id} overlap in lane ${x.lane}`);
          }
        }
      }
    }
  }
});

test('feature rows are tall enough for every lane and bars never leave their row', () => {
  for (const v of ['single', '3pi', 'product']) {
    const b = board(v, 0);
    for (const f of b.features.items) assert.ok(f.top + 28 <= b.features.height, `${v} ${f.id} bar bottom`);
    for (const e of b.epics.items) assert.ok(e.top + 28 <= b.epics.height, `${v} ${e.id} bar bottom`);
  }
});

test('need-by markers: only for drawn features, only inside the range, red when late', () => {
  const b = board('3pi', 0);
  const mk = Object.fromEntries(b.features.needBy.map((n) => [n.id, n]));
  assert.deepEqual(Object.keys(mk).sort(), ['F2', 'F5', 'F6', 'F7']);
  assert.equal(mk.F5.late, true); // ends 28 May, needed by 14 May
  assert.equal(mk.F2.late, false);
  const lane = b.features.items.find((f) => f.id === 'F5').lane;
  const geo = M.featureGeometry(); // the default gap (0 px): the triangle overlaps the bar's top edge
  assert.equal(mk.F5.top, geo.lift + geo.markerTop + lane * geo.step);
  near(mk.F7.left, ((day('2027-01-22') + 0.5) / 365) * 100, 'F7 marker');
  function day(s) { return M.dayNumber(s) - M.dayNumber('2026-10-01'); }
  // a need-by date outside the visible range draws no marker
  assert.deepEqual(board('single', 2).features.needBy.map((n) => n.id), ['F6']);
});

test('a drawn feature whose need-by date is outside the visible range gets no marker', () => {
  const d = sample();
  const f1 = d.features.find((f) => f.id === 'F1'); // sits in PI 07
  f1.needBy = '2027-06-15'; // a date in PI 09
  f1.milestoneId = null;
  assert.deepEqual(M.validateRoadmap(d), []);
  const single = M.buildBoard(d, 'single', 0, 6); // shows PI 07 only
  assert.ok(single.features.items.some((f) => f.id === 'F1'), 'F1 itself is drawn');
  assert.equal(single.features.needBy.some((n) => n.id === 'F1'), false, 'no marker for a date that is off the board');
  const wide = M.buildBoard(d, '3pi', 0, 6); // PI 07..09 includes the date
  assert.ok(wide.features.needBy.some((n) => n.id === 'F1'));
  f1.needBy = '2026-09-01'; // before the visible range
  assert.equal(M.buildBoard(d, 'single', 0, 6).features.needBy.some((n) => n.id === 'F1'), false);
});

test('LATE and IP warnings are flagged on the right features', () => {
  const single = board('single', 0);
  const flags = Object.fromEntries(single.features.items.map((f) => [f.id, f]));
  assert.equal(flags.T1.ipWarning, true); // runs into the IP sprint
  assert.equal(flags.F1.ipWarning, false);
  assert.equal(flags.F7.late, false);
  const pi8 = board('single', 1);
  assert.equal(pi8.features.items.find((f) => f.id === 'F5').late, true);
});

test('IP bands and sprint lines appear only in the single view', () => {
  const b = board('single', 0);
  assert.equal(b.lines.ipBands.length, 1);
  assert.equal(b.lines.sprint.length, 6); // S2..S7
  assert.equal(b.lines.pi.length, 0); // one PI -> no PI boundary inside it
  const three = board('3pi', 0);
  assert.equal(three.lines.pi.length, 2);
});

// ---------- colours ----------
test('fill colours come from the funding source and text colour is readable', () => {
  const b = board('3pi', 0);
  const ep1 = b.epics.items.find((e) => e.id === 'EP1');
  assert.equal(ep1.colour, '#8e44ad');
  assert.equal(ep1.textColour, '#ffffff');
  const f7 = b.features.items.find((f) => f.id === 'F7'); // B4 yellow
  assert.equal(f7.colour, '#f1c40f');
  assert.equal(f7.textColour, '#111111');
});

test('a funding source that disappears falls back to grey instead of breaking the board', () => {
  const d = sample();
  d.epics[0].fundingSourceId = 'GONE'; // not valid data, but drawing must not crash
  const b = M.buildBoard(d, '3pi', 0, 6);
  assert.equal(b.epics.items[0].colour, '#9aa5b1');
});

test('a hostile colour never reaches the model', () => {
  const d = sample();
  d.fundingSources[0].colour = 'red;background:url(javascript:alert(1))';
  const b = M.buildBoard(d, '3pi', 0, 6);
  assert.equal(b.epics.items[0].colour, '#9aa5b1');
  assert.ok(b.legend.fundingSources.every((f) => /^#[0-9a-f]{6}$/.test(f.colour)));
});

// ---------- controls ----------
test('starting-PI picker: shown only when the view does not already show every PI', () => {
  assert.equal(board('single', 0).controls.startPicker.visible, true);
  assert.equal(board('single', 0).controls.startPicker.options.length, 6);
  assert.equal(board('3pi', 0).controls.startPicker.options.length, 4);
  assert.equal(board('product', 0).controls.startPicker.visible, false); // 6 PIs shown of 6
  assert.equal(board('product', 0, 3).controls.startPicker.visible, true);
  assert.deepEqual(board('3pi', 2).controls.startPicker.options.filter((o) => o.selected).map((o) => o.label), ['PI 09']);
  // asking to start at PI 12 would run past the last PI, so the view is pulled back to PI 10 (PI 10, 11, 12)
  assert.equal(board('3pi', 5).controls.startPicker.options.filter((o) => o.selected)[0].label, 'PI 10');
});

test('PI-count picker: only in the product view, 3 to the number of PIs (max 12)', () => {
  assert.equal(board('single', 0).controls.countPicker.visible, false);
  assert.equal(board('3pi', 0).controls.countPicker.visible, false);
  const p = board('product', 0).controls.countPicker;
  assert.equal(p.visible, true);
  assert.deepEqual(p.options.map((o) => o.value), [3, 4, 5, 6]);
  assert.equal(p.options.find((o) => o.selected).value, 6);
});

// ---------- odd data ----------
test('a roadmap with one PI and no items still builds in every view', () => {
  const e = M.emptyRoadmap('2027-01-04');
  for (const v of ['single', '3pi', 'product']) {
    const b = M.buildBoard(e, v, 0, 6);
    assert.equal(b.piRow.blocks.length, 1);
    assert.equal(b.epics.empty && b.features.empty, true);
    near(b.piRow.blocks[0].width, 100, v);
  }
});

test('a very long PI drops the week and sprint strips instead of drawing thousands of cells', () => {
  const d = M.emptyRoadmap('2027-01-04');
  d.pis[0].end = '2035-01-01'; // ~8 years
  const b = M.buildBoard(d, 'single', 0, 6);
  assert.equal(b.header.weeks, null);
  assert.equal(b.header.sprints, null);
  assert.equal(b.legend.showSprints, false);
});

test('PIs with gaps between them leave the gap blank', () => {
  const d = M.emptyRoadmap('2027-01-04');
  d.pis = [
    { name: 'A', start: '2027-01-01', end: '2027-01-31', sprintWeeks: 2 },
    { name: 'B', start: '2027-03-01', end: '2027-03-31', sprintWeeks: 2 }
  ];
  const b = M.buildBoard(d, '3pi', 0, 6);
  assert.equal(b.piRow.blocks.length, 2);
  assert.ok(b.piRow.blocks[1].left > b.piRow.blocks[0].left + b.piRow.blocks[0].width);
});

test('building the board is fast even for a large roadmap', () => {
  const d = sample();
  for (let i = 0; i < 400; i++) {
    d.features.push(Object.assign({}, d.features[0], { id: 'BULK' + i, epicIds: ['EP1'], start: M.addDays('2026-10-05', (i % 20) * 3), end: M.addDays('2026-10-05', (i % 20) * 3 + 10) }));
  }
  assert.deepEqual(M.validateRoadmap(d), []);
  const t0 = Date.now();
  M.buildBoard(d, 'single', 0, 6);
  assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
});
