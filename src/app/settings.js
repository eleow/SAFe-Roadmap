// User settings (M9). PURE: no DOM, no browser globals.
//
// Settings are preferences of this browser, like the theme (THEME_KEY) and the pinned rows (PINS_KEY): never part of
// the roadmap, its export or import, or a Save as HTML copy, and never an undo step. The theme keeps its own key;
// everything else is one JSON object under SETTINGS_KEY:
//   featureGap        whole px, FEATURE_GAP_MIN to FEATURE_GAP_MAX (layout.js featureGeometry)
//   pinnedMaxPercent  whole percent of the window the pinned rows may use, a multiple of the step (layout.js fitPins)
//   newFeatureLength  one of NEW_FEATURE_LENGTHS (pis.js newFeatureEnd)
// Rules: requirements.md "User settings". Design: implementation-plan.md "M9 design".

var SETTINGS_KEY = 'safeRoadmap.settings';

// The ranges the Settings dialog offers, and that readSettings accepts.
var SETTING_LIMITS = {
  featureGap: { min: FEATURE_GAP_MIN, max: FEATURE_GAP_MAX, step: 1 },
  pinnedMaxPercent: { min: 30, max: 70, step: 5 }
};

// A fresh object each time, so a caller can never change the defaults.
function defaultSettings() {
  return {
    featureGap: BOARD_ROWS.featureBarTop,
    pinnedMaxPercent: Math.round(PINNED_MAX_FRACTION * 100),
    newFeatureLength: DEFAULT_NEW_FEATURE_LENGTH
  };
}

// True when n is a whole number in the range and on its step.
function settingInRange(n, limit) {
  return Number.isInteger(n) && n >= limit.min && n <= limit.max && (n - limit.min) % limit.step === 0;
}

// Checks one setting. Returns the value if it is allowed, otherwise the default for that setting.
function checkSetting(key, value) {
  var d = defaultSettings();
  if (key === 'featureGap' || key === 'pinnedMaxPercent') return settingInRange(value, SETTING_LIMITS[key]) ? value : d[key];
  if (key === 'newFeatureLength') return NEW_FEATURE_LENGTHS.indexOf(value) !== -1 ? value : d[key];
  return undefined;
}

// Reads the saved text. Each setting is checked on its own: one that is missing, of the wrong type or out of range
// falls back to its default without affecting the others. Unreadable text means all defaults. Unknown keys are dropped.
function readSettings(text) {
  var out = defaultSettings();
  if (typeof text !== 'string') return out;
  var parsed;
  try { parsed = JSON.parse(text); } catch (e) { return out; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  Object.keys(out).forEach(function (key) {
    if (Object.prototype.hasOwnProperty.call(parsed, key)) out[key] = checkSetting(key, parsed[key]);
  });
  return out;
}

// The text to save. Only the known settings, each checked, in a fixed order.
function settingsText(settings) {
  var s = settings && typeof settings === 'object' ? settings : {};
  return JSON.stringify({
    featureGap: checkSetting('featureGap', s.featureGap),
    pinnedMaxPercent: checkSetting('pinnedMaxPercent', s.pinnedMaxPercent),
    newFeatureLength: checkSetting('newFeatureLength', s.newFeatureLength)
  });
}

// True when the two hold the same settings (after checking), so the page knows whether to draw again.
function sameSettings(a, b) {
  return settingsText(a) === settingsText(b);
}
