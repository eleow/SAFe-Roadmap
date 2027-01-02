// PIs, sprints and the drag/resize snapping rules. PURE: no DOM, no browser globals.
//
// "pis" is an array of { name, start, end, sprintWeeks } sorted by start date with no overlaps
// (rules.normalizePis produces that). Dates are ISO strings. Functions never change their inputs.
//
// Snapping rules (see docs/requirements.md):
//   - Epics always start at a PI start and end at a PI end (whole PIs).
//   - Features and enablers always sit inside ONE PI.
//   - In the Single PI view features snap to sprints; in the other views they snap to weeks
//     (counted from each sprint start, so week edges always line up with sprint edges).
//   - Resizing snaps only the dragged edge; the other edge stays where it was.
//   - The last sprint of every PI is the IP (Innovation and Planning) sprint.

function checkDragMode(mode) {
  if (DRAG_MODES.indexOf(mode) === -1) throw new Error('Unknown drag mode: ' + mode);
}

// ---------- finding PIs ----------

// Index of the PI that contains the date, or -1 (the date is in a gap or outside all PIs).
function piIndexContaining(pis, iso) {
  for (var i = 0; i < pis.length; i++) {
    if (pis[i].start <= iso && iso <= pis[i].end) return i;
  }
  return -1;
}

function distanceToPi(pi, d) {
  var s = dayNumber(pi.start);
  var e = dayNumber(pi.end);
  return d < s ? s - d : d > e ? d - e : 0;
}

// Index of the PI containing day number d, or the closest one (first wins a tie). -1 when there are no PIs.
function nearestPiIndexForDay(pis, d) {
  if (!pis.length) return -1;
  var best = 0;
  for (var i = 1; i < pis.length; i++) {
    if (distanceToPi(pis[i], d) < distanceToPi(pis[best], d)) best = i;
  }
  return best;
}

function nearestPiIndex(pis, iso) {
  return nearestPiIndexForDay(pis, dayNumber(iso));
}

// "PI 07", "PI 07 - PI 08", or "between PIs".
function piLabelForRange(pis, start, end) {
  var hit = pis.filter(function (p) { return p.start <= end && p.end >= start; });
  if (!hit.length) return 'between PIs';
  return hit.length === 1 ? hit[0].name : hit[0].name + ' - ' + hit[hit.length - 1].name;
}

// ---------- sprints ----------

// The sprints of one PI: [{ number, ip, start, end }].
// Sprints are sprintWeeks long (default 2), counted from the PI start. The LAST sprint is the IP sprint
// (the final sprintWeeks days-worth before the PI end). Any leftover days are absorbed by the last delivery
// sprint, so the sprints always exactly fill the PI. A PI too short to hold one delivery sprint plus an
// IP sprint has no IP sprint. Delivery sprints are numbered from 1; the IP sprint has number null.
function sprintsOf(pi) {
  var len = (pi.sprintWeeks || DEFAULT_SPRINT_WEEKS) * 7;
  var s = dayNumber(pi.start);
  var e = dayNumber(pi.end);
  var hasIp = e - s + 1 >= 2 * len;
  var deliveryEnd = hasIp ? e - len : e;
  var n = Math.max(1, Math.floor((deliveryEnd - s + 1) / len));
  var out = [];
  for (var i = 0; i < n; i++) {
    out.push({
      number: i + 1,
      ip: false,
      start: isoFromDay(s + i * len),
      end: isoFromDay(i === n - 1 ? deliveryEnd : s + (i + 1) * len - 1)
    });
  }
  if (hasIp) out.push({ number: null, ip: true, start: isoFromDay(e - len + 1), end: isoFromDay(e) });
  return out;
}

// The end date of a new feature or enabler that starts at the start of this PI. length: one of
// NEW_FEATURE_LENGTHS; anything else counts as DEFAULT_NEW_FEATURE_LENGTH. Counts delivery sprints only (all the
// sprints when the PI has no IP sprint): '1sprint' and '2sprints' end at the end of sprint 1 or 2, 'halfpi' at
// the end of half of them rounded down (at least 1), '1pi' at the end of the last one, so a new item never starts
// in the IP sprint. Never past the PI end, because the sprints fill the PI exactly.
function newFeatureEnd(pi, length) {
  var delivery = sprintsOf(pi).filter(function (sp) { return !sp.ip; });
  var count = delivery.length;
  var kind = NEW_FEATURE_LENGTHS.indexOf(length) !== -1 ? length : DEFAULT_NEW_FEATURE_LENGTH;
  var n = kind === '1sprint' ? 1
    : kind === '2sprints' ? 2
    : kind === 'halfpi' ? Math.max(1, Math.floor(count / 2))
    : count;
  return delivery[Math.min(n, count) - 1].end;
}

// The IP sprint of a PI, or null if it has none.
function ipSprintOf(pi) {
  var all = sprintsOf(pi);
  var last = all[all.length - 1];
  return last.ip ? last : null;
}

// True when a feature or enabler ({start, end}) overlaps the IP sprint of the PI it starts in.
// Advisory only: planning work in the IP sprint is allowed.
function overlapsIpSprint(pis, item) {
  var i = piIndexContaining(pis, item.start);
  if (i < 0) return false;
  var ip = ipSprintOf(pis[i]);
  return !!ip && item.start <= ip.end && item.end >= ip.start;
}

// Every sprint of every PI in order, with day numbers, for the snapping maths.
function sprintGrid(pis) {
  var out = [];
  pis.forEach(function (pi, piIndex) {
    sprintsOf(pi).forEach(function (sp) {
      out.push({ piIndex: piIndex, ip: sp.ip, s: dayNumber(sp.start), e: dayNumber(sp.end) });
    });
  });
  return out;
}

