// Validation, IDs and links. PURE: no DOM, no browser globals.
//
// The roadmap data ("data") has this shape (full description: docs/data-model.md):
//   { version, title, pis[], fundingSources[], epics[], features[], milestones[] }
// validateRoadmap() is the ONE place that decides whether data is acceptable. The same function runs on
// import, on loading saved data, and after every edit, so the rules cannot drift apart.

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

function isNonEmptyText(s) {
  return typeof s === 'string' && s.trim() !== '';
}

function isRoadmapDate(s) {
  return isValidIsoDate(s) && s >= MIN_DATE && s <= MAX_DATE;
}

function isStatusCode(s) {
  return STATUS_CODES.indexOf(s) !== -1;
}

// Optional text field: absent (null/undefined) or a string no longer than max.
function isOptionalText(s, max) {
  return s == null || (typeof s === 'string' && s.length <= max);
}

// ---------- PIs ----------

// Checks a list of PIs and reports problems through add(message). Returns the PIs that are individually
// valid (in the original order) so later checks can still run.
function checkPis(pis, add) {
  var valid = [];
  pis.forEach(function (p, i) {
    var label = isPlainObject(p) && isNonEmptyText(p.name) ? p.name : 'PI #' + (i + 1);
    if (!isPlainObject(p) || !isNonEmptyText(p.name)) {
      add(label + ' needs a name.');
      return;
    }
    if (p.name.length > MAX_NAME_LENGTH) {
      add(label + ': name is too long (' + MAX_NAME_LENGTH + ' characters at most).');
      return;
    }
    if (!isRoadmapDate(p.start) || !isRoadmapDate(p.end)) {
      add(label + ' needs valid start and end dates (' + MIN_DATE + ' to ' + MAX_DATE + ').');
      return;
    }
    if (p.end < p.start) {
      add(label + ' ends before it starts.');
      return;
    }
    if (p.sprintWeeks != null &&
        !(Number.isInteger(p.sprintWeeks) && p.sprintWeeks >= MIN_SPRINT_WEEKS && p.sprintWeeks <= MAX_SPRINT_WEEKS)) {
      add(label + ': sprintWeeks must be a whole number from ' + MIN_SPRINT_WEEKS + ' to ' + MAX_SPRINT_WEEKS + '.');
      return;
    }
    valid.push(p);
  });
  var sorted = valid.slice().sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
  for (var i = 1; i < sorted.length; i++) {
    if (sorted[i].start <= sorted[i - 1].end) add(sorted[i - 1].name + ' and ' + sorted[i].name + ' overlap.');
  }
  return valid;
}

// Validates a list of PIs typed into the PI dates dialog. Returns { ok, pis } (cleaned, sorted by start,
// sprintWeeks filled in) or { ok:false, errors }.
function normalizePis(list) {
  var errors = [];
  if (!Array.isArray(list) || list.length === 0) return { ok: false, errors: ['At least one PI is required.'] };
  checkPis(list, function (m) { if (errors.length < MAX_ERRORS) errors.push(m); });
  if (errors.length) return { ok: false, errors: errors };
  var pis = list.map(function (p) {
    return { name: p.name.trim(), start: p.start, end: p.end, sprintWeeks: p.sprintWeeks || DEFAULT_SPRINT_WEEKS };
  }).sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
  return { ok: true, pis: pis };
}

// ---------- the whole roadmap ----------

