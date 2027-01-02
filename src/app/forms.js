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

// ---------- PI dates dialog ----------

// The next PI after the last one, with the same length. "PI 12" gives "PI 13" (zero padding kept); a name with
// no number at the end gives an empty name for the user to fill in. If the dates would pass the last allowed
// date they are left empty. rows: [{ name, start, end, sprintWeeks }] with valid dates; may be empty.
function proposeNextPi(rows) {
  var last = null;
  rows.forEach(function (r) { if (isRoadmapDate(r.start) && isRoadmapDate(r.end) && (!last || r.start > last.start)) last = r; });
  if (!last) return { name: '', start: '', end: '', sprintWeeks: DEFAULT_SPRINT_WEEKS };
  var start = addDays(last.end, 1);
  var end = addDays(start, daysBetween(last.start, last.end));
  if (end > MAX_DATE) { start = ''; end = ''; }
  var name = '';
  var m = /^(.*?)(\d+)(\D*)$/.exec(String(last.name).trim());
  if (m) {
    var next = String(parseInt(m[2], 10) + 1);
    while (next.length < m[2].length) next = '0' + next;
    name = m[1] + next + m[3];
  }
  return { name: name, start: start, end: end, sprintWeeks: last.sprintWeeks || DEFAULT_SPRINT_WEEKS };
}

// The PI dates form. rows: the list being edited, [{ name, start, end, sprintWeeks }] as strings or numbers.
// Field ids: pi-name-N, pi-start-N, pi-end-N, pi-sw-N, pi-del-N (N is the row's position), plus pi-add, pi-errs, pi-cancel, pi-save.
function piFormHtml(rows) {
  var h = '<h2 id="pi-title">PI dates</h2>';
  h += '<div class="hint">Epics snap to whole PIs and features are kept inside their PI. If a change would move anything, you will see the list before it is saved.</div>';
  h += '<div class="pirow pihead" aria-hidden="true"><span>Name</span><span>Start</span><span>End</span><span>Sprint weeks</span><span></span></div>';
  h += '<div class="pirows">' + rows.map(function (r, i) {
    var n = ' ' + (i + 1);
    return '<div class="pirow">' +
      inputHtml('pi-name-' + i, r.name, { maxlength: MAX_NAME_LENGTH, autocomplete: 'off', 'aria-label': 'Name of PI' + n }) +
      inputHtml('pi-start-' + i, r.start, { type: 'date', min: MIN_DATE, max: MAX_DATE, 'aria-label': 'Start date of PI' + n }) +
      inputHtml('pi-end-' + i, r.end, { type: 'date', min: MIN_DATE, max: MAX_DATE, 'aria-label': 'End date of PI' + n }) +
      inputHtml('pi-sw-' + i, r.sprintWeeks, { type: 'number', min: MIN_SPRINT_WEEKS, max: MAX_SPRINT_WEEKS, step: '1', 'aria-label': 'Sprint length in weeks, PI' + n }) +
      '<button type="button" id="pi-del-' + i + '"' + (rows.length < 2 ? ' disabled' : '') + '>Remove</button></div>';
  }).join('') + '</div>';
  h += '<ul class="errs" id="pi-errs" role="alert"></ul>';
  h += '<div class="btns"><button type="button" class="gap" id="pi-add">Add PI</button>' +
    '<button type="button" id="pi-cancel">Cancel</button><button type="submit" class="pri" id="pi-save">Save</button></div>';
  return h;
}

