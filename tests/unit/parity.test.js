'use strict';
// PARITY: the new pure modules must behave exactly like the approved prototype (src/ui-prototype/index.html).
// The prototype's own functions are extracted from its <script> and run in an isolated sandbox with the SAME
// PIs, then compared with the new code over thousands of inputs. If a rule was ported wrongly, this fails.
// (Where the new code intentionally differs from the prototype, the difference is listed in KNOWN_DIFFERENCES.)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { M, sample } = require('../helpers/fixtures');

const PROTO = path.resolve(__dirname, '..', '..', 'src', 'ui-prototype', 'index.html');
const html = fs.readFileSync(PROTO, 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

// Pull out just the prototype's pure rule functions (no DOM) by name, plus the small helpers they use.
function grab(name) {
  const start = script.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'prototype function not found: ' + name);
  let depth = 0;
  let i = script.indexOf('{', start);
  const begin = i;
  for (; i < script.length; i++) {
    if (script[i] === '{') depth++;
    else if (script[i] === '}' && --depth === 0) break;
  }
  return script.slice(start, i + 1);
}

function buildPrototypeRules(pis) {
  const lines = [
    "const D0=Date.UTC(2025,0,1),DAY=864e5;",
    "const day=s=>Math.round((Date.parse(s)-D0)/DAY),iso=n=>new Date(D0+n*DAY).toISOString().slice(0,10);",
    'let PIS=' + JSON.stringify(pis.map((p) => ({ n: p.name, s: p.start, e: p.end, sw: p.sprintWeeks }))) + ';',
    'const piDist=(p,d)=>d<day(p.s)?day(p.s)-d:d>day(p.e)?d-day(p.e):0;',
    'const nearestPI=d=>PIS.reduce((b,p,i)=>piDist(p,d)<piDist(PIS[b],d)?i:b,0);',
    'const piContaining=s=>PIS.findIndex(p=>p.s<=s&&p.e>=s);',
    grab('sprintsOf'), grab('inIP'), grab('sprintSnap'), grab('snapEpic'), grab('fitFeat'),
    // the prototype's drag branches, lifted verbatim into callable functions
    `function protoFeatureDays(mode,gs,ge,dd){let s,en;const len=ge-gs;
if(mode=='m'){const p=PIS[nearestPI(gs+dd)],ps=day(p.s),pe=day(p.e),L=Math.min(len,pe-ps);s=Math.max(ps,Math.min(gs+dd,pe-L));en=s+L}
else{const p=PIS[nearestPI(gs)],ps=day(p.s),pe=day(p.e);
if(mode=='l'){s=Math.max(ps,Math.min(gs+dd,ge));en=ge}else{s=gs;en=Math.min(pe,Math.max(ge+dd,gs))}}
return [iso(s),iso(en)]}`,
    `function protoEpic(mode,gs,ge,dd){const o={};const si=nearestPI(gs),ei=nearestPI(ge);
if(mode=='m'){let sh=nearestPI(gs+dd)-si;sh=Math.max(-si,Math.min(sh,PIS.length-1-ei));o.s=PIS[si+sh].s;o.e=PIS[ei+sh].e}
else if(mode=='l'){o.s=PIS[Math.min(nearestPI(gs+dd),ei)].s;o.e=iso(ge)}
else{o.s=iso(gs);o.e=PIS[Math.max(nearestPI(ge+dd),si)].e}
return [o.s,o.e]}`,
    '({sprintsOf,inIP,sprintSnap,snapEpic,fitFeat,protoFeatureDays,protoEpic,day,iso})'
  ];
  return vm.runInNewContext(lines.join('\n'), Object.create(null), { filename: 'prototype-rules.js' });
}

const P = sample().pis;
const proto = buildPrototypeRules(P);
const plain = (x) => JSON.parse(JSON.stringify(x));
const MODE = { m: 'move', l: 'resize-start', r: 'resize-end' };

test('prototype extraction works (guards this test file itself)', () => {
  assert.equal(typeof proto.sprintSnap, 'function');
  assert.equal(proto.iso(proto.day('2027-01-31')), '2027-01-31');
});

test('sprint layout matches the prototype for every PI and several sprint lengths', () => {
  for (const sw of [1, 2, 3, 4, 6]) {
    for (const len of [5, 13, 14, 20, 27, 28, 29, 41, 90, 122, 200]) {
      const pi = { name: 'X', start: '2027-03-01', end: M.addDays('2027-03-01', len - 1), sprintWeeks: sw };
      const oldP = buildPrototypeRules([pi]);
      const expected = plain(oldP.sprintsOf({ n: 'X', s: pi.start, e: pi.end, sw })).map((x) => ({ ip: x.ip, start: oldP.iso(x.s), end: oldP.iso(x.e) }));
      const actual = M.sprintsOf(pi).map((x) => ({ ip: x.ip, start: x.start, end: x.end }));
      assert.deepEqual(actual, expected, `${len} days / ${sw} weeks`);
    }
  }
});

test('IP-sprint warning matches the prototype for every feature-sized range', () => {
  const days = (a, b) => (b - a);
  let checked = 0;
  for (let s = 0; s < 130; s += 3) {
    for (let len = 0; len < 130; len += 11) {
      const start = M.addDays('2026-10-01', s);
      const end = M.addDays(start, len);
      assert.equal(M.overlapsIpSprint(P, { start, end }), proto.inIP({ s: start, e: end }), `${start}..${end}`);
      checked++;
    }
  }
  assert.ok(checked > 500 && days(0, 1) === 1);
});