// Returns a list of problems (empty = valid). Never throws, whatever it is given.
function validateRoadmap(j) {
  var errs = [];
  function add(m) { if (errs.length < MAX_ERRORS) errs.push(m); }

  if (!isPlainObject(j)) return ['The file is not a roadmap export (expected a JSON object).'];
  if (j.version !== SCHEMA_VERSION) return ['Unsupported or missing "version" (expected ' + SCHEMA_VERSION + ').'];
  if (j.title != null && (typeof j.title !== 'string' || j.title.length > MAX_TITLE_LENGTH)) {
    add('"title" must be text of at most ' + MAX_TITLE_LENGTH + ' characters.');
  }
  ['pis', 'fundingSources', 'epics', 'features', 'milestones'].forEach(function (k) {
    if (!Array.isArray(j[k])) add('"' + k + '" must be a list.');
  });
  if (errs.length) return errs;

  if (!j.pis.length) add('At least one PI is required.');
  if (!j.fundingSources.length) add('At least one funding source is required.');
  var pis = checkPis(j.pis, add);

  // funding sources
  var fundIds = Object.create(null);
  var fundNames = Object.create(null);
  j.fundingSources.forEach(function (f, i) {
    if (!isPlainObject(f) || !isNonEmptyText(f.id) || !isNonEmptyText(f.name) || !/^#[0-9a-f]{6}$/i.test(f.colour || '')) {
      add('Funding source ' + (i + 1) + ' needs an id, a name and a #rrggbb colour.');
      return;
    }
    if (f.name.length > MAX_NAME_LENGTH) { add('Funding source ' + f.name.slice(0, 30) + ': name is too long.'); return; }
    if (fundIds[f.id]) add('Duplicate funding source id ' + f.id + '.');
    if (fundNames[f.name.trim().toLowerCase()]) add('Duplicate funding source name ' + f.name + '.');
    fundIds[f.id] = true;
    fundNames[f.name.trim().toLowerCase()] = true;
  });

  // ids are unique across epics, features and milestones, ignoring case
  var seenIds = Object.create(null);
  function checkId(id, label) {
    if (!isNonEmptyText(id)) { add(label + ' needs an id.'); return; }
    if (!ID_PATTERN.test(id)) {
      add('Id "' + String(id).slice(0, 30) + '" must be 1 to 30 letters, digits, dots, dashes or underscores.');
      return;
    }
    var key = id.toLowerCase();
    if (seenIds[key]) add('Duplicate id ' + id + ' (ids are not case-sensitive).');
    seenIds[key] = true;
  }
  // name, description and Jira key rules shared by every item kind
  function checkCommon(o, w) {
    if (!isNonEmptyText(o.name)) add(w + ' needs a name.');
    else if (o.name.length > MAX_NAME_LENGTH) add(w + ': name is too long (' + MAX_NAME_LENGTH + ' characters at most).');
    if (!isOptionalText(o.description, MAX_DESCRIPTION_LENGTH)) add(w + ': description must be text of at most ' + MAX_DESCRIPTION_LENGTH + ' characters.');
    if (!isOptionalText(o.jiraKey, MAX_JIRA_KEY_LENGTH)) add(w + ': jiraKey must be text of at most ' + MAX_JIRA_KEY_LENGTH + ' characters.');
  }

  var epicIds = Object.create(null);
  j.epics.forEach(function (e) {
    if (!isPlainObject(e)) { add('An epic entry is invalid.'); return; }
    checkId(e.id, 'An epic');
    if (isNonEmptyText(e.id)) epicIds[e.id] = true;
    var w = 'Epic ' + e.id;
    checkCommon(e, w);
    if (!fundIds[e.fundingSourceId]) add(w + ' has an unknown funding source.');
    if (!isStatusCode(e.status)) add(w + ' has an invalid status.');
    if (!pis.some(function (p) { return p.start === e.start; })) add(w + ' must start on a PI start date.');
    if (!pis.some(function (p) { return p.end === e.end; })) add(w + ' must end on a PI end date.');
    if (isRoadmapDate(e.start) && isRoadmapDate(e.end) && e.end < e.start) add(w + ' ends before it starts.');
  });

  var milestoneIds = Object.create(null);
  j.milestones.forEach(function (m) {
    if (!isPlainObject(m)) { add('A milestone entry is invalid.'); return; }
    checkId(m.id, 'A milestone');
    if (isNonEmptyText(m.id)) milestoneIds[m.id] = true;
    var w = 'Milestone ' + m.id;
    checkCommon(m, w);
    if (MILESTONE_KINDS.indexOf(m.kind) === -1) add(w + ' kind must be "milestone" or "deliverable".');
    if (!isRoadmapDate(m.date)) add(w + ' needs a valid date.');
  });

  j.features.forEach(function (f) {
    if (!isPlainObject(f)) { add('A feature entry is invalid.'); return; }
    checkId(f.id, 'A feature');
    var w = 'Feature ' + f.id;
    checkCommon(f, w);
    if (FEATURE_TYPES.indexOf(f.type) === -1) add(w + ' type must be "F" or "T".');
    if (!fundIds[f.fundingSourceId]) add(w + ' has an unknown funding source.');
    if (!isStatusCode(f.status)) add(w + ' has an invalid status.');
    if (!isRoadmapDate(f.start) || !isRoadmapDate(f.end)) {
      add(w + ' needs valid start and end dates.');
    } else {
      if (f.end < f.start) add(w + ' ends before it starts.');
      var home = null;
      for (var i = 0; i < pis.length; i++) {
        if (pis[i].start <= f.start && f.start <= pis[i].end) { home = pis[i]; break; }
      }
      if (!home || f.end > home.end) add(w + ' must sit inside a single PI.');
    }
    if (!Array.isArray(f.epicIds)) {
      add(w + ' epicIds must be a list.');
    } else {
      var linked = Object.create(null);
      f.epicIds.forEach(function (id) {
        if (typeof id !== 'string' || !epicIds[id]) add(w + ' links to an unknown epic.');
        else if (linked[id]) add(w + ' links to epic ' + id + ' twice.');
        linked[id] = true;
      });
    }
    if (f.needBy != null && f.needBy !== '' && !isRoadmapDate(f.needBy)) add(w + ' needBy is not a valid date.');
    if (f.milestoneId != null && f.milestoneId !== '' &&
        (typeof f.milestoneId !== 'string' || !milestoneIds[f.milestoneId])) {
      add(w + ' links to an unknown milestone.');
    }
  });
  return errs;
}

