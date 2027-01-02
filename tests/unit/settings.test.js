'use strict';
// User settings (M9): what is saved, how it is read back, and that it never reaches the roadmap.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const DEFAULTS = { featureGap: 0, pinnedMaxPercent: 70, newFeatureLength: '2sprints' };

test('the defaults: no gap between lanes, the tested 70% pin limit and 2 sprints', () => {
  assert.deepEqual(M.defaultSettings(), DEFAULTS);
  assert.equal(M.defaultSettings().featureGap, M.DEFAULT_FEATURE_GAP);
  assert.equal(M.defaultSettings().pinnedMaxPercent / 100, M.PINNED_MAX_FRACTION);
  assert.equal(M.defaultSettings().newFeatureLength, M.DEFAULT_NEW_FEATURE_LENGTH);
});

test('the defaults are inside the offered ranges', () => {
  const d = M.defaultSettings();
  for (const key of ['featureGap', 'pinnedMaxPercent']) {
    const l = M.SETTING_LIMITS[key];
    assert.ok(d[key] >= l.min && d[key] <= l.max && (d[key] - l.min) % l.step === 0, key);
  }
  assert.deepEqual(M.SETTING_LIMITS, { featureGap: { min: 0, max: 18, step: 1 }, pinnedMaxPercent: { min: 30, max: 70, step: 5 } });
  assert.ok(M.NEW_FEATURE_LENGTHS.includes(d.newFeatureLength));
});

test('saved per browser under its own key, never a per-file or roadmap key', () => {
  assert.equal(M.SETTINGS_KEY, 'safeRoadmap.settings');
  assert.ok(!/:/.test(M.SETTINGS_KEY), 'not a per-file key');
  for (const other of [M.THEME_KEY, M.PINS_KEY, M.storageKeys('').data, M.storageKeys('').view]) assert.notEqual(M.SETTINGS_KEY, other);
});

test('readSettings: nothing saved or unreadable text means all defaults', () => {
  for (const bad of [null, undefined, '', 'nope', '{', '[]', '[1,2]', 'null', '7', '"x"', 'true', {}, 42]) {
    assert.deepEqual(M.readSettings(bad), DEFAULTS, String(bad));
  }
});

test('readSettings: good values are kept', () => {
  const text = JSON.stringify({ featureGap: 0, pinnedMaxPercent: 30, newFeatureLength: '1pi' });
  assert.deepEqual(M.readSettings(text), { featureGap: 0, pinnedMaxPercent: 30, newFeatureLength: '1pi' });
  for (const len of M.NEW_FEATURE_LENGTHS) assert.equal(M.readSettings(JSON.stringify({ newFeatureLength: len })).newFeatureLength, len);
  for (let g = 0; g <= 18; g++) assert.equal(M.readSettings(JSON.stringify({ featureGap: g })).featureGap, g);
  for (let p = 30; p <= 70; p += 5) assert.equal(M.readSettings(JSON.stringify({ pinnedMaxPercent: p })).pinnedMaxPercent, p);
});

test('readSettings: each bad value falls back on its own, the others are kept', () => {
  const badGaps = [-1, 19, 4.5, '10', null, true, [], {}];
  const badPercents = [25, 75, 33, 45.5, '50', 0, 100, null];
  const badLengths = ['3sprints', '1PI', '', 2, null, ['1pi']];
  for (const g of badGaps) {
    assert.deepEqual(M.readSettings(JSON.stringify({ featureGap: g, pinnedMaxPercent: 40, newFeatureLength: 'halfpi' })),
      { featureGap: 0, pinnedMaxPercent: 40, newFeatureLength: 'halfpi' }, 'gap ' + JSON.stringify(g));
  }
  for (const p of badPercents) {
    assert.deepEqual(M.readSettings(JSON.stringify({ featureGap: 3, pinnedMaxPercent: p, newFeatureLength: 'halfpi' })),
      { featureGap: 3, pinnedMaxPercent: 70, newFeatureLength: 'halfpi' }, 'percent ' + JSON.stringify(p));
  }
  for (const l of badLengths) {
    assert.deepEqual(M.readSettings(JSON.stringify({ featureGap: 3, pinnedMaxPercent: 40, newFeatureLength: l })),
      { featureGap: 3, pinnedMaxPercent: 40, newFeatureLength: '2sprints' }, 'length ' + JSON.stringify(l));
  }
});

test('readSettings: unknown keys are ignored and never come back out', () => {
  const r = M.readSettings('{"featureGap":6,"theme":"dark","__proto__":{"x":1},"extra":5}');
  assert.deepEqual(r, { featureGap: 6, pinnedMaxPercent: 70, newFeatureLength: '2sprints' });
  assert.equal(M.settingsText(Object.assign({ junk: 1 }, r)), '{"featureGap":6,"pinnedMaxPercent":70,"newFeatureLength":"2sprints"}');
});

test('settingsText and readSettings round-trip; settingsText never writes a bad value', () => {
  for (const s of [DEFAULTS, { featureGap: 18, pinnedMaxPercent: 30, newFeatureLength: '1sprint' }, { featureGap: 12, pinnedMaxPercent: 55, newFeatureLength: 'halfpi' }]) {
    assert.deepEqual(M.readSettings(M.settingsText(s)), s);
  }
  assert.equal(M.settingsText({ featureGap: 99, pinnedMaxPercent: 'x', newFeatureLength: 'nope' }), M.settingsText(DEFAULTS));
  assert.equal(M.settingsText(null), M.settingsText(DEFAULTS));
});

test('sameSettings compares the checked values', () => {
  assert.ok(M.sameSettings(DEFAULTS, M.defaultSettings()));
  assert.ok(M.sameSettings({ featureGap: 99 }, DEFAULTS), 'a bad value counts as its default');
  assert.ok(!M.sameSettings(DEFAULTS, { featureGap: 4, pinnedMaxPercent: 70, newFeatureLength: '2sprints' }));
  assert.ok(!M.sameSettings(DEFAULTS, { featureGap: 18, pinnedMaxPercent: 70, newFeatureLength: '2sprints' }));
});

test('settings are not roadmap data: the export and a Save as HTML copy never contain them', () => {
  const d = sample();
  for (const text of [M.exportJson(d), M.embedJson(d)]) {
    for (const key of ['featureGap', 'pinnedMaxPercent', 'newFeatureLength', 'safeRoadmap.settings']) assert.ok(!text.includes(key), key);
  }
});
