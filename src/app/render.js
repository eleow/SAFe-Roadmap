// Turns a board model (layout.js) into HTML text. PURE: it only builds strings; it never touches the page.
//
// SAFETY RULE: every piece of text that came from the user (names, IDs, PI names, funding source names,
// the title) is passed through escapeHtml() here and nowhere else decides otherwise. Colours go through
// safeColour(). Numbers go through cssNumber(). Nothing user-controlled reaches the page unescaped.

var STATUS_ICONS = { ns: '○', ip: '◐', dn: '✔', ar: '!' };

function leftWidthStyle(left, width) {
  return 'left:' + cssNumber(left) + '%;width:' + cssNumber(width) + '%';
}

function statusIconHtml(code) {
  var icon = STATUS_ICONS[code];
  return icon ? '<span class="ic ' + escapeHtml(code) + '" title="' + escapeHtml(STATUS_LABELS[code]) + '">' + icon + '</span>' : '';
}

// Grab areas on a bar's edges for resizing (main.js reads the class). An edge cut off by the visible range has
// none: the real edge is off screen, so there is nothing there to grab.
function resizeHandlesHtml(item) {
  return (item.clipStart ? '' : '<span class="h hs"></span>') + (item.clipEnd ? '' : '<span class="h he"></span>');
}

function stripHtml(cellList, extraClass, height) {
  var inner = cellList.map(function (c) {
    var title = c.title ? ' title="' + escapeHtml(c.title) + '"' : '';
    var cls = 'cell' + (extraClass ? ' ' + extraClass : '') + (c.ip ? ' ip' : '');
    return '<div class="' + cls + '" style="' + leftWidthStyle(c.left, c.width) + '"' + title + '>' + escapeHtml(c.label) + '</div>';
  }).join('');
  return '<div class="strip" style="height:' + height + 'px">' + inner + '</div>';
}

function yearStripHtml(cellList) {
  var inner = cellList.map(function (c) {
    return '<div class="yr" style="' + leftWidthStyle(c.left, c.width) + '">' + escapeHtml(c.label) + '</div>';
  }).join('');
  return '<div class="strip" style="height:' + BOARD_ROWS.yearHeight + 'px">' + inner + '</div>';
}

// The icons of the row-label buttons: small line drawings (the shapes of the Tabler icon set, MIT), coloured by the
// text colour of the button they are in. Static markup only; nothing from the roadmap goes into them.
var ICON_PLUS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
// The gear of the Settings button in the header (main.js puts it in).
var ICON_GEAR = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37c1 .608 2.296.07 2.572-1.065z"/><path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0"/></svg>';
var ICON_PIN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4M9 15l-4.5 4.5M14.5 4l5.5 5.5"/></svg>';

// The add buttons in a row label; main.js opens the item dialog for data-add (epic, F, T or milestone).
// Each entry is [data-add value, what it does (hover text and screen-reader name), what is drawn on the button].
// They are small icon buttons, so the name is never left to the picture alone. extra (optional): more buttons for
// the same line, such as the pin button.
function addButtonsHtml(list, extra) {
  return '<span class="add">' + list.map(function (b) {
    return '<button type="button" data-add="' + b[0] + '" title="' + b[1] + '" aria-label="' + b[1] + '">' + b[2] + '</button>';
  }).join('') + (extra || '') + '</span>';
}

// The pin button of the Milestones and Epics rows. which: 'milestones' or 'epics'. state comes from fitPins():
// 'pinned', 'short' (wanted, but the window is too short to keep it) or 'off'. It is pressed whenever the person
// wants the row pinned, so the choice stays visible even while a short window is letting it go. main.js reads data-pin.
// The accessible name stays the same whatever the state; aria-pressed carries the state.
function pinButtonHtml(which, state) {
  var title = state === 'pinned' ? 'Unpin: let this row scroll away with the board'
    : state === 'short' ? 'Pinned, but the window is too short to keep it in view. Click to unpin.'
    : 'Pin: keep this row in view while the board scrolls';
  return '<button type="button" class="pin' + (state === 'short' ? ' short' : '') + '" data-pin="' + which +
    '" aria-pressed="' + (state === 'off' ? 'false' : 'true') + '" title="' + title + '" aria-label="Pin the ' +
    (which === 'epics' ? 'Epics' : 'Milestones') + ' row">' + ICON_PIN + '</button>';
}

