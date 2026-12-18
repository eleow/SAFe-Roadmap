// The item details dialog: its HTML text, and reading the user's values back into an edit. PURE: no DOM.
//
// SAFETY RULE (as render.js): every piece of user text is passed through escapeHtml(); the page code only
// writes the result of itemFormHtml() and never builds markup from user text itself.
// Field ids start with "f-"; dialogs.js reads them back into a plain object of strings for readItemForm().

var DIALOG_MAX_ERRORS = 5; // the dialog lists at most this many problems at once

function itemNoun(kind, item) {
  if (kind === 'epic') return 'epic';
  if (kind === 'milestone') return item.kind === 'deliverable' ? 'deliverable' : 'milestone';
  return item.type === 'T' ? 'technical enabler' : 'feature';
}

function itemDialogTitle(kind, item, isNew) {
  return (isNew ? 'New ' : 'Edit ') + itemNoun(kind, item);
}

// ---------- small HTML builders (all text escaped here) ----------

function attrsHtml(attrs) {
  return Object.keys(attrs || {}).map(function (k) {
    var v = attrs[k];
    if (v === false || v == null) return '';
    return v === true ? ' ' + k : ' ' + k + '="' + escapeHtml(v) + '"';
  }).join('');
}

function inputHtml(id, value, attrs) {
  return '<input id="' + id + '" value="' + escapeHtml(value) + '"' + attrsHtml(attrs) + '>';
}

function selectHtml(id, options) {
  return '<select id="' + id + '">' + optionsHtml({ options: options }) + '</select>';
}

function labelled(text, control) {
  return '<label>' + escapeHtml(text) + control + '</label>';
}

function pair(a, b) {
  return '<div class="two">' + a + (b || '<span></span>') + '</div>';
}

function piOptionLabel(pi) {
  return pi.name + ' (' + formatDay(pi.start) + ' to ' + formatDayYear(pi.end) + ')';
}

// Index of the PI the epic starts (or ends) in. Valid data always matches exactly; nearest is a fallback.
function epicPiIndex(pis, iso, edge) {
  for (var i = 0; i < pis.length; i++) if (pis[i][edge] === iso) return i;
  return nearestPiIndex(pis, iso);
}

function fundingSelectHtml(data, selectedId) {
  return labelled('Funding source', selectHtml('f-fs', data.fundingSources.map(function (s) {
    return { value: s.id, label: s.name, selected: s.id === selectedId };
  })));
}

function statusSelectHtml(code) {
  return labelled('Status', selectHtml('f-status', STATUS_CODES.map(function (c) {
    return { value: c, label: STATUS_ICONS[c] + ' ' + STATUS_LABELS[c], selected: c === code };
  })));
}

// The message shown in the dialog when a feature overlaps the IP sprint (advisory, never blocks saving).
var IP_DIALOG_WARNING = '⚠ This overlaps the IP (Innovation and Planning) sprint. That is allowed, but check it is intended.';

