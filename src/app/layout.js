// Board layout: turns the roadmap data into positions. PURE: no DOM, no browser globals.
//
// buildBoard() returns a "model": plain numbers and flags describing exactly what to draw and where.
// Horizontal positions are percentages of the visible date range; vertical positions are pixels.
// render.js turns the model into HTML. Keeping the two apart means all the positioning rules can be
// unit-tested in Node, and the drawing code stays a thin, dumb layer.
//
// What is drawn depends on the view (see docs/requirements.md):
//   single  - one PI; weeks and sprints shown; status icons shown; IP warnings shown
//   3pi     - three PIs by month
//   product - 3 to 12 PIs by quarter
// Only items that overlap the visible range are included.

var BOARD_ROWS = {
  yearHeight: 22, periodHeight: 26, stripHeight: 20,        // the header strips
  piHeight: 48, milestoneHeight: 78,
  epicTop: 6, epicStep: 36, epicPad: 10,                    // epic bars are 28px tall, one per lane
  featurePad: 16                                            // under the last lane of features (the gap is a setting: featureGeometry)
};

// A feature or enabler bar is at least this tall (px). Longer names wrap onto more lines and the bar grows.
var FEATURE_MIN_HEIGHT = 28;

// The gap between lanes of features and enablers is a browser setting (settings.js): 0 to 18 px, 0 by default
// (decided 2 January 2027; before M9 it was a fixed 18 px).
var FEATURE_GAP_MIN = 0;
var FEATURE_GAP_MAX = 18;
var DEFAULT_FEATURE_GAP = 0;

// Where things go in the features row for a gap (px). Returns, all in px:
//   barTop:    from the top of a lane to its bars (the gap)
//   step:      from one lane to the next when every bar has the minimum height
//   markerTop: from the top of a lane to its need-by triangle. With a gap of 10 px or more the triangle sits in the
//              gap with its tip on the bar's top edge (8 at 18 px); in a smaller gap it overlaps the bar's
//              edge, at most half its height into the bar, and only goes above the lane when the gap is under 5 px.
//   lift:      extra space at the top of the row, so the first lane's triangles are never cut off (0 from 5 px up)
// A gap that is missing or not a whole number from FEATURE_GAP_MIN to FEATURE_GAP_MAX means DEFAULT_FEATURE_GAP.
function featureGeometry(gap) {
  var g = Number.isInteger(gap) && gap >= FEATURE_GAP_MIN && gap <= FEATURE_GAP_MAX ? gap : DEFAULT_FEATURE_GAP;
  var markerTop = Math.max(g - NEED_BY_MARKER_HEIGHT, Math.min(g - NEED_BY_MARKER_HEIGHT / 2, 0));
  return { barTop: g, step: g + FEATURE_MIN_HEIGHT, markerTop: markerTop, lift: Math.max(0, -markerTop) };
}

// A feature or enabler bar narrower than this (px) is too narrow to show its name even when wrapped: it shows
// only its ID badge instead (the full name stays available as a hover tooltip). About the width of the badge,
// the bar's padding and roughly six characters of text.
var FEATURE_TEXT_MIN_WIDTH = 110;

// True when a bar of this pixel width has room for its name. Depends only on the width, never on the text, so
// a bar can never flip between the two modes as it grows or shrinks.
function featureShowsText(widthPx) {
  return isFinite(widthPx) && widthPx >= FEATURE_TEXT_MIN_WIDTH;
}

// ---------- pinned rows (the sticky header) ----------
// The header and PI rows always stay in view while the page scrolls. The Milestones and Epics rows can be pinned
// too (a choice kept per browser, never in the roadmap). Pinned rows stack: each sticks just under the ones above.

// The pinned rows may use at most this fraction of the window height; the board keeps the rest. When the wanted
// pins would use more, Epics are let go first, then Milestones. The header and PI rows are always pinned.
// The default; the person can change it in Settings (settings.js), which passes it to fitPins as maxFraction.
// 70% was chosen after trying 30% to 70% (1 January 2027); it was a fixed 45% before M9.
var PINNED_MAX_FRACTION = 0.70;

