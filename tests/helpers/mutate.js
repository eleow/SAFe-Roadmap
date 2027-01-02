'use strict';
// Developer tool: checks that the tests actually protect the code. For each listed "bug", it edits one source
// file, runs the unit tests, and restores the file. A bug that makes NO test fail means a gap in the tests.
//
//   node tests/helpers/mutate.js
//
// Each entry names the file, the exact text to replace (copied from the real source, so quoting and
// backslashes are never retyped) and what it is replaced with. If the text cannot be found the run FAILS,
// so a stale entry cannot quietly pass.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'src', 'app');

const MUTATIONS = [
  ['layout.js', 'return ((n - lo) / span) * 100;', 'return ((n - lo) / (span + 1)) * 100;', 'percent positions off by one day'],
  ['layout.js', 'var left = at(dayNumber(m.date) + 0.5);', 'var left = at(dayNumber(m.date));', 'milestone not centred on its day'],
  ['layout.js', 'if (d < lo || d > hi) return;', 'if (false) return;', 'need-by marker drawn outside the range'],
  ['layout.js', 'var single = view === \'single\';', 'var single = true;', 'status/sprints shown in every view'],
  ['layout.js', 'ipWarning: single && overlapsIpSprint(data.pis, f)', 'ipWarning: false', 'IP warning never shown'],
  ['layout.js', 'late: isLate(f),', 'late: false,', 'LATE never shown'],
  ['layout.js', 'return intersectsRange', 'return true || intersectsRange', 'filter by range removed'],
  ['layout.js', "if (sp.number > 1) sprintLines", "if (sp.number > 0) sprintLines", 'sprint line drawn at the very left edge'],
  ['render.js', "escapeHtml(e.name)", "(e.name)", 'epic name not escaped'],
  ['render.js', "escapeHtml(f.name)", "(f.name)", 'feature name not escaped'],
  ['render.js', "escapeHtml(b.name)", "(b.name)", 'PI name not escaped'],
  ['render.js', "'\"></span>' + escapeHtml(f.name);", "'\"></span>' + (f.name);", 'funding source name not escaped (legend)'],
  ['render.js', "escapeHtml(m.name)", "(m.name)", 'milestone name not escaped'],
  ['render.js', "data-kind=\"feature\" data-id=\"' + escapeHtml(f.id)", "data-kind=\"feature\" data-id=\"' + (f.id)", 'feature id not escaped (attribute)'],
  ['render.js', "'<span class=\"ty\">' + escapeHtml(f.id)", "'<span class=\"ty\">' + (f.id)", 'feature id not escaped (badge)'],
  ['render.js', "data-kind=\"epic\" data-id=\"' + escapeHtml(e.id)", "data-kind=\"epic\" data-id=\"' + (e.id)", 'epic id not escaped (attribute)'],
  ['render.js', "data-kind=\"milestone\" data-id=\"' + escapeHtml(m.id)", "data-kind=\"milestone\" data-id=\"' + (m.id)", 'milestone id not escaped (attribute)'],
  ['layout.js', 'return isFinite(widthPx) && widthPx >= FEATURE_TEXT_MIN_WIDTH;', 'return true;', 'narrow bars never drop to the badge'],
  ['layout.js', 'return isFinite(widthPx) && widthPx >= FEATURE_TEXT_MIN_WIDTH;', 'return false;', 'bars never show their name'],
  ['layout.js', 'top += geo.barTop + h;', 'top += geo.barTop + FEATURE_MIN_HEIGHT;', 'tall bars do not push lanes down'],
  ['layout.js', 'Math.ceil(b.height)) : FEATURE_MIN_HEIGHT', 'Math.floor(b.height)) : FEATURE_MIN_HEIGHT', 'bar height rounded down (text clipped)'],
  ['layout.js', 'if (h > tallest[laneOf(b)]) tallest[laneOf(b)] = h;', 'tallest[laneOf(b)] = h;', 'lane takes the LAST bar, not the tallest'],
  ['render.js', "'<span class=\"rest\">' + (f.clipStart", "'<span>' + (f.clipStart", 'hideable part not marked'],
  ['inspect.js', "lines.push('<b>' + escapeHtml(item.id + ' ' + item.name) + '</b> (' + label + ')');", "lines.push('<b>' + (item.id + ' ' + item.name) + '</b> (' + label + ')');", 'tooltip name not escaped'],
  ['inspect.js', "out += '<div class=\"tdesc\">' + escapeHtml(text) + '</div>';", "out += '<div class=\"tdesc\">' + (text) + '</div>';", 'tooltip description not escaped'],
  ['inspect.js', "lines.push('Jira: ' + escapeHtml(item.jiraKey));", "lines.push('Jira: ' + (item.jiraKey));", 'tooltip Jira key not escaped'],
  ['inspect.js', 'return features\n    .filter(function (x) { return x.needBy && x.milestoneId; })', 'return features\n    .filter(function (x) { return x.needBy || x.milestoneId; })', 'connector drawn for a feature missing its need-by or milestone'],
  ['inspect.js', "if (single && overlapsIpSprint(data.pis, item))", "if (overlapsIpSprint(data.pis, item))", 'IP warning shown outside the Single PI view'],
  ['inspect.js', "if (single) lines.push('Status: '", "if (true) lines.push('Status: '", 'status shown outside the Single PI view'],
  ['drag.js', 'var grid = single ? sprintGrid(data.pis) : weekGrid(data.pis);', 'var grid = weekGrid(data.pis);', 'arrow keys nudge by week in the single view instead of by sprint'],
  ['drag.js', 'var grid = single ? sprintGrid(data.pis) : weekGrid(data.pis);', 'var grid = sprintGrid(data.pis);', 'arrow keys nudge by sprint outside the single view instead of by week'],
  ['drag.js', '      t = ke + 1;', '', 'a feature at the end of its PI cannot be nudged into the next PI'],
  ['drag.js', 'var cells = single || !big ? 1 : 2;', 'var cells = 1;', 'Shift ignored when nudging a feature by weeks'],
  ['drag.js', 'return step * (big ? 7 : 1);\n  if (kind === \'epic\')', 'return step * (big ? 14 : 7);\n  if (kind === \'epic\')', 'milestones nudged by a week instead of a day'],
  ['drag.js', "if (i >= 0 && (after.start !== pis[i].start || after.end !== pis[i].end)) return '';", '', 'losing leftover days reported as shortened to fit the PI'],
  ['pis.js', 'var n = Math.max(1, Math.floor((sp.e - sp.s + 1) / 7));', 'var n = Math.max(1, Math.floor((sp.e - sp.s + 1) / 1));', 'week grid is single days, not weeks'],
  ['pis.js', 'e: i === n - 1 ? sp.e : sp.s + i * 7 + 6', 'e: sp.s + i * 7 + 6', 'leftover days of a sprint fall outside every week'],
  ['pis.js', 'sprintGrid(pis).forEach(function (sp) {', 'pis.map(function (pi, piIndex) { return { piIndex: piIndex, s: dayNumber(pi.start), e: dayNumber(pi.end) }; }).forEach(function (sp) {', 'weeks counted from the PI start, not from each sprint'],
  ['pis.js', '    s = gs;\n    e = Math.max(', '    s = grid[si].s;\n    e = Math.max(', 'resizing the end edge also snaps the start'],
  ['pis.js', '    e = ge;\n  } else {', '    e = grid[ei].e;\n  } else {', 'resizing the start edge also snaps the end'],
  ['render.js', "(item.clipStart ? '' : '<span class=\"h hs\"></span>')", "'<span class=\"h hs\"></span>'", 'resize handle drawn on an edge that is off screen'],
  ['drag.js', 'return Math.abs(dxPx) > DRAG_THRESHOLD_PX;', 'return true;', 'every click becomes a drag'],
  ['drag.js', 'var days = Math.round((dxPx * spanDays) / trackWidthPx);', 'var days = Math.floor((dxPx * spanDays) / trackWidthPx);', 'pointer distance rounded down, not to the nearest day'],
  ['drag.js', 'now.start !== start.start || now.end !== start.end', 'true', 'a drop back where it began adds an undo step'],
  ['drag.js', "if (kind !== 'feature' || mode !== 'move') return '';", "if (kind !== 'feature') return '';", 'resize reported as shortened to fit'],
  ['history.js', 'if (past.length > HISTORY_LIMIT)', 'if (false)', 'undo history grows without limit'],
  ['history.js', 'return { past: past, future: [] };', 'return { past: past, future: history.future };', 'a new edit does not clear redo'],
  ['history.js', 'future: [current].concat(history.future)', 'future: history.future.concat([current])', 'redo goes in the wrong order'],
  ['format.js', "return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)", "return typeof colour === 'string'", 'colour not validated'],
  ['format.js', 'return Math.abs(apcaContrast(TEXT_DARK, colour)) > Math.abs(apcaContrast(TEXT_LIGHT, colour)) ? TEXT_DARK : TEXT_LIGHT;', 'return apcaLuminance(colour) > 0.18 ? TEXT_DARK : TEXT_LIGHT;', 'text colour chosen by a rough brightness cut-off, not APCA'],
  ['format.js', 'return Math.abs(apcaContrast(TEXT_DARK, colour)) > Math.abs(apcaContrast(TEXT_LIGHT, colour)) ? TEXT_DARK : TEXT_LIGHT;', 'return TEXT_LIGHT;', 'white text on every colour'],
  ['format.js', 'return Math.abs(apcaContrast(TEXT_DARK, colour)) > Math.abs(apcaContrast(TEXT_LIGHT, colour)) ? TEXT_DARK : TEXT_LIGHT;', 'return Math.abs(apcaContrast(TEXT_DARK, colour)) < Math.abs(apcaContrast(TEXT_LIGHT, colour)) ? TEXT_DARK : TEXT_LIGHT;', 'the LESS readable text colour chosen'],
  ['format.js', 'if (yText < blackThreshold) yText += Math.pow(blackThreshold - yText, blackClamp);', '', 'APCA soft clamp near black removed'],
  ['format.js', "'&': '&amp;', ", "", 'ampersand not escaped'],
  ['format.js', "'\"': '&quot;', ", "", 'double quote not escaped'],
  ['format.js', '/[&<>"\']/g', '/[<>]/g', 'quotes not escaped (attribute break-out)'],
  ['forms.js', "escapeHtml(item.description || '')", "(item.description || '')", 'dialog: description not escaped'],
  ['forms.js', "return '<input id=\"' + id + '\" value=\"' + escapeHtml(value)", "return '<input id=\"' + id + '\" value=\"' + (value)", 'dialog: input values not escaped'],
  ['forms.js', "escapeHtml(e.id + ' ' + e.name)", "(e.id + ' ' + e.name)", 'dialog: epic checkbox label not escaped'],
  ['forms.js', "var problem = idProblem(data, id, isNew ? null : { kind: kind, id: original.id });", "var problem = idProblem(data, id, { kind: kind, id: original.id });", 'dialog: new item may reuse an existing ID'],
  ['forms.js', "else if (changes.end > pi.end)", "else if (false)", 'dialog: feature may leave its PI'],
  ['forms.js', "if (touched || !/^[FT]\\d+$/i.test(id)) return currentId;", "if (!/^[FT]\\d+$/i.test(id)) return currentId;", 'dialog: typed ID replaced on type change'],
  ['forms.js', "(overlapsIpSprint(data.pis, item) ? '' : ' hidden')", "' hidden'", 'dialog: IP warning never shown'],
  ['forms.js', "escapeHtml(reason) + '</span>'", "reason + '</span>'", 'funding dialog: usage reason not escaped'],
  ['forms.js', "(reason ? ' disabled aria-describedby=", "(false ? ' disabled aria-describedby=", 'funding dialog: used source can be removed'],
  ['forms.js', "var key = name.toLowerCase();", "var key = name;", 'funding dialog: duplicate names differing by case allowed'],
  ['forms.js', "if (!/^#[0-9a-f]{6}$/.test(colour)) errors.push(", "if (false) errors.push(", 'funding dialog: bad colour accepted'],
  ['forms.js', "inputHtml('fs-col-' + i, safeColour(r.colour),", "inputHtml('fs-col-' + i, r.colour,", 'funding dialog: colour not validated'],
  ['forms.js', "'<li>' + escapeHtml(l) + '</li>'", "'<li>' + l + '</li>'", 'PI dialog: moved-item list not escaped'],
  ['forms.js', "var end = addDays(start, daysBetween(last.start, last.end));", "var end = addDays(start, daysBetween(last.start, last.end) + 1);", 'PI dialog: proposed PI has the wrong length'],
  ['forms.js', "&& (!last || r.start > last.start)) last = r;", "&& true) last = r;", 'PI dialog: next PI follows the last row, not the latest date'],
  ['forms.js', "Number.isInteger(weeks) && weeks >= MIN_SPRINT_WEEKS", "weeks >= MIN_SPRINT_WEEKS", 'PI dialog: fractional sprint weeks accepted'],
  ['forms.js', "(rows.length < 2 ? ' disabled' : '')", "''", 'PI dialog: last PI can be removed'],
  ['forms.js', "'<li>' + escapeHtml(e) + '</li>'", "'<li>' + e + '</li>'", 'import dialog: error text from the file not escaped'],
  ['forms.js', "h += '<div class=\"field\"><b>' + escapeHtml(s.title) + '</b></div>';", "h += '<div class=\"field\"><b>' + s.title + '</b></div>';", 'import dialog: title from the file not escaped'],
  ['forms.js', "result.errors.slice(0, IMPORT_MAX_ERRORS)", "result.errors", 'import dialog: error list not limited to 10'],
  ['forms.js', "Importing replaces the roadmap on screen.", "Importing adds to the roadmap.", 'import dialog: replace warning missing'],
  ['forms.js', "(result.ok ? 'Import this roadmap?'", "(false ? 'Import this roadmap?'", 'import dialog: a bad file looks importable'],
  ['forms.js', "preview.featuresChanged.map(function (c) { return changeLine(data, 'feature', c); })", "[]", 'PI dialog: moved features not listed'],
  ['persist.js', "var base = isFileId(fileId) ? STORAGE_PREFIX + ':' + fileId : STORAGE_PREFIX;", "var base = STORAGE_PREFIX;", 'every copy shares one storage key'],
  ['persist.js', "var FILE_ID_PATTERN = /^[a-z0-9]{8,32}$/;", "var FILE_ID_PATTERN = /^.{1,}$/;", 'file ID not checked'],
  ['persist.js', "if (!data && built) { data = built; source = 'built-in'; }", "if (built) { data = built; source = 'built-in'; }", 'built-in data wins over saved data'],
  ['persist.js', "      brokenText = savedText;\n", "", 'unreadable saved data not set aside'],
  ['persist.js', "if (!storageOk) notes.push", "if (false) notes.push", 'storage failure not reported'],
  ['persist.js', "escapeHtml(n.detail) + '), so ' + fallback", "(n.detail) + '), so ' + fallback", 'broken-data reason not escaped'],
  ['persist.js', "if (attrs !== '' && !m) return null;", "", 'unexpected attributes on the data block accepted'],
  ['persist.js', "if (at === -1 || pageHtml.indexOf(BUILT_IN_OPEN, at + 1) !== -1) return null;", "if (at === -1) return null;", 'second data block not refused'],
  ['persist.js', "return '<title>' + escapeHtml(data.title) + '</title>';", "return '<title>' + data.title + '</title>';", 'copy title not escaped'],
  ['persist.js', "    dismiss = false;\n", "", 'other-tab warning can be dismissed'],
  ['persist.js', "if (Number.isInteger(j.productCount) && j.productCount >= MIN_PRODUCT_COUNT", "if (Number.isInteger(j.productCount) && j.productCount >= 0", 'bad product count accepted'],
  ['layout.js', 'if (e && total() > limit) e = false;', '', 'Epics never let go when the pinned rows would be too tall'],
  ['layout.js', 'if (m && total() > limit) m = false;', '', 'Milestones never let go in a very short window'],
  ['layout.js', 'if (e && total() > limit) e = false;', 'if (e && total() >= limit) e = false;', 'a pinned stack exactly at the limit is refused'],
  ['layout.js', 'if (e && total() > limit) e = false;\n  if (m && total() > limit) m = false;', 'if (m && total() > limit) m = false;\n  if (e && total() > limit) e = false;', 'Milestones let go before Epics'],
  ['layout.js', 'epics: head + (m ? rowM : 0)', 'epics: head + rowM', 'pinned Epics leave a gap where unpinned Milestones were'],
  ['layout.js', 'out.milestones = parsed.milestones === true;', 'out.milestones = !!parsed.milestones;', 'a saved choice that is not literally true counts as pinned'],
  ['render.js', "(last ? ' last' : '')", "' last'", 'every pinned group marked as the last one'],
  ['render.js', "(state === 'off' ? 'false' : 'true')", "(state === 'pinned' ? 'true' : 'false')", 'a wanted pin shows as unpressed while the window is too short'],
  ['render.js', 'piRowHtml(model.piRow), 0, 24,', 'piRowHtml(model.piRow), 0, 5,', 'bars drawn over the pinned header as they scroll under it'],
  ['render.js', "title=\"' + b[1] + '\" aria-label=\"' + b[1] + '\">'", "title=\"' + b[1] + '\">'", 'icon add buttons have no name for screen readers'],
  ['render.js', "'\" title=\"' + title + '\" aria-label=\"Pin the '", "'\" title=\"' + title + '\" data-x=\"Pin the '", 'icon pin button has no name for screen readers'],
  ['render.js', "(hint ? ' title=\"' + hint + '\"' : '')", "''", 'row hints (whole PIs, one PI each) lost'],
  ['styles.css', 'z-index: 25; overflow: visible;', 'z-index: 20; overflow: visible;', 'pinned rows hide the need-by connector'],
  ['render.js', 'piRowHtml(model.piRow), 0, 24,', 'piRowHtml(model.piRow), 0, 26,', 'pinned header drawn over the need-by connector'],
  ['layout.js', "if (hold) { m = wantM && hold.milestones === 'pinned'; e = wantE && hold.epics === 'pinned'; }", '', 'a row pins or unpins in the middle of a drag'],
  ['layout.js', "e = wantE && hold.epics === 'pinned'; }", "e = hold.epics === 'pinned'; }", 'a held drag pins a row nobody wants'],
  // M9 user settings
  ['layout.js', 'Math.min(g - NEED_BY_MARKER_HEIGHT / 2, 0)', 'Math.min(g - NEED_BY_MARKER_HEIGHT, 0)', 'need-by marker sinks fully into its bar in a small gap'],
  ['layout.js', 'lift: Math.max(0, -markerTop)', 'lift: 0', 'first lane markers cut off at the top of the row'],
  ['layout.js', 'var top = geo.lift;', 'var top = 0;', 'measured lanes ignore the lift (markers and bars move after measuring)'],
  ['layout.js', 'top: geo.lift + geo.markerTop + packed.lanes[f.id] * geo.step', 'top: geo.markerTop + packed.lanes[f.id] * geo.step', 'drawn markers ignore the lift'],
  ['layout.js', 'gap >= FEATURE_GAP_MIN && gap <= FEATURE_GAP_MAX ? gap', 'gap >= FEATURE_GAP_MIN ? gap', 'a gap above the maximum is accepted'],
  ['layout.js', 'maxFraction > 0 && maxFraction <= 1 ? maxFraction', 'maxFraction >= 0 ? maxFraction', 'a pin limit of 0 or over 100% is accepted'],
  ['layout.js', 'windowHeight * fraction', 'windowHeight * PINNED_MAX_FRACTION', 'the pin limit setting is ignored'],
  ['pis.js', "Math.max(1, Math.floor(count / 2))", "Math.max(1, Math.ceil(count / 2))", 'half a PI rounds up'],
  ['pis.js', 'var delivery = sprintsOf(pi).filter(function (sp) { return !sp.ip; });', 'var delivery = sprintsOf(pi);', 'a whole-PI item runs into the IP sprint'],
  ['settings.js', '(n - limit.min) % limit.step === 0', 'true', 'an off-step pin percent is accepted'],
  ['settings.js', 'out[key] = checkSetting(key, parsed[key]);', 'out[key] = parsed[key];', 'saved settings are trusted unchecked'],
  ['forms.js', 'var s = readSettings(settingsText(settings));', 'var s = settings;', 'the Settings form shows a bad value as it is'],
  ['forms.js', "return { value: t.id, label: t.label, selected: t.id === themeId };", "return { value: t.id, label: t.label, selected: true };", 'every theme marked as chosen'],
];

