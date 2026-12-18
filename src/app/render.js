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

// "+ Epic" style buttons in a row label; main.js opens the item dialog for data-add (epic, F, T or milestone).
function addButtonsHtml(list) {
  return '<span class="add">' + list.map(function (b) {
    return '<button type="button" data-add="' + b[0] + '" title="' + b[2] + '">+ ' + b[1] + '</button>';
  }).join('') + '</span>';
}

function rowHtml(height, label, small, trackClass, trackInner, buttons) {
  return '<div class="row" style="height:' + height + 'px"><div class="lab">' + label +
    (small ? '<small>' + small + '</small>' : '') + (buttons || '') + '</div><div class="track' + (trackClass ? ' ' + trackClass : '') + '">' +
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

function milestoneRowHtml(row, lines) {
  var inner = guidesHtml(lines) + row.items.map(function (m) {
    var isDeliverable = m.kind === 'deliverable';
    return '<div class="ms' + (isDeliverable ? ' dl' : '') + (m.edge ? ' edge-' + m.edge : '') + '" data-kind="milestone" data-id="' + escapeHtml(m.id) +
      '" tabindex="0" style="left:' + cssNumber(m.left) + '%"><b class="d"></b><span><b>' + (isDeliverable ? 'Deliverable' : 'Milestone') +
      '</b><br>' + escapeHtml(m.name) + '<br>' + escapeHtml(formatDay(m.date)) + '</span></div>';
  }).join('');
  return rowHtml(row.height, 'Milestones &amp; deliverables', '', 'vis', inner,
    addButtonsHtml([['milestone', 'Milestone', 'Add a milestone or deliverable']]));
}

function epicRowHtml(row, lines, showStatus) {
  var inner = guidesHtml(lines) + row.items.map(function (e) {
    return '<div class="bar" data-kind="epic" data-id="' + escapeHtml(e.id) + '" tabindex="0" style="' + leftWidthStyle(e.left, e.width) +
      ';top:' + e.top + 'px;background:' + e.colour + ';color:' + e.textColour + '">' +
      (e.clipStart ? '‹ ' : '') + (showStatus ? statusIconHtml(e.status) : '') +
      '<span class="ty">' + escapeHtml(e.id) + '</span>' + escapeHtml(e.name) + (e.clipEnd ? ' ›' : '') + resizeHandlesHtml(e) + '</div>';
  }).join('') + (row.empty ? emptyNoteHtml('No epics in this range') : '');
  return rowHtml(row.height, 'Epics', 'whole PIs', '', inner, addButtonsHtml([['epic', 'Epic', 'Add an epic']]));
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
  return rowHtml(row.height, 'Features &amp; Enablers', 'one PI each', 'feat-track',
    guidesHtml(lines) + bars + markers + (row.empty ? emptyNoteHtml('No features or enablers in this range') : ''),
    addButtonsHtml([['F', 'Feature', 'Add a feature'], ['T', 'Enabler', 'Add a technical enabler']]));
}

// The whole board: five rows, top to bottom.
function boardHtml(model) {
  return headerRowHtml(model.header) +
    piRowHtml(model.piRow) +
    milestoneRowHtml(model.milestones, model.lines) +
    epicRowHtml(model.epics, model.lines, model.showStatus) +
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
