// Read-only questions about the data. PURE: no DOM, no browser globals.

// A feature is late when it finishes after its need-by date.
function isLate(feature) {
  return !!feature.needBy && feature.end > feature.needBy;
}

// Days after the need-by date that the feature finishes (0 when not late or no need-by date).
function lateDays(feature) {
  return isLate(feature) ? daysBetween(feature.needBy, feature.end) : 0;
}

// What lights up when an item is selected: [{ kind, id }, ...] (not including the item itself).
//   epic      -> the features and enablers that support it
//   feature   -> its epics and its linked milestone/deliverable
//   milestone -> the features linked to it
function linkedItems(data, kind, id) {
  var out = [];
  if (kind === 'epic') {
    data.features.forEach(function (f) { if (f.epicIds.indexOf(id) !== -1) out.push({ kind: 'feature', id: f.id }); });
  } else if (kind === 'feature') {
    var f = findItem(data, 'feature', id);
    if (f) {
      f.epicIds.forEach(function (e) { out.push({ kind: 'epic', id: e }); });
      if (f.milestoneId) out.push({ kind: 'milestone', id: f.milestoneId });
    }
  } else if (kind === 'milestone') {
    data.features.forEach(function (f) { if (f.milestoneId === id) out.push({ kind: 'feature', id: f.id }); });
  }
  return out;
}

// Stacks features into rows so none overlap in time. Returns { lanes: { id: rowNumber }, count }.
// Deterministic: ordered by start, then end, then id. A feature may start the day after another ends.
function packLanes(features) {
  return packSorted(features.slice().sort(function (a, b) {
    if (a.start !== b.start) return a.start < b.start ? -1 : 1;
    if (a.end !== b.end) return a.end < b.end ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }));
}

// Same stacking for epics. Epics are given in list order. They are placed by start date; epics that start on the
// same day (the same PI) keep their list order, so the first listed is the topmost. Same return shape as packLanes.
function packEpicLanes(epics) {
  var indexed = epics.map(function (e, i) { return { epic: e, index: i }; });
  indexed.sort(function (a, b) {
    if (a.epic.start !== b.epic.start) return a.epic.start < b.epic.start ? -1 : 1;
    return a.index - b.index;
  });
  return packSorted(indexed.map(function (x) { return x.epic; }));
}

// First-fit stacking of items already in placement order: each goes in the first row whose last item ended
// before it starts.
function packSorted(sorted) {
  var rowEnds = [];
  var lanes = {};
  sorted.forEach(function (f) {
    var row = -1;
    for (var i = 0; i < rowEnds.length; i++) {
      if (rowEnds[i] < f.start) { row = i; break; }
    }
    if (row < 0) { row = rowEnds.length; rowEnds.push(''); }
    rowEnds[row] = f.end;
    lanes[f.id] = row;
  });
  return { lanes: lanes, count: Math.max(1, rowEnds.length) };
}

// How many PIs each view shows. The product view length is configurable (3 to 12 PIs).
function piCountForView(view, productCount) {
  if (view === 'single') return 1;
  if (view === '3pi') return 3;
  if (view === 'product') {
    var n = Number.isInteger(productCount) ? productCount : 6;
    return Math.max(3, Math.min(12, n));
  }
  throw new Error('Unknown view: ' + view);
}

// The visible range: { startIndex, count, start, end }. Fewer PIs than the view wants just shows them all,
// and the starting PI is pulled back so the view never runs past the last PI.
function viewRange(pis, view, startIndex, productCount) {
  if (!pis.length) throw new Error('There are no PIs.');
  var count = Math.min(piCountForView(view, productCount), pis.length);
  var first = Math.max(0, Math.min(Number.isInteger(startIndex) ? startIndex : 0, pis.length - count));
  return { startIndex: first, count: count, start: pis[first].start, end: pis[first + count - 1].end };
}

// True when any part of [start, end] is inside the visible range.
function intersectsRange(range, start, end) {
  return end >= range.start && start <= range.end;
}