// ---------- snapping: features and enablers ----------

// Moves or resizes a feature so it covers WHOLE cells of the given grid and stays in one PI.
// mode: 'move' | 'resize-start' | 'resize-end'. delta: whole days the pointer moved since the drag began.
// A feature that is off the grid is shown as it is until moved; the first move snaps all of it.
// A resize snaps only the edge being dragged: the other edge stays exactly where it was, even off the grid.
// grid: [{ piIndex, s, e }] in day numbers, every cell of every PI in order.
function snapFeatureToGrid(grid, mode, start, end, delta) {
  checkDragMode(mode);
  if (!grid.length) return { start: start, end: end };
  var gs = dayNumber(start);
  var ge = dayNumber(end);

  function nearest(from, to, key, d) {
    var best = from;
    for (var i = from; i <= to; i++) {
      if (Math.abs(grid[i][key] - d) < Math.abs(grid[best][key] - d)) best = i;
    }
    return best;
  }
  function indexAt(d) {
    for (var i = 0; i < grid.length; i++) {
      if (grid[i].s <= d && d <= grid[i].e) return i;
    }
    return nearest(0, grid.length - 1, 's', d);
  }
  function rangeOfPi(piIndex) {
    var first = -1;
    var last = -1;
    for (var i = 0; i < grid.length; i++) {
      if (grid[i].piIndex === piIndex) {
        if (first < 0) first = i;
        last = i;
      }
    }
    return { first: first, last: last };
  }

  var si = indexAt(gs);
  var own = rangeOfPi(grid[si].piIndex);
  var ei = Math.min(Math.max(indexAt(ge), si), own.last);
  var s;
  var e;
  if (mode === 'move') {
    var span = ei - si;
    var t0 = nearest(0, grid.length - 1, 's', gs + delta);
    var target = rangeOfPi(grid[t0].piIndex);
    var len = Math.min(span, target.last - target.first);
    var t = Math.max(target.first, Math.min(t0, target.last - len));
    s = grid[t].s;
    e = grid[t + len].e;
  } else if (mode === 'resize-start') {
    s = Math.min(grid[nearest(own.first, ei, 's', gs + delta)].s, ge);
    e = ge;
  } else {
    s = gs;
    e = Math.max(grid[nearest(si, own.last, 'e', ge + delta)].e, gs);
  }
  return { start: isoFromDay(s), end: isoFromDay(e) };
}

// Single PI view. Moves or resizes a feature so it covers WHOLE sprints and stays in one PI.
function snapFeatureToSprints(pis, mode, start, end, delta) {
  return snapFeatureToGrid(sprintGrid(pis), mode, start, end, delta);
}

// Every week of every PI in order, with day numbers, for the snapping maths.
// Weeks are counted from each SPRINT start, so every sprint edge (including the IP sprint) is also a week edge.
// A sprint that is not a whole number of weeks (the last delivery sprint can absorb leftover days) gives its
// spare days to its last week, so a week is never shorter than 7 days unless the whole sprint is.
function weekGrid(pis) {
  var out = [];
  sprintGrid(pis).forEach(function (sp) {
    var n = Math.max(1, Math.floor((sp.e - sp.s + 1) / 7));
    for (var i = 0; i < n; i++) {
      out.push({ piIndex: sp.piIndex, s: sp.s + i * 7, e: i === n - 1 ? sp.e : sp.s + i * 7 + 6 });
    }
  });
  return out;
}

// 3-PI and Product views. Moves or resizes a feature so it covers WHOLE weeks and stays in one PI.
function snapFeatureToWeeks(pis, mode, start, end, delta) {
  return snapFeatureToGrid(weekGrid(pis), mode, start, end, delta);
}

// Pulls a feature's dates inside the PI nearest to its start (used when PI dates are edited).
function fitFeatureToPi(pis, start, end) {
  var i = nearestPiIndex(pis, start);
  if (i < 0) return { start: start, end: end };
  var ps = dayNumber(pis[i].start);
  var pe = dayNumber(pis[i].end);
  var s = Math.min(Math.max(dayNumber(start), ps), pe);
  var e = Math.min(Math.max(dayNumber(end), s), pe);
  return { start: isoFromDay(s), end: isoFromDay(e) };
}

// ---------- snapping: epics ----------

// Epics move and resize by whole PIs. The result always starts at a PI start and ends at a PI end.
function moveEpic(pis, mode, start, end, delta) {
  checkDragMode(mode);
  if (!pis.length) return { start: start, end: end };
  var ds = dayNumber(start);
  var de = dayNumber(end);
  var si = nearestPiIndex(pis, start);
  var ei = nearestPiIndex(pis, end);
  if (mode === 'move') {
    var shift = nearestPiIndexForDay(pis, ds + delta) - si;
    shift = Math.max(-si, Math.min(shift, pis.length - 1 - ei));
    return { start: pis[si + shift].start, end: pis[ei + shift].end };
  }
  if (mode === 'resize-start') {
    return { start: pis[Math.min(nearestPiIndexForDay(pis, ds + delta), ei)].start, end: end };
  }
  return { start: start, end: pis[Math.max(nearestPiIndexForDay(pis, de + delta), si)].end };
}

// Snaps any epic dates to whole PIs (used when PI dates are edited, and for typed dates).
function snapEpicToPis(pis, start, end) {
  if (!pis.length) return { start: start, end: end };
  var i = nearestPiIndex(pis, start);
  var j = nearestPiIndex(pis, end);
  if (j < i) j = i;
  return { start: pis[i].start, end: pis[j].end };
}
