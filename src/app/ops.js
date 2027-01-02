// Edits to the roadmap. PURE: no DOM, no browser globals.
//
// Every function takes the data and returns { ok:true, data, ... } or { ok:false, errors }.
// The input data is NEVER changed: each call works on a copy, so undo/redo (M4) is simply "keep old copies".
// A successful result has always passed validateRoadmap(), so a bad edit cannot reach the screen or storage.

function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

function fail(errors) {
  return { ok: false, errors: Array.isArray(errors) ? errors : [errors] };
}

// Runs the full validation on an edited copy. Returns { ok:true, data } or { ok:false, errors }.
function accept(next) {
  var errs = validateRoadmap(next);
  return errs.length ? fail(errs) : { ok: true, data: next };
}

// ---------- title ----------

// A blank title is ignored (keeps the current one); long titles are rejected.
function setTitle(data, title) {
  if (typeof title !== 'string') return fail('Title must be text.');
  var t = title.trim();
  if (t === '') return { ok: true, data: data };
  if (t.length > MAX_TITLE_LENGTH) return fail('Title is too long (' + MAX_TITLE_LENGTH + ' characters at most).');
  var next = clone(data);
  next.title = t;
  return { ok: true, data: next };
}

// ---------- items ----------

// Builds a new item with sensible defaults. Does NOT add it. The caller edits it and passes it to addItem().
//   kind: 'epic' | 'feature' | 'milestone'
//   options: { type:'F'|'T', pi:index of the PI to start in, epicId, length: one of NEW_FEATURE_LENGTHS (features) }
function newItem(data, kind, options) {
  options = options || {};
  var pis = data.pis;
  var piIndex = Number.isInteger(options.pi) && options.pi >= 0 && options.pi < pis.length ? options.pi : 0;
  var pi = pis[piIndex];
  if (kind === 'epic') {
    return {
      id: suggestId(data, ID_PREFIX.epic), jiraKey: '', name: 'New epic', description: '',
      fundingSourceId: data.fundingSources[0].id, start: pi.start, end: pi.end, status: 'ns'
    };
  }
  if (kind === 'milestone') {
    return {
      id: suggestId(data, ID_PREFIX.milestone), jiraKey: '', name: 'New milestone', description: '',
      kind: 'milestone', date: isoFromDay(Math.round((dayNumber(pi.start) + dayNumber(pi.end)) / 2))
    };
  }
  if (kind === 'feature') {
    var type = options.type === 'T' ? 'T' : 'F';
    // defaults to the highlighted epic if one is given, otherwise the first epic
    var epic = (options.epicId && findItem(data, 'epic', options.epicId)) || data.epics[0] || null;
    return {
      id: suggestId(data, ID_PREFIX[type]), jiraKey: '', name: type === 'T' ? 'New enabler' : 'New feature',
      description: '', type: type,
      fundingSourceId: epic ? epic.fundingSourceId : data.fundingSources[0].id,
      start: pi.start, end: newFeatureEnd(pi, options.length),
      status: 'ns', epicIds: epic ? [epic.id] : [], needBy: null, milestoneId: null
    };
  }
  throw new Error('Unknown item kind: ' + kind);
}

function addItem(data, kind, item) {
  var next = clone(data);
  listFor(next, kind).push(clone(item));
  return accept(next);
}

// Replaces an item with edited values. If the id changed, every link to the old id is repointed.
// Returns { ok, data, idChanged } or { ok:false, errors }.
function updateItem(data, kind, id, changes) {
  var current = findItem(data, kind, id);
  if (!current) return fail('That item no longer exists.');
  var edited = clone(current);
  Object.keys(changes).forEach(function (k) { edited[k] = changes[k]; });

  var problem = idProblem(data, edited.id, { kind: kind, id: id });
  if (problem) return fail(problem);

  var next = clone(data);
  var list = listFor(next, kind);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) { list[i] = edited; break; }
  }
  if (edited.id !== id) repointLinks(next, kind, id, edited.id);
  var res = accept(next);
  if (res.ok) res.idChanged = edited.id !== id;
  return res;
}

// Points every link at a renamed id: epic links and milestone links on features.
function repointLinks(data, kind, oldId, newId) {
  if (kind === 'epic') {
    data.features.forEach(function (f) {
      f.epicIds = f.epicIds.map(function (x) { return x === oldId ? newId : x; });
    });
  } else if (kind === 'milestone') {
    data.features.forEach(function (f) { if (f.milestoneId === oldId) f.milestoneId = newId; });
  }
}

// What deleting an item would affect, so the UI can warn first.
//   { featuresLeftWithoutEpic: [ids]  (deleting an epic that is a feature's only epic),
//     featuresLosingMilestone: [ids]  (deleting a milestone that features are linked to) }
function deleteImpact(data, kind, id) {
  var out = { featuresLeftWithoutEpic: [], featuresLosingMilestone: [] };
  if (kind === 'epic') {
    data.features.forEach(function (f) {
      if (f.epicIds.indexOf(id) !== -1 && f.epicIds.length === 1) out.featuresLeftWithoutEpic.push(f.id);
    });
  } else if (kind === 'milestone') {
    data.features.forEach(function (f) { if (f.milestoneId === id) out.featuresLosingMilestone.push(f.id); });
  }
  return out;
}

