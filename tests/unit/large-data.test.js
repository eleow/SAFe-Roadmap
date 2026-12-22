'use strict';
// Large-data check, pure part: a roadmap of 600 features (about 690 items) must validate, round-trip through
// export and import, and survive a drag, a layout and a render in every view, well inside a generous time budget.
// The budget is deliberately loose (about 20 times what a normal machine needs) so this never fails because a
// computer is busy; it fails only when something becomes slow in the way an accidental O(n^3) would. The browser
// part (drawing and dragging on a real page) is tests/e2e/large-data.spec.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M } = require('../helpers/fixtures');
const { makeBigRoadmap } = require('../helpers/bigdata');

const FEATURES = 600;
const BUDGET_MS = 250; // per step; measured at roughly 5-8 ms for 600 features on a development machine

function timed(label, fn) {
  const start = process.hrtime.bigint();
  const result = fn();
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.ok(ms < BUDGET_MS, `${label} took ${ms.toFixed(1)} ms (budget ${BUDGET_MS} ms)`);
  return result;
}

test('a roadmap of 600 features and about 690 items is valid (well over the 500 target)', () => {
  const d = makeBigRoadmap(FEATURES);
  assert.ok(d.epics.length + d.features.length + d.milestones.length >= 600);
  assert.deepEqual(M.validateRoadmap(d), []);
});

test('large roadmap: export then import returns exactly the same data, quickly', () => {
  const d = makeBigRoadmap(FEATURES);
  const text = timed('exportJson', () => M.exportJson(d));
  const back = timed('parseRoadmapText', () => M.parseRoadmapText(text));
  assert.equal(back.ok, true);
  assert.deepEqual(back.data, JSON.parse(text));
  assert.ok(text.length < 1000000, 'export is about ' + Math.round(text.length / 1024) + ' KB, far below the import limit');
});

test('large roadmap: every view lays out and renders quickly, and the HTML stays a sensible size', () => {
  const d = makeBigRoadmap(FEATURES);
  for (const view of ['single', '3pi', 'product']) {
    const model = timed('buildBoard ' + view, () => M.buildBoard(d, view, 0, 6));
    const html = timed('boardHtml ' + view, () => M.boardHtml(model));
    assert.ok(html.length < 1500000, view + ' html is ' + Math.round(html.length / 1024) + ' KB');
  }
});

test('large roadmap: a drag preview (validate, snap, copy) is fast for features, epics and milestones, in every view', () => {
  const d = makeBigRoadmap(FEATURES);
  const f = d.features[Math.floor(FEATURES / 2)];
  for (const view of ['single', '3pi', 'product']) {
    const r = timed('feature drag ' + view, () => M.dragPreview(d, 'feature', f.id, view, 'move', 10, { start: f.start, end: f.end }));
    assert.equal(r.ok, true);
    assert.deepEqual(M.validateRoadmap(r.data), []);
  }
  assert.equal(timed('epic drag', () => M.dragPreview(d, 'epic', 'EP3', '3pi', 'move', 100)).ok, true);
  assert.equal(timed('milestone drag', () => M.dragPreview(d, 'milestone', 'M3', '3pi', 'move', 10)).ok, true);
});

test('large roadmap: highlighting and connectors are fast', () => {
  const d = makeBigRoadmap(FEATURES);
  timed('selectionKeys', () => M.selectionKeys(d, { kind: 'epic', id: 'EP3' }));
  timed('connectorPairs', () => M.connectorPairs(d, '3pi', 0));
});
