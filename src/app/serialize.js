// Import, export and the saved-file format. PURE: no DOM, no browser globals.
// (Reading files, downloads and localStorage are browser-only and live elsewhere; they call these.)
//
// The in-memory data and the exported JSON have the SAME shape (docs/data-model.md), so exporting is just
// "clean up and stringify" and importing is "parse, validate, clean up". Nothing is trusted until validated.

// Returns a clean copy with every optional field filled in, text trimmed, unknown fields dropped and
// colours lower-cased. Only call this on data that already passed validateRoadmap().
function canonicalize(j) {
  function text(s) { return typeof s === 'string' ? s.trim() : ''; }
  return {
    version: SCHEMA_VERSION,
    title: text(j.title) || DEFAULT_TITLE,
    pis: j.pis.map(function (p) {
      return { name: p.name.trim(), start: p.start, end: p.end, sprintWeeks: p.sprintWeeks || DEFAULT_SPRINT_WEEKS };
    }).sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; }),
    fundingSources: j.fundingSources.map(function (f) {
      return { id: f.id, name: f.name.trim(), colour: f.colour.toLowerCase() };
    }),
    epics: j.epics.map(function (e) {
      return {
        id: e.id, jiraKey: text(e.jiraKey), name: e.name.trim(), description: text(e.description),
        fundingSourceId: e.fundingSourceId, start: e.start, end: e.end, status: e.status
      };
    }),
    features: j.features.map(function (f) {
      return {
        id: f.id, jiraKey: text(f.jiraKey), name: f.name.trim(), description: text(f.description),
        type: f.type, fundingSourceId: f.fundingSourceId, start: f.start, end: f.end, status: f.status,
        epicIds: f.epicIds.slice(), needBy: f.needBy || null, milestoneId: f.milestoneId || null
      };
    }),
    milestones: j.milestones.map(function (m) {
      return { id: m.id, jiraKey: text(m.jiraKey), name: m.name.trim(), description: text(m.description), kind: m.kind, date: m.date };
    })
  };
}

// The text of an export file. Throws if the data is invalid, so a bad file is never written.
function exportJson(data) {
  var errs = validateRoadmap(data);
  if (errs.length) throw new Error('Cannot export invalid data: ' + errs[0]);
  return JSON.stringify(canonicalize(data), null, 2);
}

// Parses and checks text from an import file or from storage.
// Returns { ok:true, data } or { ok:false, errors }. Never throws, whatever it is given.
function parseRoadmapText(text) {
  if (typeof text !== 'string') return { ok: false, errors: ['The file could not be read.'] };
  if (text.length > MAX_IMPORT_CHARS) return { ok: false, errors: ['The file is too large to be a roadmap export.'] };
  var j;
  try {
    j = JSON.parse(text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text); // a leading byte-order mark is harmless
  } catch (e) {
    return { ok: false, errors: ['This file is not valid JSON.'] };
  }
  var errs = validateRoadmap(j);
  if (errs.length) return { ok: false, errors: errs };
  return { ok: true, data: canonicalize(j) };
}

// A short description of a roadmap for the "Import roadmap" confirmation dialog.
function summarize(data) {
  return {
    title: data.title,
    pis: data.pis.length,
    fundingSources: data.fundingSources.length,
    epics: data.epics.length,
    features: data.features.length,
    milestones: data.milestones.length
  };
}

// File names such as "payments-programme-2027-2026-12-16.json".
function slugify(title) {
  var s = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (s || 'safe-roadmap').slice(0, 60).replace(/-+$/, '') || 'safe-roadmap';
}

function exportFileName(title, todayIso) {
  return slugify(title) + '-' + todayIso + '.json';
}

// Text safe to place inside an embedded JSON data block in the page: every "<" becomes its JSON escape,
// so the data can never close the enclosing tag early. JSON.parse reads it back unchanged.
function embedJson(data) {
  var errs = validateRoadmap(data);
  if (errs.length) throw new Error('Cannot embed invalid data: ' + errs[0]);
  return JSON.stringify(canonicalize(data)).replace(/</g, '\\u003c');
}