// One row: the label on the left, the track on the right. A label with buttons shows its name and the buttons on one
// line (name left, buttons right) and nothing else, so a short row is never taller than its label; its hint (what
// the row is for) is the hover text of the whole label. A label without buttons shows the name and a small note.
function rowHtml(height, label, small, trackClass, trackInner, buttons, hint) {
  var lab = buttons
    ? '<div class="lab"' + (hint ? ' title="' + hint + '"' : '') + '><div class="top"><span class="nm">' + label + '</span>' + buttons + '</div></div>'
    : '<div class="lab">' + label + (small ? '<small>' + small + '</small>' : '') + '</div>';
  return '<div class="row" style="height:' + height + 'px">' + lab + '<div class="track' + (trackClass ? ' ' + trackClass : '') + '">' +
    trackInner + '</div></div>';
}

// vertical guide lines and the IP band, drawn behind the items of a row
function guidesHtml(lines) {
  var out = '';
  lines.pi.forEach(function (x) { out += '<div class="pt" style="left:' + cssNumber(x) + '%"></div>'; });
  lines.sprint.forEach(function (x) { out += '<div class="pt sp" style="left:' + cssNumber(x) + '%"></div>'; });
  lines.ipBands.forEach(function (b) { out += '<div class="ipband" style="' + leftWidthStyle(b.left, b.width) + '"></div>'; });
  return out;
}

function emptyNoteHtml(text) {
  return '<div class="empty">' + escapeHtml(text) + '</div>';
}

function headerRowHtml(h) {
  var inner = yearStripHtml(h.years) + stripHtml(h.periods, '', BOARD_ROWS.periodHeight);
  if (h.weeks) inner += stripHtml(h.weeks, 'wk', BOARD_ROWS.stripHeight);
  if (h.sprints) inner += stripHtml(h.sprints, 'sp', BOARD_ROWS.stripHeight);
  return rowHtml(h.height, escapeHtml(h.label), escapeHtml(h.note), '', inner);
}

function piRowHtml(row) {
  var inner = row.blocks.map(function (b) {
    return '<div class="pib" style="' + leftWidthStyle(b.left, b.width) + '">' + escapeHtml(b.name) +
      '<small>' + escapeHtml(b.dates) + '</small></div>';
  }).join('');
  return rowHtml(row.height, 'PI', 'custom dates', '', inner);
}

function milestoneRowHtml(row, lines, pinState) {
  var inner = guidesHtml(lines) + row.items.map(function (m) {
    var isDeliverable = m.kind === 'deliverable';
    return '<div class="ms' + (isDeliverable ? ' dl' : '') + (m.edge ? ' edge-' + m.edge : '') + '" data-kind="milestone" data-id="' + escapeHtml(m.id) +
      '" tabindex="0" style="left:' + cssNumber(m.left) + '%"><b class="d"></b><span><b>' + (isDeliverable ? 'Deliverable' : 'Milestone') +
      '</b><br>' + escapeHtml(m.name) + '<br>' + escapeHtml(formatDay(m.date)) + '</span></div>';
  }).join('');
  return rowHtml(row.height, 'Milestones &amp; deliverables', '', 'vis', inner,
    addButtonsHtml([['milestone', 'Add a milestone or deliverable', ICON_PLUS]], pinButtonHtml('milestones', pinState)));
}

function epicRowHtml(row, lines, showStatus, pinState) {
  var inner = guidesHtml(lines) + row.items.map(function (e) {
    return '<div class="bar" data-kind="epic" data-id="' + escapeHtml(e.id) + '" tabindex="0" style="' + leftWidthStyle(e.left, e.width) +
      ';top:' + e.top + 'px;background:' + e.colour + ';color:' + e.textColour + '">' +
      (e.clipStart ? '‹ ' : '') + (showStatus ? statusIconHtml(e.status) : '') +
      '<span class="ty">' + escapeHtml(e.id) + '</span>' + escapeHtml(e.name) + (e.clipEnd ? ' ›' : '') + resizeHandlesHtml(e) + '</div>';
  }).join('') + (row.empty ? emptyNoteHtml('No epics in this range') : '');
  return rowHtml(row.height, 'Epics', '', '', inner,
    addButtonsHtml([['epic', 'Add an epic', ICON_PLUS]], pinButtonHtml('epics', pinState)), 'Epics span whole PIs');
}