// One choice per browser, like the theme (THEME_KEY): not part of the roadmap, never exported or saved with a copy.
var PINS_KEY = 'safeRoadmap.pins';

// Reads the saved choice. Anything unreadable or unexpected means "nothing pinned"; only a literal true counts.
function readPins(text) {
  var out = { milestones: false, epics: false };
  if (typeof text !== 'string') return out;
  var parsed;
  try { parsed = JSON.parse(text); } catch (e) { return out; }
  if (!parsed || typeof parsed !== 'object') return out;
  out.milestones = parsed.milestones === true;
  out.epics = parsed.epics === true;
  return out;
}

function pinsText(want) {
  return JSON.stringify({ milestones: !!(want && want.milestones), epics: !!(want && want.epics) });
}

// Decides which wanted pins fit. want: { milestones, epics } (booleans). heights: { head, milestones, epics } in
// pixels, where head is the header plus the PI row. windowHeight: the visible height in pixels (unknown or not
// positive means no limit). hold (optional): an earlier result whose choice of rows is kept as it is; used while
// a drag is in progress, so a row that grows or shrinks under the pointer never pins or unpins mid-gesture (the
// heights and tops still follow the new row heights). maxFraction (optional): the share of the window the pinned
// rows may use, from the Settings; missing or not above 0 and at most 1 means PINNED_MAX_FRACTION. Returns
//   milestones, epics: 'pinned' | 'short' (wanted, but the window is too short) | 'off'
//   height: pixels the pinned stack takes
//   tops:   where each row sticks (pixels from the top of the window)
function fitPins(want, heights, windowHeight, hold, maxFraction) {
  function px(n) { return isFinite(n) && n > 0 ? n : 0; }
  var head = px(heights && heights.head);
  var rowM = px(heights && heights.milestones);
  var rowE = px(heights && heights.epics);
  var fraction = typeof maxFraction === 'number' && maxFraction > 0 && maxFraction <= 1 ? maxFraction : PINNED_MAX_FRACTION;
  var limit = isFinite(windowHeight) && windowHeight > 0 ? windowHeight * fraction : Infinity;
  var wantM = !!(want && want.milestones);
  var wantE = !!(want && want.epics);
  var m = wantM;
  var e = wantE;
  function total() { return head + (m ? rowM : 0) + (e ? rowE : 0); }
  if (e && total() > limit) e = false;
  if (m && total() > limit) m = false;
  if (hold) { m = wantM && hold.milestones === 'pinned'; e = wantE && hold.epics === 'pinned'; }
  return {
    milestones: m ? 'pinned' : wantM ? 'short' : 'off',
    epics: e ? 'pinned' : wantE ? 'short' : 'off',
    height: total(),
    tops: { milestones: head, epics: head + (m ? rowM : 0) }
  };
}

// A PI longer than this (days) is too long to label week by week, so weeks and sprints are left out.
var MAX_DETAIL_DAYS = 1000;

// A milestone closer than this to the left or right edge (percent of the track) has its label anchored to
// that edge, so the 110px label cannot spill outside the board. 5% of a ~900px track is ~45px.
var LABEL_EDGE_PERCENT = 6;

// ISO date for the first day of a month; the month may be past 11 (wraps into the next year).
function monthStartIso(year, month0) {
  var y = year + Math.floor(month0 / 12);
  var m = ((month0 % 12) + 12) % 12;
  return y + '-' + (m < 9 ? '0' : '') + (m + 1) + '-01';
}

// ---------- header strips (each returns [{ start, end, label, title? }] in day numbers) ----------

function axisYears(lo, hi) {
  var out = [];
  var last = +isoFromDay(hi).slice(0, 4);
  for (var y = +isoFromDay(lo).slice(0, 4); y <= last; y++) {
    out.push({
      start: Math.max(dayNumber(y + '-01-01'), lo),
      end: Math.min(dayNumber(y + '-12-31'), hi),
      label: String(y)
    });
  }
  return out;
}

