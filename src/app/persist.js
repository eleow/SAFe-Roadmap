// Saving and loading: storage keys, what to show at start-up, broken saved data, view settings and the
// Save as HTML copy. PURE: no DOM, no browser globals. The page code (storage.js, main.js) reads and writes
// localStorage and the page text and passes plain strings in here; every decision is made here so it is tested.
//
// Design (implementation-plan.md section 10, "M6 design"):
// - Every file:// page in a browser profile shares ONE storage area (docs/storage-findings.md), so the key
//   names the roadmap file, not a fixed slot. The released file has no file ID and uses the base key. Each
//   Save as HTML copy gets a new random file ID (data-file-id on the built-in data block) and its own key.
// - Start-up order: saved data for this file (if readable) wins; otherwise the built-in data; otherwise the
//   sample. Unreadable saved data is set aside under the ".broken" key before anything can overwrite it.

var STORAGE_PREFIX = 'safeRoadmap.v1';
var FILE_ID_PATTERN = /^[a-z0-9]{8,32}$/;
var VIEW_NAMES = ['single', '3pi', 'product'];
var MIN_PRODUCT_COUNT = 3;
var MAX_PRODUCT_COUNT = 12;
var DEFAULT_VIEW_SETTINGS = { view: 'single', startIndex: 0, productCount: 6 };

function isFileId(s) {
  return typeof s === 'string' && FILE_ID_PATTERN.test(s);
}

// The three localStorage keys for one roadmap file. A missing or malformed file ID means the released file.
function storageKeys(fileId) {
  var base = isFileId(fileId) ? STORAGE_PREFIX + ':' + fileId : STORAGE_PREFIX;
  return { data: base, broken: base + '.broken', view: base + '.view' };
}

// Reads the text of the built-in data block. Blank text means the file has none (the released file).
// Returns { present:false } or { present:true, ok:true, data } or { present:true, ok:false, errors }.
function readBuiltIn(text) {
  if (typeof text !== 'string' || text.trim() === '') return { present: false };
  var r = parseRoadmapText(text);
  return r.ok ? { present: true, ok: true, data: r.data } : { present: true, ok: false, errors: r.errors };
}

// Decides what the page starts with.
//   savedText: the text under the data key, or null when there is none (or storage cannot be read)
//   builtIn:   the result of readBuiltIn()
//   storageOk: false when storage is blocked or unavailable
// Returns { data, source: 'saved'|'built-in'|'sample', brokenText, notes }. brokenText is the unreadable saved
// text (or null): the page must copy it to the ".broken" key BEFORE saving anything, and must not save at all
// if that copy fails. notes are banner messages, { code, detail }, in the order they are shown ('saved-broken'
// also has shown: the source used instead).
function chooseStart(savedText, builtIn, storageOk) {
  var notes = [];
  var data = null;
  var source = null;
  var brokenText = null;
  if (!storageOk) notes.push({ code: 'storage-off', detail: '' });
  if (typeof savedText === 'string') {
    var saved = parseRoadmapText(savedText);
    if (saved.ok) {
      data = saved.data;
      source = 'saved';
    } else {
      brokenText = savedText;
      notes.push({ code: 'saved-broken', detail: saved.errors[0] });
    }
  }
  var built = builtIn && builtIn.present && builtIn.ok ? builtIn.data : null;
  if (builtIn && builtIn.present && !builtIn.ok) notes.push({ code: 'built-in-broken', detail: builtIn.errors[0] });
  if (!data && built) { data = built; source = 'built-in'; }
  if (!data) {
    data = sampleRoadmap();
    source = 'sample';
    if (brokenText === null && !(builtIn && builtIn.present)) notes.push({ code: 'sample', detail: '' });
  }
  notes.forEach(function (n) { if (n.code === 'saved-broken') n.shown = source; });
  return { data: data, source: source, brokenText: brokenText, notes: notes };
}

// The text written to storage after a change: compact, and never written for invalid data.
function storageText(data) {
  var errs = validateRoadmap(data);
  if (errs.length) throw new Error('Cannot save invalid data: ' + errs[0]);
  return JSON.stringify(canonicalize(data));
}

// View settings (current view, starting PI, PIs in the product view) are saved apart from the roadmap and are
// never exported. Anything missing or odd falls back to the default; the page clamps startIndex to the PIs.
function cleanViewSettings(j) {
  var out = { view: DEFAULT_VIEW_SETTINGS.view, startIndex: DEFAULT_VIEW_SETTINGS.startIndex, productCount: DEFAULT_VIEW_SETTINGS.productCount };
  if (!isPlainObject(j)) return out;
  if (VIEW_NAMES.indexOf(j.view) !== -1) out.view = j.view;
  if (Number.isInteger(j.startIndex) && j.startIndex >= 0 && j.startIndex < 1000) out.startIndex = j.startIndex;
  if (Number.isInteger(j.productCount) && j.productCount >= MIN_PRODUCT_COUNT && j.productCount <= MAX_PRODUCT_COUNT) out.productCount = j.productCount;
  return out;
}

