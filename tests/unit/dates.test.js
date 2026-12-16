'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPure } = require('../helpers/load');

const { isValidIsoDate, dayNumber, isoFromDay, daysBetween, addDays } = loadPure();

test('isValidIsoDate accepts real dates', () => {
  assert.equal(isValidIsoDate('2026-10-01'), true);
  assert.equal(isValidIsoDate('2028-02-29'), true); // leap day
});

test('isValidIsoDate rejects impossible or badly formatted dates', () => {
  for (const bad of ['2027-02-30', '2027-13-01', '2027-00-10', '2027-1-5', '27-01-01', '', null, undefined, 20270101, '2027-01-01T00:00']) {
    assert.equal(isValidIsoDate(bad), false, String(bad));
  }
  assert.equal(isValidIsoDate('2027-02-29'), false); // not a leap year
});

test('dayNumber and isoFromDay round-trip', () => {
  for (const d of ['1970-01-01', '2026-10-01', '2028-02-29', '2029-12-31']) {
    assert.equal(isoFromDay(dayNumber(d)), d);
  }
  assert.equal(dayNumber('1970-01-01'), 0);
  assert.equal(dayNumber('1970-01-02'), 1);
});

test('dayNumber throws on invalid input instead of returning NaN', () => {
  assert.throws(() => dayNumber('2027-02-30'), /Invalid date/);
  assert.throws(() => dayNumber('nonsense'), /Invalid date/);
});

test('daysBetween counts whole days, including across month and year ends and leap years', () => {
  assert.equal(daysBetween('2026-10-01', '2026-10-01'), 0);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2); // leap year
  assert.equal(daysBetween('2027-02-28', '2027-03-01'), 1); // non-leap year
  assert.equal(daysBetween('2027-01-31', '2026-10-01'), -122); // negative when b is earlier
});

test('addDays moves forwards and backwards', () => {
  assert.equal(addDays('2026-10-01', 30), '2026-10-31');
  assert.equal(addDays('2026-10-01', 31), '2026-11-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2026-10-01', 0), '2026-10-01');
});

test('arithmetic is unaffected by daylight saving changes', () => {
  // Days around common DST changes in several regions; every step must be exactly one day.
  for (const start of ['2027-03-12', '2027-03-26', '2027-10-29', '2027-11-05', '2027-04-02']) {
    for (let i = 0; i < 5; i++) assert.equal(daysBetween(addDays(start, i), addDays(start, i + 1)), 1);
  }
});