// Months (single and 3-PI views) or calendar quarters (product view). Partial months at the edges are clipped.
function axisPeriods(lo, hi, view) {
  var step = view === 'product' ? 3 : 1;
  var first = isoFromDay(lo);
  var y = +first.slice(0, 4);
  var m = +first.slice(5, 7) - 1;
  if (step === 3) m = Math.floor(m / 3) * 3;
  var out = [];
  for (var guard = 0; guard < 1300; guard++) {
    var a0 = dayNumber(monthStartIso(y, m));
    if (a0 > hi) break;
    var next = dayNumber(monthStartIso(y, m + step));
    out.push({
      start: Math.max(a0, lo),
      end: Math.min(next - 1, hi),
      label: step === 3 ? 'Q' + (m / 3 + 1) : MONTH_SHORT[m]
    });
    m += step;
    if (m >= 12) { m -= 12; y += 1; }
  }
  return out;
}

// Seven-day columns counted from the start of the visible range: W1, W2, ...
function axisWeeks(lo, hi) {
  var out = [];
  for (var a = lo, i = 1; a <= hi; a += 7, i++) {
    out.push({ start: a, end: Math.min(a + 6, hi), label: 'W' + i });
  }
  return out;
}

// Every sprint of the given PIs: S1, S2, ... and IP.
function axisSprints(pis) {
  var out = [];
  pis.forEach(function (pi) {
    sprintsOf(pi).forEach(function (sp) {
      out.push({
        start: dayNumber(sp.start),
        end: dayNumber(sp.end),
        label: sp.ip ? 'IP' : 'S' + sp.number,
        ip: sp.ip,
        number: sp.number,
        title: (sp.ip ? 'Innovation and Planning sprint' : 'Sprint ' + sp.number) + ': ' + formatDay(sp.start) + ' - ' + formatDay(sp.end)
      });
    });
  });
  return out;
}

// ---------- fitting feature lanes to wrapped text ----------

// Feature and enabler names wrap onto several lines when a bar is narrow, so a bar's height is only known
// once the browser has laid it out. main.js measures every bar and calls this to work out where each lane
// starts, so a tall bar pushes the lanes below it down instead of overlapping them.
//
// bars: [{ lane, height }] with heights in pixels as measured. gap (optional): the gap setting, see featureGeometry.
// Returns { barTops: [px for each bar, same order], lanes: [{ top, height, marker }], rowHeight }, where marker is
// the top of that lane's need-by triangles.
// A lane is as tall as its tallest bar plus the strip above it where the need-by marker sits. A lane with
// no bars still takes the minimum height, and there is always at least one lane. With every bar at the
// minimum height this reproduces the positions buildBoard() gives, so the two can never drift apart.
function fitFeatureLanes(bars, gap) {
  var geo = featureGeometry(gap);
  function laneOf(b) {
    var n = Math.floor(Number(b.lane));
    return n >= 0 ? Math.min(n, bars.length) : 0; // a bad lane number is treated as lane 0, never trusted as a size
  }
  var laneCount = 1;
  bars.forEach(function (b) { laneCount = Math.max(laneCount, laneOf(b) + 1); });

  var tallest = [];
  for (var i = 0; i < laneCount; i++) tallest.push(FEATURE_MIN_HEIGHT);
  bars.forEach(function (b) {
    var h = isFinite(b.height) ? Math.max(FEATURE_MIN_HEIGHT, Math.ceil(b.height)) : FEATURE_MIN_HEIGHT;
    if (h > tallest[laneOf(b)]) tallest[laneOf(b)] = h;
  });

  var lanes = [];
  var top = geo.lift;
  tallest.forEach(function (h) {
    lanes.push({ top: top, height: geo.barTop + h, marker: top + geo.markerTop });
    top += geo.barTop + h;
  });
  return {
    barTops: bars.map(function (b) { return lanes[laneOf(b)].top + geo.barTop; }),
    lanes: lanes,
    rowHeight: top + BOARD_ROWS.featurePad
  };
}

// ---------- the controls above the board ----------

