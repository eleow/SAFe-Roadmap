// What the board says about an item when it is selected or hovered. PURE: no DOM, no browser globals.
// main.js applies the results to the page; everything it needs to decide is here so it can be tested.

var TOOLTIP_DESCRIPTION_MAX = 300;

function hasItemKind(kind) {
  return Object.prototype.hasOwnProperty.call(ITEM_LISTS, kind);
}

// Click-to-highlight: "kind:id" for the selected item and everything linked to it (see linkedItems).
// Returns [] when nothing is selected or the selected item no longer exists.
function selectionKeys(data, selection) {
  if (!selection || !hasItemKind(selection.kind) || !findItem(data, selection.kind, selection.id)) return [];
  var keys = [selection.kind + ':' + selection.id];
  linkedItems(data, selection.kind, selection.id).forEach(function (link) {
    keys.push(link.kind + ':' + link.id);
  });
  return keys;
}

// Need-by connectors shown while hovering: a feature draws its own, a milestone or deliverable draws one for
// every feature linked to it. Epics draw none. Only features with BOTH a need-by date and a linked milestone.
// Returns [{ featureId, milestoneId, late }].
function connectorPairs(data, kind, id) {
  var features = [];
  if (kind === 'feature') {
    var f = findItem(data, 'feature', id);
    if (f) features.push(f);
  } else if (kind === 'milestone') {
    features = data.features.filter(function (x) { return x.milestoneId === id; });
  }
  return features
    .filter(function (x) { return x.needBy && x.milestoneId; })
    .map(function (x) { return { featureId: x.id, milestoneId: x.milestoneId, late: isLate(x) }; });
}

function fundingNameOf(data, id) {
  for (var i = 0; i < data.fundingSources.length; i++) {
    if (data.fundingSources[i].id === id) return data.fundingSources[i].name;
  }
  return '';
}

// The hover tooltip as HTML text. EVERY piece of user text goes through escapeHtml here; the only markup is
// b, br, div and span with fixed classes. Returns '' for an item that does not exist.
function tooltipHtml(data, view, kind, id) {
  if (!hasItemKind(kind)) return '';
  var item = findItem(data, kind, id);
  if (!item) return '';
  var single = view === 'single';
  var lines = [];

  if (kind === 'milestone') {
    lines.push('<b>' + escapeHtml(item.id + ' ' + item.name) + '</b> (' + (item.kind === 'deliverable' ? 'deliverable' : 'milestone') + ')');
    lines.push(escapeHtml(formatDayYear(item.date)));
  } else {
    var label = kind === 'epic' ? 'epic' : item.type === 'T' ? 'technical enabler' : 'feature';
    lines.push('<b>' + escapeHtml(item.id + ' ' + item.name) + '</b> (' + label + ')');
    lines.push(escapeHtml(piLabelForRange(data.pis, item.start, item.end) + ' · ' + formatDayYear(item.start) + ' - ' + formatDayYear(item.end)));
    lines.push('Funding: ' + escapeHtml(fundingNameOf(data, item.fundingSourceId)));
    if (single) lines.push('Status: ' + escapeHtml(STATUS_LABELS[item.status] || ''));
    if (kind === 'feature') {
      if (item.needBy) {
        var linked = item.milestoneId ? findItem(data, 'milestone', item.milestoneId) : null;
        lines.push('Need-by: ' + escapeHtml(formatDayYear(item.needBy)) + (linked ? ' (for ' + escapeHtml(linked.name) + ')' : ''));
      }
      if (single && overlapsIpSprint(data.pis, item)) lines.push('<span class="warn">⚠ Planned in the IP sprint (allowed)</span>');
      if (isLate(item)) {
        var days = lateDays(item);
        lines.push('<span class="warn-late">⚠ Finishes ' + days + (days === 1 ? ' day' : ' days') + ' after need-by</span>');
      }
    }
  }
  if (item.jiraKey) lines.push('Jira: ' + escapeHtml(item.jiraKey));

  var out = lines.join('<br>');
  var text = String(item.description || '').trim();
  if (text) {
    if (text.length > TOOLTIP_DESCRIPTION_MAX) text = text.slice(0, TOOLTIP_DESCRIPTION_MAX) + '…';
    out += '<div class="tdesc">' + escapeHtml(text) + '</div>';
  }
  return out;
}