// Every test file, listed explicitly (no shell, so paths with spaces such as "Program Files" work).
function testFiles() {
  const out = [];
  for (const dir of ['unit', 'build']) {
    const full = path.join(ROOT, 'tests', dir);
    for (const f of fs.readdirSync(full)) if (f.endsWith('.test.js')) out.push(path.join(full, f));
  }
  return out;
}

// Number of failing tests. Throws if the tests could not be run at all, so a broken runner can never be
// mistaken for "the tests caught the bug".
function run() {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...testFiles()], { cwd: ROOT, encoding: 'utf8' });
  const m = /ℹ fail (\d+)/.exec(r.stdout || '');
  if (!m) throw new Error('The test run did not produce a result: ' + (r.stderr || r.error || 'no output').toString().slice(0, 200));
  return +m[1];
}

// Sanity check before any bug is introduced: the unmodified code must pass.
if (run() !== 0) {
  console.error('The tests already fail before any change. Fix them first.');
  process.exit(2);
}

let gaps = 0;
let stale = 0;
for (const [file, from, to, label] of MUTATIONS) {
  const target = path.join(APP, file);
  const original = fs.readFileSync(target, 'utf8');
  if (!original.includes(from)) {
    console.log('STALE   ' + label + '  (text not found in ' + file + ')');
    stale++;
    continue;
  }
  let failed;
  try {
    fs.writeFileSync(target, original.replace(from, () => to));
    failed = run();
  } finally {
    fs.writeFileSync(target, original); // always restore, even on error
  }
  const caught = failed > 0;
  if (!caught) gaps++;
  console.log((caught ? 'caught  ' : 'MISSED  ') + label + '  (' + failed + ' failing)');
}
console.log('\n' + (MUTATIONS.length - gaps - stale) + ' of ' + MUTATIONS.length + ' bugs caught' +
  (gaps ? ', ' + gaps + ' MISSED' : '') + (stale ? ', ' + stale + ' stale entries' : ''));
process.exit(gaps || stale ? 1 : 0);