function boardControls(pis, view, range, productCount) {
  var startOptions = [];
  for (var i = 0; i <= pis.length - range.count; i++) {
    startOptions.push({ value: i, label: pis[i].name, selected: i === range.startIndex });
  }
  var maxCount = Math.min(12, pis.length);
  var wanted = Math.min(piCountForView('product', productCount), maxCount);
  var countOptions = [];
  for (var c = 3; c <= maxCount; c++) countOptions.push({ value: c, label: c + ' PIs', selected: c === wanted });
  return {
    view: view,
    startPicker: { visible: range.count < pis.length, options: startOptions },
    countPicker: { visible: view === 'product' && pis.length > 3, options: countOptions }
  };
}

// ---------- the board ----------

// data: a valid roadmap. view: 'single' | '3pi' | 'product'.
// startIndex: index of the first visible PI. productCount: how many PIs the product view shows (3 to 12).
// themeId (optional): the theme the board is drawn on. Funding colours are adapted to it (tintColour in themes.js) and
// the text colour is chosen on the adapted colour, so readability holds in every theme. No theme: colours as stored.
// featureGap (optional): the gap between lanes of features and enablers, from the Settings (see featureGeometry).
function buildBoard(data, view, startIndex, productCount, themeId, featureGap) {
  function tinted(colour) { return tintColour(themeId, colour); }
  var range = viewRange(data.pis, view, startIndex, productCount);
  var lo = dayNumber(range.start);
  var hi = dayNumber(range.end);
  var span = hi - lo + 1;
  var single = view === 'single';
  var detail = single && span <= MAX_DETAIL_DAYS;
  var visiblePis = data.pis.slice(range.startIndex, range.startIndex + range.count);

  function at(n) { return ((n - lo) / span) * 100; }                  // left edge of day n, in percent
  function widthOf(a, b) { return ((b - a + 1) / span) * 100; }       // width of days a..b, in percent
  function box(start, end) {                                          // the visible part of an item
    var s = dayNumber(start);
    var e = dayNumber(end);
    var a = Math.max(s, lo);
    var b = Math.min(e, hi);
    return { left: at(a), width: widthOf(a, b), clipStart: s < lo, clipEnd: e > hi };
  }
  function cells(list) {
    return list.map(function (c) {
      return { label: c.label, title: c.title || '', ip: !!c.ip, left: at(c.start), width: widthOf(c.start, c.end) };
    });
  }
  function colourOf(id) {
    for (var i = 0; i < data.fundingSources.length; i++) {
      if (data.fundingSources[i].id === id) return tinted(safeColour(data.fundingSources[i].colour));
    }
    return tinted(safeColour(null));
  }

  // header
  var sprints = detail ? axisSprints(visiblePis) : [];
  var header = {
    label: view === 'product' ? 'Quarter / Year' : 'Month / Year',
    note: detail ? 'weeks, sprints' : '',
    years: cells(axisYears(lo, hi)),
    periods: cells(axisPeriods(lo, hi, view)),
    weeks: detail ? cells(axisWeeks(lo, hi)) : null,
    sprints: detail ? cells(sprints) : null,
    height: BOARD_ROWS.yearHeight + BOARD_ROWS.periodHeight + (detail ? 2 * BOARD_ROWS.stripHeight : 0)
  };

  // PI row
  var piBlocks = visiblePis.map(function (p) {
    var b = box(p.start, p.end);
    return { name: p.name, dates: formatDay(p.start) + ' - ' + formatDay(p.end), left: b.left, width: b.width };
  });

  // vertical lines: where each PI after the first starts, and (single view) each sprint after the first
  var piLines = visiblePis.slice(1).map(function (p) { return at(dayNumber(p.start)); });
  var sprintLines = [];
  var ipBands = [];
  sprints.forEach(function (sp) {
    if (sp.ip) ipBands.push({ left: at(sp.start), width: widthOf(sp.start, sp.end) });
    else if (sp.number > 1) sprintLines.push(at(sp.start));
  });

  // milestones and deliverables: a single day, drawn at the middle of that day
  var milestones = data.milestones
    .filter(function (m) { var d = dayNumber(m.date); return d >= lo && d <= hi; })
    .map(function (m) {
      var left = at(dayNumber(m.date) + 0.5);
      return {
        id: m.id, name: m.name, kind: m.kind, date: m.date,
        left: left,
        // labels are 110px wide and centred on the diamond; near an edge they are anchored to it instead
        edge: left > 100 - LABEL_EDGE_PERCENT ? 'end' : left < LABEL_EDGE_PERCENT ? 'start' : ''
      };
    });

  // epics: stacked into lines like features, so epics in different PIs share a line. Epics in the same PI keep
  // their list order; otherwise the earlier start goes first. The items stay in list order.
  var epicsShown = data.epics.filter(function (e) { return intersectsRange(range, e.start, e.end); });
  var packedEpics = packEpicLanes(epicsShown);
  var epics = epicsShown.map(function (e) {
    var b = box(e.start, e.end);
    var colour = colourOf(e.fundingSourceId);
    var lane = packedEpics.lanes[e.id];
    return {
      id: e.id, name: e.name, status: e.status, colour: colour, textColour: textColourOn(colour),
      left: b.left, width: b.width, clipStart: b.clipStart, clipEnd: b.clipEnd,
      lane: lane, top: BOARD_ROWS.epicTop + lane * BOARD_ROWS.epicStep
    };
  });

  // features and enablers: stacked into lines so none overlap
  var featuresShown = data.features.filter(function (f) { return intersectsRange(range, f.start, f.end); });
  var packed = packLanes(featuresShown);
  var geo = featureGeometry(featureGap);
  var features = featuresShown.map(function (f) {
    var b = box(f.start, f.end);
    var colour = colourOf(f.fundingSourceId);
    var lane = packed.lanes[f.id];
    return {
      id: f.id, name: f.name, type: f.type, status: f.status, colour: colour, textColour: textColourOn(colour),
      left: b.left, width: b.width, clipStart: b.clipStart, clipEnd: b.clipEnd,
      lane: lane, top: geo.lift + geo.barTop + lane * geo.step,
      late: isLate(f),
      ipWarning: single && overlapsIpSprint(data.pis, f)
    };
  });
  // need-by markers belong to the features that are drawn, and only when their date is in range
  var needBy = [];
  featuresShown.forEach(function (f) {
    if (!f.needBy) return;
    var d = dayNumber(f.needBy);
    if (d < lo || d > hi) return;
    needBy.push({
      id: f.id, late: isLate(f), left: at(d + 0.5), lane: packed.lanes[f.id],
      top: geo.lift + geo.markerTop + packed.lanes[f.id] * geo.step
    });
  });

  return {
    title: data.title,
    view: view,
    showStatus: single,
    range: range,
    header: header,
    // row heights the pinned stack is made of (fitPins): the header and PI rows together, then Milestones, then Epics
    stack: {
      head: header.height + BOARD_ROWS.piHeight,
      milestones: BOARD_ROWS.milestoneHeight,
      epics: packedEpics.count * BOARD_ROWS.epicStep + BOARD_ROWS.epicPad
    },
    piRow: { height: BOARD_ROWS.piHeight, blocks: piBlocks },
    lines: { pi: piLines, sprint: sprintLines, ipBands: ipBands },
    milestones: { height: BOARD_ROWS.milestoneHeight, items: milestones },
    epics: {
      items: epics, empty: epics.length === 0,
      lanes: packedEpics.count,
      height: packedEpics.count * BOARD_ROWS.epicStep + BOARD_ROWS.epicPad
    },
    features: {
      items: features, needBy: needBy, empty: features.length === 0, lanes: packed.count,
      height: geo.lift + packed.count * geo.step + BOARD_ROWS.featurePad
    },
    legend: {
      fundingSources: data.fundingSources.map(function (f) { return { name: f.name, colour: tinted(safeColour(f.colour)) }; }),
      showStatus: single,
      showSprints: detail
    },
    controls: boardControls(data.pis, view, range, productCount)
  };
}