// Turns the typed rows into the list for previewPiChange()/setPis(). values: [{ name, start, end, sprintWeeks }] as typed.
// Returns { value, errors }; value is sorted by start. Row problems come first, in plain English; overlaps are checked
// only once every row is individually valid.
function readPiForm(values) {
  var errors = [];
  var list = [];
  if (!values.length) errors.push('At least one PI is required.');
  values.forEach(function (v, i) {
    var n = 'PI ' + (i + 1);
    var name = trimmed(v.name);
    var start = trimmed(v.start);
    var end = trimmed(v.end);
    var weeks = Number(trimmed(String(v.sprintWeeks == null ? '' : v.sprintWeeks)));
    var bad = false;
    if (!name) { errors.push(n + ' needs a name.'); bad = true; }
    else if (name.length > MAX_NAME_LENGTH) { errors.push(n + ': the name is too long (' + MAX_NAME_LENGTH + ' characters at most).'); bad = true; }
    if (!isRoadmapDate(start) || !isRoadmapDate(end)) { errors.push((name || n) + ' needs a start and an end date.'); bad = true; }
    else if (end < start) { errors.push((name || n) + ' ends before it starts.'); bad = true; }
    if (!(Number.isInteger(weeks) && weeks >= MIN_SPRINT_WEEKS && weeks <= MAX_SPRINT_WEEKS)) {
      errors.push((name || n) + ': sprint length must be a whole number of weeks from ' + MIN_SPRINT_WEEKS + ' to ' + MAX_SPRINT_WEEKS + '.'); bad = true;
    }
    if (!bad) list.push({ name: name, start: start, end: end, sprintWeeks: weeks });
  });
  if (errors.length) return { value: null, errors: errors };
  var norm = normalizePis(list);
  if (!norm.ok) return { value: null, errors: norm.errors };
  return { value: norm.pis, errors: [] };
}

function changeLine(data, kind, c) {
  var item = findItem(data, kind, c.id);
  return c.id + (item ? ' ' + item.name : '') + ': ' + formatDayYear(c.from.start) + ' to ' + formatDayYear(c.from.end) +
    ' becomes ' + formatDayYear(c.to.start) + ' to ' + formatDayYear(c.to.end);
}

// What a PI change would move, from previewPiChange(): { count, lines } (plain text; empty when nothing moves).
function piChangeLines(data, preview) {
  var lines = preview.epicsChanged.map(function (c) { return changeLine(data, 'epic', c); })
    .concat(preview.featuresChanged.map(function (c) { return changeLine(data, 'feature', c); }));
  return { count: lines.length, lines: lines };
}

// The second step of the PI dialog: the list of items that would move, with Back and the confirming button.
function piPreviewHtml(change) {
  var n = change.count;
  return '<h2 id="pi-title">This change moves ' + n + (n === 1 ? ' item' : ' items') + '</h2>' +
    '<ul class="moves">' + change.lines.map(function (l) { return '<li>' + escapeHtml(l) + '</li>'; }).join('') + '</ul>' +
    '<div class="hint">You can undo this with Ctrl+Z.</div>' +
    '<ul class="errs" id="pi-errs" role="alert"></ul>' +
    '<div class="btns"><span class="gap"></span><button type="button" id="pi-back">Back</button>' +
    '<button type="submit" class="pri" id="pi-confirm">Save and move ' + n + (n === 1 ? ' item' : ' items') + '</button></div>';
}

// ---------- import ----------

var IMPORT_MAX_ERRORS = 10; // the import dialog lists at most this many problems

function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

