'use strict';
// The sticky header: which rows are pinned (fitPins), the saved choice (readPins, pinsText) and the markup.
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const board = (view, start = 0) => M.buildBoard(sample(), view, start, 6);
const count = (text, re) => (text.match(re) || []).length;

// ---------- the named constant and the saved choice ----------

test('the pinned rows may use 70% of the window by default, kept in one named constant (45% before M9)', () => {
  assert.equal(M.PINNED_MAX_FRACTION, 0.70);
});

test('the choice is saved per browser under its own key, never inside the roadmap', () => {
  assert.equal(M.PINS_KEY, 'safeRoadmap.pins');
  assert.ok(!/:/.test(M.PINS_KEY), 'not a per-file key');
  assert.notEqual(M.PINS_KEY, M.THEME_KEY);
});

test('readPins: nothing pinned unless the saved text says true', () => {
  const none = { milestones: false, epics: false };
  for (const bad of [null, undefined, '', 'nope', '{', '[]', 'null', '7', '"x"', '{"milestones":"true","epics":1}', {}]) {
    assert.deepEqual(M.readPins(bad), none, String(bad));
  }
  assert.deepEqual(M.readPins('{"milestones":true}'), { milestones: true, epics: false });
  assert.deepEqual(M.readPins('{"epics":true,"extra":5}'), { milestones: false, epics: true });
});

test('pinsText and readPins round-trip, and ignore anything but the two flags', () => {
  for (const want of [{ milestones: false, epics: false }, { milestones: true, epics: false }, { milestones: false, epics: true }, { milestones: true, epics: true }]) {
    assert.deepEqual(M.readPins(M.pinsText(want)), want);
  }
  assert.equal(M.pinsText({ milestones: true, epics: false, junk: 1 }), '{"milestones":true,"epics":false}');
  assert.equal(M.pinsText(null), '{"milestones":false,"epics":false}');
});

// ---------- fitPins ----------

const H = { head: 96, milestones: 78, epics: 82 };   // 3-PI view with two epic lines
// These cases were worked out for a limit of 45% (the fixed limit before M9), so they pass it as maxFraction.
const fit = (want, heights, windowHeight, hold) => M.fitPins(want, heights, windowHeight, hold, 0.45);

test('fitPins: with nothing wanted only the header and PI rows are pinned', () => {
  const r = fit({ milestones: false, epics: false }, H, 1000);
  assert.deepEqual([r.milestones, r.epics, r.height], ['off', 'off', 96]);
});

test('fitPins: everything wanted and it fits: all pinned, each row sticks under the ones above', () => {
  const r = fit({ milestones: true, epics: true }, H, 1000);   // 256 of 450
  assert.deepEqual([r.milestones, r.epics, r.height], ['pinned', 'pinned', 256]);
  assert.deepEqual(r.tops, { milestones: 96, epics: 174 });
});

test('fitPins: Epics alone sticks directly under the PI row, not under the Milestones row', () => {
  const r = fit({ milestones: false, epics: true }, H, 1000);
  assert.deepEqual([r.milestones, r.epics, r.height], ['off', 'pinned', 178]);
  assert.equal(r.tops.epics, 96);
});

test('fitPins: too tall: Epics are let go first and Milestones stay', () => {
  // 256 > 0.45 * 500 = 225, but 174 fits
  const r = fit({ milestones: true, epics: true }, H, 500);
  assert.deepEqual([r.milestones, r.epics, r.height], ['pinned', 'short', 174]);
});

test('fitPins: a very short window lets Milestones go too; the header and PI rows always stay', () => {
  const r = fit({ milestones: true, epics: true }, H, 300);   // limit 135
  assert.deepEqual([r.milestones, r.epics, r.height], ['short', 'short', 96]);
  const tiny = fit({ milestones: true, epics: true }, H, 100);  // even the header is over the limit
  assert.equal(tiny.height, 96);
});

test('fitPins: only a wanted row can be "short"; a row nobody asked for stays off', () => {
  const r = fit({ milestones: false, epics: true }, H, 300);
  assert.deepEqual([r.milestones, r.epics], ['off', 'short']);
});