// The whole form for one item.
//   kind: 'epic' | 'feature' | 'milestone'   item: the item (a draft from newItem() when adding)
//   options: { isNew, view }  (status and the IP warning are shown in the Single PI view only)
function itemFormHtml(data, kind, item, options) {
  options = options || {};
  var single = options.view === 'single';
  var h = '<h2 id="f-title">' + escapeHtml(itemDialogTitle(kind, item, options.isNew)) + '</h2>';

  h += pair(
    labelled('ID (unique)', inputHtml('f-id', item.id, { maxlength: 30, spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'f-id-msg' })),
    labelled('Jira key (optional)', inputHtml('f-jira', item.jiraKey || '', { maxlength: MAX_JIRA_KEY_LENGTH, placeholder: 'e.g. PROJ-123', spellcheck: 'false', autocomplete: 'off' }))
  );
  h += '<div class="err" id="f-id-msg" aria-live="polite"></div>';
  h += labelled('Name', inputHtml('f-name', item.name, { maxlength: MAX_NAME_LENGTH, autocomplete: 'off' }));
  h += labelled('Description', '<textarea id="f-desc" maxlength="' + MAX_DESCRIPTION_LENGTH +
    '" placeholder="Optional. Shown when you hover over the item.">' + escapeHtml(item.description || '') + '</textarea>');

  if (kind === 'milestone') {
    h += pair(
      labelled('Type', selectHtml('f-mkind', [
        { value: 'milestone', label: 'Milestone', selected: item.kind !== 'deliverable' },
        { value: 'deliverable', label: 'Deliverable', selected: item.kind === 'deliverable' }
      ])),
      labelled('Date', inputHtml('f-date', item.date, { type: 'date', min: MIN_DATE, max: MAX_DATE }))
    );
  } else if (kind === 'epic') {
    var si = epicPiIndex(data.pis, item.start, 'start');
    var ei = epicPiIndex(data.pis, item.end, 'end');
    var piOptions = function (selected) {
      return data.pis.map(function (p, i) { return { value: String(i), label: piOptionLabel(p), selected: i === selected }; });
    };
    h += pair(labelled('Starts at the beginning of', selectHtml('f-start-pi', piOptions(si))),
      labelled('Ends at the end of', selectHtml('f-end-pi', piOptions(ei))));
    h += pair(fundingSelectHtml(data, item.fundingSourceId), single ? statusSelectHtml(item.status) : '');
    if (!options.isNew) {
      var linked = data.features.filter(function (f) { return f.epicIds.indexOf(item.id) !== -1; });
      h += '<div class="field"><span class="hd">Linked features and enablers</span><div class="linked">' +
        (linked.length ? linked.map(function (f) { return escapeHtml(f.id + ' ' + f.name); }).join(' · ') : 'None') + '</div></div>';
    }
  } else {
    h += pair(labelled('Start date', inputHtml('f-start', item.start, { type: 'date', min: MIN_DATE, max: MAX_DATE })),
      labelled('End date', inputHtml('f-end', item.end, { type: 'date', min: MIN_DATE, max: MAX_DATE })));
    h += '<div class="hint">A feature or enabler must start and end within one PI.</div>';
    if (single) {
      h += '<div class="hint warn" id="f-ipw"' + (overlapsIpSprint(data.pis, item) ? '' : ' hidden') + '>' + escapeHtml(IP_DIALOG_WARNING) + '</div>';
    }
    h += pair(fundingSelectHtml(data, item.fundingSourceId), labelled('Type', selectHtml('f-type', [
      { value: 'F', label: 'Feature', selected: item.type !== 'T' },
      { value: 'T', label: 'Technical enabler', selected: item.type === 'T' }
    ])));
    if (single) h += statusSelectHtml(item.status);
    h += pair(
      labelled('Need-by date (optional)', inputHtml('f-needby', item.needBy || '', { type: 'date', min: MIN_DATE, max: MAX_DATE })),
      labelled('Linked milestone or deliverable', selectHtml('f-ms', [{ value: '', label: '- none -', selected: !item.milestoneId }].concat(
        data.milestones.map(function (m) {
          return { value: m.id, label: (m.kind === 'deliverable' ? '◇ ' : '◆ ') + m.id + ' ' + m.name, selected: m.id === item.milestoneId };
        }))))
    );
    h += '<fieldset class="chk"><legend>Supports epics</legend>' + (data.epics.length ? data.epics.map(function (e) {
      return '<label><input type="checkbox" class="f-ep" value="' + escapeHtml(e.id) + '"' +
        (item.epicIds.indexOf(e.id) !== -1 ? ' checked' : '') + '>' + escapeHtml(e.id + ' ' + e.name) + '</label>';
    }).join('') : '<span class="hd">No epics yet</span>') + '</fieldset>';
  }

  h += '<ul class="errs" id="f-errs" role="alert"></ul>';
  h += '<div class="btns">' + (options.isNew ? '<span class="gap"></span>' : '<button type="button" class="del" id="f-delete">Delete</button>') +
    '<button type="button" id="f-cancel">Cancel</button><button type="submit" class="pri" id="f-save">' + (options.isNew ? 'Add' : 'Save') + '</button></div>';
  return h;
}

// ---------- reading the form back ----------

function trimmed(s) { return typeof s === 'string' ? s.trim() : ''; }