test('sprint snapping matches the prototype across moves, resizes and many starting positions', () => {
  const MODES = { move: 'm', 'resize-start': 'l', 'resize-end': 'r' };
  let checked = 0;
  for (let s = 0; s < 400; s += 17) {
    for (let len = 0; len < 120; len += 19) {
      const start = M.addDays('2026-10-01', s);
      const end = M.addDays(start, len);
      // a feature must sit in one PI to be valid; compare only such inputs so both sides are in their intended domain
      const pi = M.piIndexContaining(P, start);
      if (pi < 0 || end > P[pi].end) continue;
      for (const delta of [-400, -150, -45, -14, -7, -1, 0, 1, 6, 7, 13, 14, 30, 90, 200, 500]) {
        for (const mode of Object.keys(MODES)) {
          const expected = plain(proto.sprintSnap(MODES[mode], proto.day(start), proto.day(end), delta)).map((n) => proto.iso(n));
          const actual = M.snapFeatureToSprints(P, mode, start, end, delta);
          assert.deepEqual([actual.start, actual.end], expected, `${mode} ${start}..${end} delta ${delta}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 3000, 'too few cases checked: ' + checked);
});

test('day-by-day feature moves match the prototype', () => {
  let checked = 0;
  for (let s = 0; s < 400; s += 13) {
    for (let len = 0; len < 120; len += 17) {
      const start = M.addDays('2026-10-01', s);
      const end = M.addDays(start, len);
      const pi = M.piIndexContaining(P, start);
      if (pi < 0 || end > P[pi].end) continue;
      for (const delta of [-500, -100, -10, -1, 0, 1, 10, 60, 130, 500]) {
        for (const mode of ['move', 'resize-start', 'resize-end']) {
          const key = { move: 'm', 'resize-start': 'l', 'resize-end': 'r' }[mode];
          const expected = plain(proto.protoFeatureDays(key, proto.day(start), proto.day(end), delta));
          const actual = M.moveFeatureByDays(P, mode, start, end, delta);
          assert.deepEqual([actual.start, actual.end], expected, `${mode} ${start}..${end} delta ${delta}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 1500);
});

test('epic moves and resizes match the prototype', () => {
  let checked = 0;
  for (let si = 0; si < P.length; si++) {
    for (let ei = si; ei < P.length; ei++) {
      for (const delta of [-900, -300, -130, -60, -1, 0, 1, 60, 130, 300, 900]) {
        for (const mode of ['move', 'resize-start', 'resize-end']) {
          const key = { move: 'm', 'resize-start': 'l', 'resize-end': 'r' }[mode];
          const expected = plain(proto.protoEpic(key, proto.day(P[si].start), proto.day(P[ei].end), delta));
          const actual = M.moveEpic(P, mode, P[si].start, P[ei].end, delta);
          assert.deepEqual([actual.start, actual.end], expected, `${mode} PI${si}..PI${ei} delta ${delta}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 500);
});

test('snapping epics and fitting features after PI edits match the prototype', () => {
  for (const [s, e] of [['2026-10-15', '2027-02-10'], ['2027-03-01', '2026-10-05'], ['2026-01-01', '2030-01-01'], ['2027-02-01', '2027-02-01']]) {
    const o = { s, e };
    proto.snapEpic(o);
    const actual = M.snapEpicToPis(P, s, e);
    assert.deepEqual([actual.start, actual.end], [o.s, o.e], `epic ${s}..${e}`);
  }
  for (const [s, e] of [['2026-10-05', '2027-03-01'], ['2026-09-01', '2026-09-10'], ['2027-01-20', '2027-02-10'], ['2026-10-05', '2026-12-18']]) {
    const f = { s, e };
    proto.fitFeat(f);
    const actual = M.fitFeatureToPi(P, s, e);
    assert.deepEqual([actual.start, actual.end], [f.s, f.e], `feature ${s}..${e}`);
  }
});

test('the new sample data is the same roadmap as the prototype\'s test data', () => {
  const d = sample();
  // funding sources (FS1..FS5) share the same shape, so they are excluded here
  const items = (src) => [...src.matchAll(/\{id:'((?:EP|F|T|M)\d+)',n:'([^']+)'/g)].map((m) => [m[1], m[2]]);
  const protoItems = new Map(items(script));
  for (const it of [...d.epics, ...d.features, ...d.milestones]) {
    assert.equal(protoItems.get(it.id), it.name, `${it.id} differs from the prototype`);
  }
  assert.equal(d.epics.length + d.features.length + d.milestones.length, protoItems.size);
});

// Deliberate differences from the prototype, so nobody mistakes them for porting bugs:
//   - The new code validates every edit (the prototype validated only in dialogs).
//   - The new code uses 1970-based day numbers and a 2000-2099 date window (the prototype used 2025-2029).
//   - Epic moves compare against PI-nearest rules exactly as above; nothing else was changed.
test('KNOWN_DIFFERENCES are documented, not silent', () => {
  assert.equal(typeof M.MIN_DATE, 'string');
  assert.equal(M.MIN_DATE, '2000-01-01');
});