function featureRowHtml(row, lines, showStatus) {
  var bars = row.items.map(function (f) {
    // class "feat": the name wraps and the bar grows (main.js then measures it); "data-lane" tells it which lane.
    // Everything except the ID badge sits inside <span class="rest">, which main.js hides when the bar is too
    // narrow for text ("compact"). The hover and focus tooltip (inspect.js) carries the full details, so a compact
    // bar loses nothing.
    return '<div class="bar feat' + (f.type === 'T' ? ' T' : '') + '" data-kind="feature" data-id="' + escapeHtml(f.id) +
      '" data-lane="' + f.lane + '" tabindex="0" style="' + leftWidthStyle(f.left, f.width) +
      ';top:' + f.top + 'px;background-color:' + f.colour + ';color:' + f.textColour + '">' +
      '<span class="ty">' + escapeHtml(f.id) + '</span>' +
      '<span class="rest">' + (f.clipStart ? '‹ ' : '') + (showStatus ? statusIconHtml(f.status) : '') + escapeHtml(f.name) +
      (f.ipWarning ? '<span class="ipw">⚠ IP</span>' : '') +
      (f.late ? '<span class="late">LATE</span>' : '') +
      (f.clipEnd ? ' ›' : '') + '</span>' + resizeHandlesHtml(f) + '</div>';
  }).join('');
  var markers = row.needBy.map(function (n) {
    return '<div class="nb' + (n.late ? ' late' : '') + '" data-nb="' + escapeHtml(n.id) + '" data-lane="' + n.lane + '" style="left:' +
      cssNumber(n.left) + '%;top:' + n.top + 'px"></div>';
  }).join('');
  return rowHtml(row.height, 'Features &amp; Enablers', '', 'feat-track',
    guidesHtml(lines) + bars + markers + (row.empty ? emptyNoteHtml('No features or enablers in this range') : ''),
    addButtonsHtml([['F', 'Add a feature', '+F'], ['T', 'Add a technical enabler', '+T']]), 'Each feature or enabler sits within one PI');
}

// A group of rows that stays in view while the page scrolls ("sticky"), top pixels below the top of the window.
// z must beat the bars and markers in the rows (at most 6) so they scroll under the pinned rows, and stay below the
// need-by connector overlay (25 in styles.css) so a connector is drawn in full over them, as when nothing is pinned.
// The rows higher up get the higher number so the ones below tuck under them. last marks the lowest pinned group, which gets a
// stronger bottom edge once the page has scrolled (styles.css).
function stickyHtml(inner, top, z, last) {
  return '<div class="stick' + (last ? ' last' : '') + '" style="top:' + cssNumber(top) + 'px;z-index:' + z + '">' + inner + '</div>';
}

// The whole board: five rows, top to bottom. pins (optional): the result of fitPins(); without it only the header
// and PI rows are pinned. The header and PI rows are always pinned; Milestones and Epics only when their state is 'pinned'.
function boardHtml(model, pins) {
  var p = pins || { milestones: 'off', epics: 'off', tops: { milestones: 0, epics: 0 } };
  var pinnedM = p.milestones === 'pinned';
  var pinnedE = p.epics === 'pinned';
  var head = stickyHtml(headerRowHtml(model.header) + piRowHtml(model.piRow), 0, 24, !pinnedM && !pinnedE);
  var ms = milestoneRowHtml(model.milestones, model.lines, p.milestones);
  var ep = epicRowHtml(model.epics, model.lines, model.showStatus, p.epics);
  return head +
    (pinnedM ? stickyHtml(ms, p.tops.milestones, 23, !pinnedE) : ms) +
    (pinnedE ? stickyHtml(ep, p.tops.epics, 22, true) : ep) +
    featureRowHtml(model.features, model.lines, model.showStatus);
}

// The key under the header: funding colours, status icons (single view), ID prefixes, shapes.
function legendHtml(model) {
  var l = model.legend;
  var out = '<span><b>Fill = funding source:</b> ' + l.fundingSources.map(function (f) {
    return '<span class="sw" style="background:' + f.colour + '"></span>' + escapeHtml(f.name);
  }).join(' &nbsp; ') + '</span>';
  out += l.showStatus
    ? '<span><b>Status:</b> ' + ['ns', 'ip', 'dn', 'ar'].map(function (c) {
      return statusIconHtml(c) + escapeHtml(STATUS_LABELS[c]);
    }).join(' ') + '</span>'
    : '<span class="muted">Status is shown in the Single PI view only</span>';
  out += '<span><b>ID prefix:</b> <span class="ty">EP</span>Epic <span class="ty">F</span>Feature ' +
    '<span class="ty">T</span>Technical enabler (hatched)</span>';
  out += '<span>◆ Milestone &nbsp; ◇ Deliverable &nbsp; ▼ Need-by (red = finishes late)</span>';
  if (l.showSprints) {
    out += '<span><span class="cell sp ip legend-ip">IP</span> Innovation and Planning sprint (last sprint of each PI) · ' +
      '<span class="ipw">⚠ IP</span> work planned in it (allowed)</span>';
  }
  return out;
}

// <option> lists for the two selects. picker: { options: [{ value, label, selected }] }
function optionsHtml(picker) {
  return picker.options.map(function (o) {
    return '<option value="' + escapeHtml(o.value) + '"' + (o.selected ? ' selected' : '') + '>' + escapeHtml(o.label) + '</option>';
  }).join('');
}