// Deletes an item and cleans up links: an epic is removed from features' epic lists; a milestone is
// unlinked from features (their need-by date is kept).
function deleteItem(data, kind, id) {
  if (!findItem(data, kind, id)) return fail('That item no longer exists.');
  var next = clone(data);
  var list = listFor(next, kind);
  list.splice(list.findIndex(function (x) { return x.id === id; }), 1);
  if (kind === 'epic') {
    next.features.forEach(function (f) { f.epicIds = f.epicIds.filter(function (x) { return x !== id; }); });
  } else if (kind === 'milestone') {
    next.features.forEach(function (f) { if (f.milestoneId === id) f.milestoneId = null; });
  }
  return accept(next);
}

// ---------- dragging ----------

// Applies a drag/resize to one item.
//   view: 'single' | '3pi' | 'product'   mode: 'move' | 'resize-start' | 'resize-end'
//   delta: whole days the pointer moved since the drag began (positive = later)
// Milestones only move. Epics snap to whole PIs. Features snap to sprints in the single view, otherwise to weeks.
// Always computed from the dates the item had when the drag began, so a drag is repeatable.
function dragItem(data, kind, id, view, mode, delta, originalDates) {
  var item = findItem(data, kind, id);
  if (!item) return fail('That item no longer exists.');
  if (!Number.isInteger(delta)) return fail('delta must be a whole number of days.');
  var o = originalDates || item;
  var next = clone(data);
  var target = findItem(next, kind, id);
  if (kind === 'milestone') {
    if (mode !== 'move') return fail('Milestones and deliverables can only be moved.');
    var d = dayNumber(o.date) + delta;
    var lo = dayNumber(MIN_DATE);
    var hi = dayNumber(MAX_DATE);
    target.date = isoFromDay(Math.max(lo, Math.min(hi, d)));
  } else if (kind === 'epic') {
    var e = moveEpic(data.pis, mode, o.start, o.end, delta);
    target.start = e.start;
    target.end = e.end;
  } else {
    var f = view === 'single'
      ? snapFeatureToSprints(data.pis, mode, o.start, o.end, delta)
      : snapFeatureToWeeks(data.pis, mode, o.start, o.end, delta);
    target.start = f.start;
    target.end = f.end;
  }
  return accept(next);
}

// ---------- PIs ----------

// What saving a new list of PIs would change, so the UI can show a preview before applying it.
// Returns { epicsChanged:[{id, from:{start,end}, to:{start,end}}], featuresChanged:[...] }.
function previewPiChange(data, newPis) {
  var norm = normalizePis(newPis);
  if (!norm.ok) return { ok: false, errors: norm.errors };
  var out = { ok: true, pis: norm.pis, epicsChanged: [], featuresChanged: [] };
  data.epics.forEach(function (e) {
    var to = snapEpicToPis(norm.pis, e.start, e.end);
    if (to.start !== e.start || to.end !== e.end) out.epicsChanged.push({ id: e.id, from: { start: e.start, end: e.end }, to: to });
  });
  data.features.forEach(function (f) {
    var to = fitFeatureToPi(norm.pis, f.start, f.end);
    if (to.start !== f.start || to.end !== f.end) out.featuresChanged.push({ id: f.id, from: { start: f.start, end: f.end }, to: to });
  });
  return out;
}

// Replaces the PIs. Epics re-snap to whole PIs and features are pulled inside their PI.
function setPis(data, newPis) {
  var norm = normalizePis(newPis);
  if (!norm.ok) return fail(norm.errors);
  var next = clone(data);
  next.pis = norm.pis;
  next.epics.forEach(function (e) {
    var to = snapEpicToPis(norm.pis, e.start, e.end);
    e.start = to.start;
    e.end = to.end;
  });
  next.features.forEach(function (f) {
    var to = fitFeatureToPi(norm.pis, f.start, f.end);
    f.start = to.start;
    f.end = to.end;
  });
  return accept(next);
}

// ---------- funding sources ----------

// Replaces the funding sources. A source still used by an epic or feature cannot be removed.
function setFundingSources(data, list) {
  if (!Array.isArray(list) || list.length === 0) return fail('At least one funding source is required.');
  var cleaned = list.map(function (f) {
    return { id: f.id, name: typeof f.name === 'string' ? f.name.trim() : f.name, colour: typeof f.colour === 'string' ? f.colour.toLowerCase() : f.colour };
  });
  var keep = Object.create(null);
  cleaned.forEach(function (f) { keep[f.id] = true; });
  var blocked = [];
  data.fundingSources.forEach(function (f) {
    if (!keep[f.id]) {
      var use = fundingSourceUsage(data, f.id);
      if (use.epics.length || use.features.length) {
        blocked.push('Funding source ' + f.name + ' is still used by ' + use.epics.concat(use.features).join(', ') + ' and cannot be removed.');
      }
    }
  });
  if (blocked.length) return fail(blocked);
  var next = clone(data);
  next.fundingSources = cleaned;
  return accept(next);
}

// A free funding source id such as "FS6".
function nextFundingSourceId(data) {
  var max = 0;
  data.fundingSources.forEach(function (f) {
    var m = /^FS(\d+)$/.exec(String(f.id));
    if (m && +m[1] > max) max = +m[1];
  });
  var n = max + 1;
  while (data.fundingSources.some(function (f) { return f.id === 'FS' + n; })) n++;
  return 'FS' + n;
}