// Turns the form's raw values into the changes for updateItem() (or the fields of a new item).
//   values: { id, jiraKey, name, description, status?, ...kind fields } as strings, epicIds as a list of strings
//   original: the item as it was (the draft when adding); isNew: true when adding
// Returns { changes, errors }. These checks give friendlier messages first; ops.js still validates everything.
function readItemForm(data, kind, original, values, isNew) {
  var errors = [];
  var changes = {};
  var id = trimmed(values.id);
  var problem = idProblem(data, id, isNew ? null : { kind: kind, id: original.id });
  if (problem) errors.push(problem);
  changes.id = id;

  changes.jiraKey = trimmed(values.jiraKey);
  if (changes.jiraKey.length > MAX_JIRA_KEY_LENGTH) errors.push('Jira key is too long (' + MAX_JIRA_KEY_LENGTH + ' characters at most).');
  changes.name = trimmed(values.name);
  if (!changes.name) errors.push('Name is required.');
  changes.description = trimmed(values.description);

  if (kind === 'milestone') {
    changes.kind = values.kind === 'deliverable' ? 'deliverable' : 'milestone';
    changes.date = trimmed(values.date);
    if (!isRoadmapDate(changes.date)) errors.push('Choose a date between ' + formatDayYear(MIN_DATE) + ' and ' + formatDayYear(MAX_DATE) + '.');
    return { changes: changes, errors: errors };
  }

  changes.fundingSourceId = values.fundingSourceId;
  if (values.status !== undefined) changes.status = values.status;

  if (kind === 'epic') {
    var si = parseInt(values.startPi, 10);
    var ei = parseInt(values.endPi, 10);
    if (!data.pis[si] || !data.pis[ei]) errors.push('Choose a start PI and an end PI.');
    else if (ei < si) errors.push('The end PI cannot be before the start PI.');
    else { changes.start = data.pis[si].start; changes.end = data.pis[ei].end; }
    return { changes: changes, errors: errors };
  }

  // feature or enabler
  changes.type = values.type === 'T' ? 'T' : 'F';
  changes.start = trimmed(values.start);
  changes.end = trimmed(values.end);
  if (!isRoadmapDate(changes.start) || !isRoadmapDate(changes.end)) {
    errors.push('Start and end dates are required.');
  } else if (changes.end < changes.start) {
    errors.push('The end date must be on or after the start date.');
  } else {
    var pi = data.pis[piIndexContaining(data.pis, changes.start)];
    if (!pi) errors.push('The start date is not inside any PI.');
    else if (changes.end > pi.end) errors.push('It must finish within ' + pi.name + ' (which ends ' + formatDayYear(pi.end) + ').');
  }
  var needBy = trimmed(values.needBy);
  changes.needBy = needBy || null;
  if (needBy && !isRoadmapDate(needBy)) errors.push('The need-by date is not a valid date.');
  changes.milestoneId = values.milestoneId || null;
  changes.epicIds = Array.isArray(values.epicIds) ? values.epicIds.slice() : [];
  return { changes: changes, errors: errors };
}

// The ID to show after the user changes a feature's type. An ID that still looks generated (F12, T3) follows
// the type; one the user typed (touched) or chose themselves is never changed.
//   except: { kind, id } of the item being edited, or null when adding
function idAfterTypeChange(data, currentId, original, newType, touched, except) {
  var id = trimmed(currentId);
  if (touched || !/^[FT]\d+$/i.test(id)) return currentId;
  if (newType === original.type) return original.id;
  return suggestId(data, ID_PREFIX[newType === 'T' ? 'T' : 'F'], except);
}

// ---------- funding sources dialog ----------

// "Used by EP1, F2" for a source that epics or features still use; '' when nothing uses it.
function fundingUsageText(data, id) {
  var use = fundingSourceUsage(data, id);
  var ids = use.epics.concat(use.features);
  return ids.length ? 'Used by ' + ids.join(', ') : '';
}

