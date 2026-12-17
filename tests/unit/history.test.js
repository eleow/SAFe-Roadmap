'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { M } = require('../helpers/fixtures');

// Roadmap copies are opaque to the history, so small labelled objects are enough here.
const v = (n) => ({ v: n });

function edits(count) {
  let h = M.emptyHistory();
  let current = v(0);
  for (let i = 1; i <= count; i++) {
    h = M.recordStep(h, current);
    current = v(i);
  }
  return { h, current };
}

test('nothing to undo or redo at first', () => {
  const h = M.emptyHistory();
  assert.equal(M.canUndo(h), false);
  assert.equal(M.canRedo(h), false);
  assert.equal(M.undoStep(h, v(0)), null);
  assert.equal(M.redoStep(h, v(0)), null);
});

test('undo walks back one step at a time, redo walks forward again', () => {
  let { h, current } = edits(3);
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const u = M.undoStep(h, current);
    h = u.history; current = u.data; seen.push(current.v);
  }
  assert.deepEqual(seen, [2, 1, 0]);
  assert.equal(M.canUndo(h), false);
  const again = [];
  for (let i = 0; i < 3; i++) {
    const r = M.redoStep(h, current);
    h = r.history; current = r.data; again.push(current.v);
  }
  assert.deepEqual(again, [1, 2, 3]);
  assert.equal(M.canRedo(h), false);
});

test('a new edit after undo clears the redo list', () => {
  let { h, current } = edits(3);
  const u = M.undoStep(h, current);
  assert.equal(M.canRedo(u.history), true);
  h = M.recordStep(u.history, u.data);
  assert.equal(M.canRedo(h), false);
  assert.equal(M.canUndo(h), true);
});

test('only the last 50 steps are kept', () => {
  assert.equal(M.HISTORY_LIMIT, 50);
  let { h, current } = edits(60);
  assert.equal(h.past.length, 50);
  let count = 0;
  while (M.canUndo(h)) {
    const u = M.undoStep(h, current);
    h = u.history; current = u.data; count++;
  }
  assert.equal(count, 50);
  assert.equal(current.v, 10, 'the oldest 10 steps were dropped');
});

test('history functions never change the history they are given', () => {
  const { h, current } = edits(2);
  const before = JSON.stringify(h);
  M.recordStep(h, current);
  M.undoStep(h, current);
  M.redoStep(M.undoStep(h, current).history, v(9));
  assert.equal(JSON.stringify(h), before);
});
