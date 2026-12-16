'use strict';
// Shared test data helpers.
const { loadPure } = require('./load');

const M = loadPure();

// A fresh, independent copy of the sample roadmap every call (tests may change it freely).
function sample() {
  return JSON.parse(JSON.stringify(M.sampleRoadmap()));
}

// Sample PIs only.
function pis() {
  return sample().pis;
}

// Asserts that a function does NOT change its input. Returns the function's result.
function untouched(assert, input, fn) {
  const before = JSON.stringify(input);
  const result = fn();
  assert.equal(JSON.stringify(input), before, 'the function changed its input');
  return result;
}

module.exports = { M, sample, pis, untouched };
