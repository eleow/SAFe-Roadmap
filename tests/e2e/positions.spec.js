// The M3 position check, made rerunnable: the built page and the approved prototype are opened with the same
// sample data and every item's position is compared, in all three views. Positions are measured as a percentage
// of the row's track, so the two pages' different margins and label widths do not matter.
//
// Compared: which items are drawn, left edge and width (percent), the centre of each milestone diamond, and
// which line each feature sits in. The prototype is the behavioural reference (see docs/dev-guide.md).
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const BUILT = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const PROTOTYPE = pathToFileURL(path.resolve(__dirname, '..', '..', 'src', 'ui-prototype', 'index.html')).href;
const TOLERANCE_PERCENT = 0.1;

// The prototype's own names for the item kinds and views.
const KIND = { epic: 'epic', ft: 'feature', ms: 'milestone', feature: 'feature', milestone: 'milestone' };
const PROTOTYPE_VIEW = { single: 'single', '3pi': '3pi', product: 'prod' };

async function openBuilt(page, view, startIndex) {
  await page.setViewportSize({ width: 1400, height: 900 });
  // the page remembers its view and starting PI in the browser; these pages share a context, so start clean
  await page.addInitScript(() => { try { localStorage.removeItem('safeRoadmap.v1.view'); } catch (e) { /* none */ } });
  await page.goto(BUILT);
  await page.click(`#tabs [data-view="${view}"]`);
  if (startIndex) await page.selectOption('#start-pi', { index: startIndex });
}
async function openPrototype(page, view, startIndex) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PROTOTYPE);
  await page.click(`#tabs [data-v="${PROTOTYPE_VIEW[view]}"]`);
  if (startIndex) await page.selectOption('#start', { index: startIndex });
}

// Every board item as { key, left, width, centre, line }, in percent of its row's track.
function measure(page) {
  return page.evaluate((kinds) => {
    const items = [];
    document.querySelectorAll('[data-kind][data-id]').forEach((el) => {
      const kind = kinds[el.dataset.kind];
      if (!kind) return;
      const track = el.closest('.track').getBoundingClientRect();
      const diamond = el.querySelector('b.d');
      const r = (diamond || el).getBoundingClientRect();
      items.push({
        key: kind + ':' + el.dataset.id,
        left: ((r.left - track.left) / track.width) * 100,
        width: (r.width / track.width) * 100,
        centre: ((r.left + r.width / 2 - track.left) / track.width) * 100,
        top: parseFloat(el.style.top) || 0,
        lane: el.dataset.lane === undefined ? null : Number(el.dataset.lane)
      });
    });
    return items;
  }, KIND);
}

// The prototype has no lane attribute, only a top offset per feature: the n-th distinct offset is lane n.
function withLanes(items, hasLaneAttribute) {
  if (hasLaneAttribute) return items;
  const tops = [...new Set(items.filter((i) => i.key.startsWith('feature:')).map((i) => i.top))].sort((a, b) => a - b);
  return items.map((i) => (i.key.startsWith('feature:') ? { ...i, lane: tops.indexOf(i.top) } : i));
}

// [view, starting PI index, expectEmpty]. In the sample data nothing is planned in PI 12 (index 5), so that case
// checks that an empty PI still draws the same (nothing) on both pages; every other case must draw items.
const CASES = [
  ['single', 0], ['single', 1], ['single', 2], ['single', 3], ['single', 5, true],
  ['3pi', 0], ['3pi', 1], ['3pi', 3],
  ['product', 0]
];

for (const [view, startIndex, expectEmpty] of CASES) {
  test(`positions match the prototype: ${view} view, starting PI ${startIndex + 1}${expectEmpty ? ' (empty PI)' : ''}`, async ({ browser }) => {
    const ctx = await browser.newContext();
    const built = await ctx.newPage();
    const proto = await ctx.newPage();
    await openBuilt(built, view, startIndex);
    await openPrototype(proto, view, startIndex);

    const ours = withLanes(await measure(built), true);
    const theirs = withLanes(await measure(proto), false);
    const byKey = (list) => Object.fromEntries(list.map((i) => [i.key, i]));
    const a = byKey(ours);
    const b = byKey(theirs);

    expect(Object.keys(a).sort(), 'the same items are drawn').toEqual(Object.keys(b).sort());
    if (expectEmpty) expect(ours.length, 'nothing is planned in this PI').toBe(0);
    else expect(ours.length).toBeGreaterThan(0);
    for (const key of Object.keys(b)) {
      const x = a[key];
      const y = b[key];
      if (key.startsWith('milestone:')) {
        expect(Math.abs(x.centre - y.centre), `${key} centre`).toBeLessThanOrEqual(TOLERANCE_PERCENT);
      } else {
        expect(Math.abs(x.left - y.left), `${key} left`).toBeLessThanOrEqual(TOLERANCE_PERCENT);
        expect(Math.abs(x.width - y.width), `${key} width`).toBeLessThanOrEqual(TOLERANCE_PERCENT);
      }
      if (key.startsWith('feature:')) expect(x.lane, `${key} line`).toBe(y.lane);
    }
    await ctx.close();
  });
}

test('the same milestone, epic and feature counts are drawn in every view', async ({ browser }) => {
  const ctx = await browser.newContext();
  for (const [view, startIndex] of CASES) {
    const built = await ctx.newPage();
    const proto = await ctx.newPage();
    await openBuilt(built, view, startIndex);
    await openPrototype(proto, view, startIndex);
    const count = async (page, kind) => (await measure(page)).filter((i) => i.key.startsWith(kind + ':')).length;
    for (const kind of ['epic', 'feature', 'milestone']) {
      expect(await count(built, kind), `${view} ${startIndex} ${kind}`).toBe(await count(proto, kind));
    }
    await built.close();
    await proto.close();
  }
  await ctx.close();
});