// The whole funding sources form. rows: the list being edited, [{ id, name, colour }] (starts as data.fundingSources).
// A source that epics or features use cannot be removed, and the reason is shown next to it.
// Field ids: fs-name-N, fs-col-N, fs-del-N, fs-use-N (N is the row's position), plus fs-add, fs-errs, fs-cancel, fs-save.
function fundingFormHtml(data, rows) {
  var h = '<h2 id="fs-title">Funding sources</h2>';
  h += '<div class="hint">The funding source sets the colour of an epic, feature or enabler. Nothing changes until you press Save.</div>';
  h += '<div class="fsrows">' + rows.map(function (r, i) {
    var reason = fundingUsageText(data, r.id);
    return '<div class="fsrow">' +
      inputHtml('fs-name-' + i, r.name, { maxlength: MAX_NAME_LENGTH, autocomplete: 'off', 'aria-label': 'Name of funding source ' + (i + 1) }) +
      inputHtml('fs-col-' + i, safeColour(r.colour), { type: 'color', 'aria-label': 'Colour of funding source ' + (i + 1) }) +
      '<button type="button" id="fs-del-' + i + '"' + (reason ? ' disabled aria-describedby="fs-use-' + i + '"' : '') + '>Remove</button>' +
      (reason ? '<span class="hd" id="fs-use-' + i + '">' + escapeHtml(reason) + '</span>' : '') +
      '</div>';
  }).join('') + '</div>';
  h += '<ul class="errs" id="fs-errs" role="alert"></ul>';
  h += '<div class="btns"><button type="button" class="gap" id="fs-add">Add funding source</button>' +
    '<button type="button" id="fs-cancel">Cancel</button><button type="submit" class="pri" id="fs-save">Save</button></div>';
  return h;
}

// Turns the typed names and colours back into the list for setFundingSources().
//   rows: [{ id }] as shown;  values: [{ name, colour }] as typed, in the same order
// Returns { value, errors }; value is [{ id, name, colour }]. Names must be different ignoring capitals (rule 4).
function readFundingForm(rows, values) {
  var errors = [];
  var value = [];
  var seen = Object.create(null);
  var reported = Object.create(null);
  if (!rows.length) errors.push('At least one funding source is required.');
  rows.forEach(function (r, i) {
    var v = values[i] || {};
    var name = trimmed(v.name);
    var colour = typeof v.colour === 'string' ? v.colour.toLowerCase() : '';
    var n = i + 1;
    if (!name) errors.push('Funding source ' + n + ' needs a name.');
    else if (name.length > MAX_NAME_LENGTH) errors.push('Funding source ' + n + ' has a name that is too long (' + MAX_NAME_LENGTH + ' characters at most).');
    else {
      var key = name.toLowerCase();
      if (seen[key] && !reported[key]) { errors.push('Two funding sources are called "' + name + '". Names must be different (capital letters do not count).'); reported[key] = true; }
      seen[key] = true;
    }
    if (!/^#[0-9a-f]{6}$/.test(colour)) errors.push('Funding source ' + n + ' needs a colour.');
    value.push({ id: r.id, name: name, colour: colour });
  });
  return { value: value, errors: errors };
}

// ---------- deleting ----------

function idList(ids) {
  if (ids.length <= 1) return ids.join('');
  return ids.slice(0, -1).join(', ') + ' and ' + ids[ids.length - 1];
}

// The question and warnings shown before deleting an item (plain text; the page writes it with textContent).
function deleteConfirmText(data, kind, id) {
  var item = findItem(data, kind, id);
  if (!item) return null;
  var impact = deleteImpact(data, kind, id);
  var lines = [];
  var n = impact.featuresLeftWithoutEpic.length;
  if (n) lines.push(idList(impact.featuresLeftWithoutEpic) + (n === 1 ? ' supports' : ' support') + ' only this epic and will be left with no epic.');
  var m = impact.featuresLosingMilestone.length;
  if (m) lines.push(idList(impact.featuresLosingMilestone) + (m === 1 ? ' is' : ' are') + ' linked to this ' + itemNoun(kind, item) + ' and will lose the link (need-by dates are kept).');
  lines.push('You can undo this with Ctrl+Z.');
  return { question: 'Delete ' + itemNoun(kind, item) + ' ' + item.id + ' "' + item.name + '"?', lines: lines };
}