// What the import dialog shows. result: { ok:true, data } or { ok:false, errors } from parseRoadmapText();
// fileName is only for display. Every piece of text from the file goes through escapeHtml.
// A failed read has Close only; a good one has Cancel and "Replace roadmap" (id imp-ok).
function importDialogHtml(result, fileName) {
  var h = '<h2 id="imp-title">' + (result.ok ? 'Import this roadmap?' : 'This file cannot be imported') + '</h2>';
  h += '<div class="hd">File: ' + escapeHtml(fileName || 'unnamed') + '</div>';
  if (!result.ok) {
    var errs = result.errors.slice(0, IMPORT_MAX_ERRORS);
    h += '<ul class="errs shown">' + errs.map(function (e) { return '<li>' + escapeHtml(e) + '</li>'; }).join('') + '</ul>';
    if (result.errors.length > errs.length) h += '<div class="hd">and ' + plural(result.errors.length - errs.length, 'more problem', 'more problems') + '.</div>';
    h += '<div class="hint">Nothing has been changed.</div>';
    return h + '<div class="btns"><span class="gap"></span><button type="button" class="pri" id="imp-close">Close</button></div>';
  }
  var s = summarize(result.data);
  h += '<div class="field"><b>' + escapeHtml(s.title) + '</b></div>';
  h += '<ul class="sum"><li>' + plural(s.pis, 'PI', 'PIs') + '</li><li>' + plural(s.fundingSources, 'funding source', 'funding sources') +
    '</li><li>' + plural(s.epics, 'epic', 'epics') + '</li><li>' + plural(s.features, 'feature or enabler', 'features and enablers') +
    '</li><li>' + plural(s.milestones, 'milestone or deliverable', 'milestones and deliverables') + '</li></ul>';
  h += '<div class="hint warn">Importing replaces the roadmap on screen. You can undo it with Ctrl+Z, but export the current roadmap first if you want to keep it.</div>';
  return h + '<div class="btns"><span class="gap"></span><button type="button" id="imp-cancel">Cancel</button>' +
    '<button type="button" class="pri danger" id="imp-ok">Replace roadmap</button></div>';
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

// ---------- the Settings dialog (M9) ----------

// What the length choices are called in the dialog, in NEW_FEATURE_LENGTHS order.
var NEW_FEATURE_LENGTH_LABELS = { '1sprint': '1 sprint', '2sprints': '2 sprints', halfpi: 'Half a PI', '1pi': 'Whole PI (up to the IP sprint)' };

// How a setting's value is shown next to its slider.
function settingValueText(key, value) {
  return key === 'featureGap' ? value + ' px' : value + '%';
}

// The whole Settings form. themes: THEMES. themeId: the theme on screen. settings: as readSettings() returns.
// It is drawn once; dialogs.js then keeps the fields in step with the settings, so a slider is never rebuilt
// under the pointer. Field ids: theme-select, set-gap, set-gap-out, set-pin, set-pin-out, set-len, set-reset, set-close.
function settingsFormHtml(themes, themeId, settings) {
  var s = readSettings(settingsText(settings));
  var gap = SETTING_LIMITS.featureGap;
  var pin = SETTING_LIMITS.pinnedMaxPercent;
  function slider(id, key, limit, label, help) {
    return '<label for="' + id + '">' + escapeHtml(label) +
      '<span class="range">' + inputHtml(id, String(s[key]), { type: 'range', min: limit.min, max: limit.max, step: limit.step, 'aria-describedby': id + '-help' }) +
      '<output id="' + id + '-out" for="' + id + '">' + escapeHtml(settingValueText(key, s[key])) + '</output></span>' +
      '<span class="sub" id="' + id + '-help">' + escapeHtml(help) + '</span></label>';
  }
  var h = '<h2 id="set-title">Settings</h2>';
  h += labelled('Theme', selectHtml('theme-select', themes.map(function (t) {
    return { value: t.id, label: t.label, selected: t.id === themeId };
  })));
  h += slider('set-gap', 'featureGap', gap, 'Gap between features and enablers',
    'Below 10 px the need-by marker overlaps the top edge of its bar.');
  h += slider('set-pin', 'pinnedMaxPercent', pin, 'Pinned rows may use up to',
    'of the window height. Above that, Epics are let go first, then Milestones.');
  h += labelled('Length of a new feature or enabler', selectHtml('set-len', NEW_FEATURE_LENGTHS.map(function (id) {
    return { value: id, label: NEW_FEATURE_LENGTH_LABELS[id], selected: id === s.newFeatureLength };
  })));
  h += '<div class="hint">Kept in this browser only: not part of the roadmap, its export or a Save as HTML copy. Changes apply at once.</div>';
  h += '<div class="btns"><button type="button" class="gap" id="set-reset">Restore defaults</button>' +
    '<button type="submit" class="pri" id="set-close">Close</button></div>';
  return h;
}
