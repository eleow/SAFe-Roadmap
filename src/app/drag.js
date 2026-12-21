// Drag and resize: the parts that do not need the page. PURE: no DOM, no browser globals.
// main.js reads the pointer and the track width; everything it then decides is done here so it can be tested.
//
// The snapping itself lives in pis.js and is applied through ops.dragItem(). This file turns pointer movement
// into whole days, decides when a press becomes a drag, and works out the notice shown after a drop.

// The pointer must move this many pixels sideways before a press counts as a drag (below it, it is a click).
var DRAG_THRESHOLD_PX = 4;

// Pixels moved -> whole days, for a track that is trackWidthPx wide and shows spanDays days.
function pixelsToDays(dxPx, trackWidthPx, spanDays) {
  if (!isFinite(dxPx) || !(trackWidthPx > 0) || !(spanDays > 0)) return 0;
  var days = Math.round((dxPx * spanDays) / trackWidthPx);
  return days === 0 ? 0 : days; // never -0
}

function isDragDistance(dxPx) {
  return Math.abs(dxPx) > DRAG_THRESHOLD_PX;
}

// Which gestures an item allows. Milestones and deliverables only move; epics and features also resize.
function allowedDragMode(kind, mode) {
  if (DRAG_MODES.indexOf(mode) === -1) return false;
  if (kind === 'milestone') return mode === 'move';
  return kind === 'epic' || kind === 'feature';
}

// Keyboard nudge: how many days an arrow key moves an item (direction -1 = earlier, +1 = later), or 0 when it
// cannot move that way. Passed to dragPreview as an ordinary move, so every drag rule still applies.
//   milestone: 1 day (7 with Shift)
//   feature outside the Single PI view: 1 week (7 days; 14 with Shift)
//   epic: one whole PI      feature in the Single PI view: one whole sprint
function nudgeDelta(data, kind, id, view, direction, big) {
  var step = direction < 0 ? -1 : 1;
  var item = findItem(data, kind, id);
  if (!item) return 0;
  if (kind === 'milestone') return step * (big ? 7 : 1);
  if (kind === 'epic') {
    var i = nearestPiIndex(data.pis, item.start);
    var j = i + step;
    if (i < 0 || j < 0 || j >= data.pis.length) return 0;
    return dayNumber(data.pis[j].start) - dayNumber(data.pis[i].start);
  }
  if (view !== 'single') return step * (big ? 14 : 7);
  var grid = sprintGrid(data.pis);
  var gs = dayNumber(item.start);
  var k = -1;
  for (var n = 0; n < grid.length; n++) {
    if (grid[n].s <= gs && gs <= grid[n].e) { k = n; break; }
  }
  var t = k + step;
  if (k < 0 || t < 0 || t >= grid.length) return 0;
  return grid[t].s - gs;
}

function datesOf(kind, item) {
  return kind === 'milestone' ? { date: item.date } : { start: item.start, end: item.end };
}

// The result of dragging one item `delta` days from the dates it had when the drag began.
// Returns { ok, data, changed, notice } or { ok:false, errors }.
//   changed - the item's dates differ from where it started (an unchanged drop adds no undo step)
//   notice  - text to show after the drop, or '' (a feature moved into a shorter PI is shortened to fit)
function dragPreview(data, kind, id, view, mode, delta, originalDates) {
  if (!allowedDragMode(kind, mode)) return { ok: false, errors: ['That item cannot be changed that way.'] };
  var r = dragItem(data, kind, id, view, mode, delta, originalDates);
  if (!r.ok) return r;
  var start = originalDates || datesOf(kind, findItem(data, kind, id));
  var now = datesOf(kind, findItem(r.data, kind, id));
  var changed = kind === 'milestone' ? now.date !== start.date : now.start !== start.start || now.end !== start.end;
  return { ok: true, data: r.data, changed: changed, notice: shortenedNotice(r.data.pis, kind, mode, start, now) };
}

// A move keeps a feature's length, except when the target PI is too short: then the feature fills that PI.
// (Grid snapping of an off-grid feature only ever lengthens it to whole sprints or weeks, so it never counts here.)
// Resizing changes the length on purpose, so it never shows the notice.
function shortenedNotice(pis, kind, mode, before, after) {
  if (kind !== 'feature' || mode !== 'move') return '';
  var shorter = dayNumber(after.end) - dayNumber(after.start) < dayNumber(before.end) - dayNumber(before.start);
  if (!shorter) return '';
  var i = piIndexContaining(pis, after.start);
  return 'Shortened to fit ' + (i < 0 ? 'its PI' : pis[i].name) + '. Undo (Ctrl+Z) restores it.';
}