// ---------- looking items up ----------

var ITEM_LISTS = { epic: 'epics', feature: 'features', milestone: 'milestones' };

function listFor(data, kind) {
  var key = ITEM_LISTS[kind];
  if (!key) throw new Error('Unknown item kind: ' + kind);
  return data[key];
}

// The item of that kind with exactly that id, or null.
function findItem(data, kind, id) {
  var list = listFor(data, kind);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

// Every item as { kind, item }.
function allItems(data) {
  var out = [];
  ['epic', 'feature', 'milestone'].forEach(function (kind) {
    listFor(data, kind).forEach(function (item) { out.push({ kind: kind, item: item }); });
  });
  return out;
}

// ---------- IDs ----------

// The item already using this id (ignoring case), or null. 'except' is { kind, id } for the item being
// edited, so an item never conflicts with itself.
function idConflict(data, id, except) {
  var key = String(id).toLowerCase();
  var all = allItems(data);
  for (var i = 0; i < all.length; i++) {
    var isSelf = except && all[i].kind === except.kind && all[i].item.id === except.id;
    if (!isSelf && String(all[i].item.id).toLowerCase() === key) return all[i];
  }
  return null;
}

// '' when the id is acceptable, otherwise a message for the user.
function idProblem(data, id, except) {
  if (typeof id !== 'string' || id === '') return 'ID is required.';
  if (!ID_PATTERN.test(id)) return 'Use 1 to 30 letters, digits, dots, dashes or underscores (no spaces).';
  var clash = idConflict(data, id, except);
  if (clash) return 'ID ' + clash.item.id + ' is already used by "' + clash.item.name + '" (IDs are not case-sensitive).';
  return '';
}

// A free id such as "F11": the prefix plus one more than the highest number already used with that prefix.
function suggestId(data, prefix, except) {
  var max = 0;
  var re = new RegExp('^' + prefix + '(\\d+)$', 'i');
  allItems(data).forEach(function (x) {
    var m = re.exec(String(x.item.id));
    if (m && +m[1] > max) max = +m[1];
  });
  var n = max + 1;
  while (idConflict(data, prefix + n, except)) n++;
  return prefix + n;
}

// Everything the user can be told about a funding source in use.
function fundingSourceUsage(data, id) {
  return {
    epics: data.epics.filter(function (e) { return e.fundingSourceId === id; }).map(function (e) { return e.id; }),
    features: data.features.filter(function (f) { return f.fundingSourceId === id; }).map(function (f) { return f.id; })
  };
}