test('fitPins: exactly at the limit still fits; one pixel over does not', () => {
  const heights = { head: 100, milestones: 80, epics: 20 };       // all pinned: 200
  assert.equal(fit({ milestones: true, epics: true }, heights, 200 / 0.45).epics, 'pinned');
  assert.equal(fit({ milestones: true, epics: true }, heights, 199.9 / 0.45).epics, 'short');
});

test('fitPins: an unknown window height means no limit; bad numbers count as zero', () => {
  for (const unknown of [undefined, null, NaN, 0, -5]) {
    assert.equal(fit({ milestones: true, epics: true }, H, unknown).epics, 'pinned', String(unknown));
  }
  const r = fit({ milestones: true, epics: true }, { head: NaN, milestones: -3, epics: 'x' }, 800);
  assert.equal(r.height, 0);
  assert.deepEqual(fit(undefined, undefined, 800).tops, { milestones: 0, epics: 0 });
});

test('fitPins does not change what it is given', () => {
  const want = { milestones: true, epics: true };
  const heights = { head: 96, milestones: 78, epics: 82 };
  fit(want, heights, 300);
  assert.deepEqual(want, { milestones: true, epics: true });
  assert.deepEqual(heights, { head: 96, milestones: 78, epics: 82 });
});

// ---------- the board model tells fitPins how tall each part is ----------

test('the model gives the heights the pinned stack is made of', () => {
  for (const view of ['single', '3pi', 'product']) {
    const b = board(view);
    assert.equal(b.stack.head, b.header.height + b.piRow.height, view);
    assert.equal(b.stack.milestones, b.milestones.height, view);
    assert.equal(b.stack.epics, b.epics.height, view);
  }
  assert.ok(board('single').stack.head > board('3pi').stack.head, 'weeks and sprints make the Single PI header taller');
});

// ---------- markup ----------

