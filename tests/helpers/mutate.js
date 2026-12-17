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
  ['layout.js', 'top += BOARD_ROWS.featureBarTop + h;', 'top += BOARD_ROWS.featureBarTop + FEATURE_MIN_HEIGHT;', 'tall bars do not push lanes down'],
  ['layout.js', 'Math.ceil(b.height)) : FEATURE_MIN_HEIGHT', 'Math.floor(b.height)) : FEATURE_MIN_HEIGHT', 'bar height rounded down (text clipped)'],
  ['layout.js', 'if (h > tallest[laneOf(b)]) tallest[laneOf(b)] = h;', 'tallest[laneOf(b)] = h;', 'lane takes the LAST bar, not the tallest'],
  ['render.js', "'<span class=\"rest\">' + (f.clipStart", "'<span>' + (f.clipStart", 'hideable part not marked'],
  ['render.js', "'\" title=\"' + escapeHtml(tip)", "'\" title=\"' + (tip)", 'tooltip text not escaped'],
  ['format.js', "return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)", "return typeof colour === 'string'", 'colour not validated'],
  ['format.js', "'&': '&amp;', ", "", 'ampersand not escaped'],
  ['format.js', "'\"': '&quot;', ", "", 'double quote not escaped'],
  ['format.js', '/[&<>"\']/g', '/[<>]/g', 'quotes not escaped (attribute break-out)']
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
  const r = spawnSync(process.execPath, ['--test', ...testFiles()], { cwd: ROOT, encoding: 'utf8' });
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