function readViewSettings(text) {
  var j = null;
  try { j = JSON.parse(typeof text === 'string' ? text : ''); } catch (e) { j = null; }
  return cleanViewSettings(j);
}

function viewSettingsText(s) {
  return JSON.stringify(cleanViewSettings(s));
}

// ---------- Save as HTML ----------

// The built-in data block, as written by the build and by Save as HTML. The opening text is assembled from
// pieces so this script's own text never contains it: a search of the page can only find the real block.
var BUILT_IN_OPEN = '<script type="application/json" ' + 'id="embedded-data"';
var BUILT_IN_CLOSE = '</' + 'script>';

// Finds the block in page text. The data inside never contains "<" (embedJson escapes it), so the first
// closing tag after the opening one ends it. Returns { start, end, fileId, text } or null if not found once.
function findBuiltIn(pageHtml) {
  var at = pageHtml.indexOf(BUILT_IN_OPEN);
  if (at === -1 || pageHtml.indexOf(BUILT_IN_OPEN, at + 1) !== -1) return null;
  var tagEnd = pageHtml.indexOf('>', at);
  var close = pageHtml.indexOf(BUILT_IN_CLOSE, tagEnd);
  if (tagEnd === -1 || close === -1) return null;
  var attrs = pageHtml.slice(at + BUILT_IN_OPEN.length, tagEnd);
  var m = /^ data-file-id="([^"]*)"$/.exec(attrs);
  if (attrs !== '' && !m) return null;
  return { start: at, end: close + BUILT_IN_CLOSE.length, fileId: m ? m[1] : '', text: pageHtml.slice(tagEnd + 1, close) };
}

// The text of a Save as HTML copy: the page with its built-in data replaced by data and its file ID by fileId
// (a new one each time, so a copy never shares saved data with the file it came from). The <title> is set to
// the roadmap title. Throws if the page text has no single data block or the file ID is malformed.
function pageWithData(pageHtml, data, fileId) {
  if (!isFileId(fileId)) throw new Error('Bad file ID.');
  var block = findBuiltIn(pageHtml);
  if (!block) throw new Error('The page has no built-in data block.');
  var json = embedJson(data);
  var page = pageHtml.slice(0, block.start) + BUILT_IN_OPEN + ' data-file-id="' + fileId + '">' + json + BUILT_IN_CLOSE + pageHtml.slice(block.end);
  return page.replace(/<title>[^<]*<\/title>/, function () { return '<title>' + escapeHtml(data.title) + '</title>'; });
}

// A file ID from random numbers supplied by the page (crypto.getRandomValues), so this stays testable.
function makeFileId(randomInts) {
  var s = '';
  for (var i = 0; i < randomInts.length && s.length < 16; i++) s += (randomInts[i] >>> 0).toString(36);
  s = s.slice(0, 16);
  if (!isFileId(s)) throw new Error('Not enough random numbers for a file ID.');
  return s;
}

function htmlFileName(title, todayIso) {
  return slugify(title) + '-' + todayIso + '.html';
}

// ---------- banner ----------

// Messages for the banner under the header (notes from chooseStart, plus 'other-tab' added by the page).
// Buttons carry data-act; the page handles them.
function bannerHtml(notes) {
  return notes.map(function (n) {
    var text;
    var buttons = '';
    var dismiss = true;
    if (n.code === 'storage-off') {
      text = 'This browser is not saving your work (storage is blocked, full or turned off). Use Export to keep a copy before you close the page.';
    } else if (n.code === 'saved-broken') {
      var fallback = n.shown === 'built-in' ? 'the roadmap built into this file' : 'the sample roadmap';
      text = 'The roadmap saved in this browser could not be read (' + escapeHtml(n.detail) + '), so ' + fallback + ' is shown instead. The unreadable copy has been kept.';
      buttons = '<button type="button" data-act="download-broken">Download the unreadable copy</button>';
    } else if (n.code === 'built-in-broken') {
      text = 'The roadmap built into this file could not be read (' + escapeHtml(n.detail) + '), so the sample roadmap is shown instead.';
    } else if (n.code === 'other-tab') {
      text = 'This roadmap was changed in another tab or window. Saving here has stopped so those changes are not overwritten. Reload to see them.';
      buttons = '<button type="button" data-act="reload">Reload</button>';
      dismiss = false;
    } else if (n.code === 'sample') {
      text = 'This is sample data. Change it freely, or start again with an empty roadmap.';
      buttons = '<button type="button" data-act="new-empty">New empty roadmap</button>';
    } else {
      return '';
    }
    if (dismiss) buttons += '<button type="button" data-act="dismiss" data-code="' + escapeHtml(n.code) + '">Dismiss</button>';
    return '<p data-code="' + escapeHtml(n.code) + '">' + text + ' ' + buttons + '</p>';
  }).join('');
}