test('without pins only the header and PI rows are in a sticky group, at the top', () => {
  const h = M.boardHtml(board('3pi'));
  assert.equal(count(h, /class="stick/g), 1);
  assert.match(h, /^<div class="stick last" style="top:0px;z-index:24"><div class="row"[^>]*><div class="lab">Month \/ Year/);
  assert.equal(count(h, /<div class="row"/g), 5, 'still five rows');
});

test('pinned Milestones and Epics get their own sticky group at the height of the rows above', () => {
  const b = board('3pi');
  const pins = fit({ milestones: true, epics: true }, b.stack, 2000);
  const h = M.boardHtml(b, pins);
  assert.equal(count(h, /class="stick/g), 3);
  assert.ok(h.includes('<div class="stick" style="top:' + b.stack.head + 'px;z-index:23"><div class="row"'), 'Milestones under the PI row');
  assert.ok(h.includes('<div class="stick last" style="top:' + (b.stack.head + b.stack.milestones) + 'px;z-index:22"><div class="row"'), 'Epics under the Milestones');
  assert.ok(h.indexOf('z-index:24') < h.indexOf('z-index:23') && h.indexOf('z-index:23') < h.indexOf('z-index:22'), 'higher rows sit above lower ones');
});

test('the pinned rows sit above the bars and markers and below the connector overlay (styles.css)', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'src', 'app', 'styles.css'), 'utf8');
  const overlay = +/\.overlay \{[^}]*z-index: (\d+)/.exec(css)[1];
  const items = [...css.matchAll(/^\.(?:bar|nb|hl|ms)[^{]*\{[^}]*z-index: (\d+)/gm)].map((m) => +m[1]);
  assert.ok(items.length > 0, 'found the z-index of the bars and markers');
  const b = board('3pi');
  const h = M.boardHtml(b, fit({ milestones: true, epics: true }, b.stack, 2000));
  const sticky = [...h.matchAll(/class="stick[^"]*" style="[^"]*z-index:(\d+)/g)].map((m) => +m[1]);
  assert.equal(sticky.length, 3);
  for (const z of sticky) {
    assert.ok(z < overlay, 'a connector is drawn over the pinned rows (' + z + ' < ' + overlay + ')');
    assert.ok(z > Math.max(...items), 'bars scroll under the pinned rows (' + z + ')');
  }
});

test('fitPins with hold keeps the earlier choice of rows while the heights change (during a drag)', () => {
  const before = fit({ milestones: true, epics: true }, H, 1000);          // both fit
  const taller = { head: 96, milestones: 78, epics: 400 };                         // epics grew under the pointer
  assert.equal(fit({ milestones: true, epics: true }, taller, 1000).epics, 'short', 'without hold it would let go');
  const held = fit({ milestones: true, epics: true }, taller, 1000, before);
  assert.deepEqual([held.milestones, held.epics, held.height], ['pinned', 'pinned', 574]);
  assert.deepEqual(held.tops, { milestones: 96, epics: 174 });
  const wasShort = fit({ milestones: true, epics: true }, H, 500);          // epics 'short'
  const shorter = { head: 96, milestones: 78, epics: 10 };
  assert.equal(fit({ milestones: true, epics: true }, shorter, 500, wasShort).epics, 'short', 'no row is pinned mid-drag either');
  assert.equal(fit({ milestones: false, epics: false }, H, 1000, before).epics, 'off', 'hold never pins a row nobody wants');
});

test('fitPins: without maxFraction the limit is PINNED_MAX_FRACTION (70%)', () => {
  // 256 fits in 0.70 * 500 = 350, though not in 45% of it
  assert.deepEqual(['milestones', 'epics'].map((k) => M.fitPins({ milestones: true, epics: true }, H, 500)[k]), ['pinned', 'pinned']);
  const heights = { head: 100, milestones: 80, epics: 20 };       // all pinned: 200
  assert.equal(M.fitPins({ milestones: true, epics: true }, heights, 200 / 0.7).epics, 'pinned');
  assert.equal(M.fitPins({ milestones: true, epics: true }, heights, 199.9 / 0.7).epics, 'short');
});

test('fitPins: maxFraction from the Settings sets the limit; a bad one means the default', () => {
  const both = { milestones: true, epics: true };
  assert.equal(M.fitPins(both, H, 1000, null, 0.3).epics, 'pinned');    // 256 of 300
  assert.equal(M.fitPins(both, H, 800, null, 0.3).epics, 'short');      // 256 of 240: Epics go first
  assert.equal(M.fitPins(both, H, 800, null, 0.3).milestones, 'pinned'); // 174 of 240
  for (const bad of [undefined, null, 0, -0.5, 1.5, NaN, '0.3', Infinity]) {
    assert.equal(M.fitPins(both, H, 500, null, bad).epics, 'pinned', String(bad));   // as with the default 70%
  }
  assert.equal(M.fitPins(both, H, 256, null, 1).epics, 'pinned', 'a limit of the whole window is allowed');
});

test('exactly one group is marked last: the lowest pinned one', () => {
  const b = board('3pi');
  const lastOf = (want) => {
    const h = M.boardHtml(b, M.fitPins(want, b.stack, 2000));
    return { n: count(h, /class="stick last"/g), at: h.match(/class="stick last" style="top:(\d+)px/)[1] };
  };
  assert.deepEqual(lastOf({ milestones: false, epics: false }), { n: 1, at: '0' });
  assert.deepEqual(lastOf({ milestones: true, epics: false }), { n: 1, at: String(b.stack.head) });
  assert.deepEqual(lastOf({ milestones: false, epics: true }), { n: 1, at: String(b.stack.head) });
  assert.deepEqual(lastOf({ milestones: true, epics: true }), { n: 1, at: String(b.stack.head + b.stack.milestones) });
});

test('an unpinned row stays where it was, outside any sticky group', () => {
  const b = board('3pi');
  const h = M.boardHtml(b, M.fitPins({ milestones: false, epics: true }, b.stack, 2000));
  assert.equal(count(h, /class="stick/g), 2, 'header group and Epics');
  assert.ok(h.indexOf('Milestones &amp; deliverables') < h.indexOf('z-index:22'), 'Milestones come before the pinned Epics, in the same order as always');
  assert.equal(count(h, /z-index:23/g), 0, 'no group for the unpinned Milestones row');
});

test('the pin buttons say what they do, and a dropped pin says why', () => {
  const b = board('3pi');
  const button = (h, which) => h.match(new RegExp('<button[^>]*data-pin="' + which + '"[^>]*>.*?</button>'))[0];
  const off = M.boardHtml(b);
  assert.match(button(off, 'milestones'), /aria-pressed="false"/);
  assert.match(button(off, 'epics'), /title="Pin: keep this row in view/);
  const on = M.boardHtml(b, M.fitPins({ milestones: true, epics: true }, b.stack, 2000));
  assert.match(button(on, 'milestones'), /aria-pressed="true"/);
  assert.match(button(on, 'epics'), /title="Unpin/);
  const short = M.boardHtml(b, M.fitPins({ milestones: true, epics: true }, b.stack, 200));
  assert.match(button(short, 'epics'), /class="pin short"[^>]*aria-pressed="true"[^>]*title="Pinned, but the window is too short/);
  assert.equal(count(short, /class="stick/g), 1, 'nothing but the header and PI rows is pinned');
});

test('the pin button is an icon on the same line as the row name, next to the add button', () => {
  const h = M.boardHtml(board('3pi'));
  assert.match(h, /<span class="nm">Milestones &amp; deliverables<\/span><span class="add"><button type="button" data-add="milestone"[^>]*>.*?<\/button><button type="button" class="pin"/);
  assert.match(h, /<span class="nm">Epics<\/span><span class="add"><button type="button" data-add="epic"[^>]*>.*?<\/button><button type="button" class="pin"/);
  assert.equal(count(h, /data-pin=/g), 2, 'only these two rows can be pinned');
});

test('every icon button has a name for screen readers and hover text, and the pin name does not change with its state', () => {
  const b = board('3pi');
  for (const h of [M.boardHtml(b), M.boardHtml(b, M.fitPins({ milestones: true, epics: true }, b.stack, 2000))]) {
    const buttons = h.match(/<button type="button"[^>]*>/g);
    assert.equal(buttons.length, 6, 'milestone add and pin, epic add and pin, feature and enabler add');
    for (const t of buttons) {
      assert.match(t, /aria-label="[^"]+"/, t);
      assert.match(t, /title="[^"]+"/, t);
    }
  }
  const name = (h, which) => h.match(new RegExp('data-pin="' + which + '"[^>]*aria-label="([^"]*)"'))[1];
  const on = M.boardHtml(b, M.fitPins({ milestones: true, epics: true }, b.stack, 2000));
  assert.equal(name(on, 'epics'), name(M.boardHtml(b), 'epics'));
  assert.equal(name(on, 'epics'), 'Pin the Epics row');
});

test('"whole PIs" and "one PI each" are hover text on the label, no longer written under the name', () => {
  const h = M.boardHtml(board('3pi'));
  assert.match(h, /<div class="lab" title="Epics span whole PIs">/);
  assert.match(h, /<div class="lab" title="Each feature or enabler sits within one PI">/);
  assert.equal(count(h, /<small>whole PIs<\/small>|<small>one PI each<\/small>/g), 0);
  assert.match(h, /<small>custom dates<\/small>/, 'the PI row keeps its note');
  assert.match(M.boardHtml(board('single')), /<small>weeks, sprints<\/small>/, 'the Single PI header keeps its note');
});

test('a label with buttons is one line: name and buttons side by side, nothing underneath', () => {
  const h = M.boardHtml(board('3pi'));
  assert.equal(count(h, /<div class="lab"[^>]*><div class="top">/g), 3, 'Milestones, Epics, Features');
  for (const m of h.matchAll(/<div class="top">.*?<\/span><\/div><\/div>/g)) assert.doesNotMatch(m[0], /<small>/);
});

test('the pin buttons never reach the highlight, drag or edit handlers', () => {
  // main.js finds items with [data-kind][data-id]; a pin button must have neither
  const h = M.boardHtml(board('3pi'));
  assert.equal(count(h, /<button[^>]*data-pin="[^"]*"[^>]*data-(?:kind|id)=/g), 0);
});
