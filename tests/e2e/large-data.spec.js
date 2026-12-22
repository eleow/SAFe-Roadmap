// Large-data check on the built page (file://): a roadmap of 600 features (about 690 items) is imported, then the
// page is timed drawing every view, following a drag, and saving. Timings are printed as "LARGE" lines so they can be
// copied into docs/implementation-plan.md; the limits below are deliberately generous (a slow laptop passes, a page
// that has become unusable does not).
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const { makeBigRoadmap } = require('../helpers/bigdata');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const KEY = 'safeRoadmap.v1';
const FEATURES = 600;
const DRAW_LIMIT_MS = 3000;      // changing view, with ~690 items
const DRAG_STEP_LIMIT_MS = 400;  // average redraw while the pointer moves (about 25 frames a second or better)
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;
const report = (browserName, what, value, unit) => console.log('LARGE | ' + browserName + ' | ' + what + ' | ' + Math.round(value) + ' ' + (unit || 'ms'));

async function openWithBigData(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  const data = makeBigRoadmap(FEATURES);
  await page.setInputFiles('#import-file', { name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.click('#imp-ok');
  await expect(page.locator('#roadmap-title')).toHaveText(data.title);
  return data;
}

test.describe('large roadmap (600 features)', () => {
  test('imports, and every view draws in a reasonable time', async ({ page, browserName }) => {
    const t0 = Date.now();
    await openWithBigData(page);
    report(browserName, 'import and first draw', Date.now() - t0);
    for (const view of ['3pi', 'product', 'single']) {
      const start = Date.now();
      await page.click(`#tabs [data-view="${view}"]`);
      await page.waitForSelector('#board .bar');
      const ms = Date.now() - start;
      report(browserName, 'switch to ' + view, ms);
      expect(ms).toBeLessThan(DRAW_LIMIT_MS);
    }
    const bars = await page.locator('#board .bar').count();
    expect(bars).toBeGreaterThan(50);
  });

  test('a drag stays responsive and ends as one undo step', async ({ page, browserName }) => {
    await openWithBigData(page);
    await page.click('#tabs [data-view="3pi"]');
    const sel = item('feature', 'F1');
    const el = page.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    const b = await el.boundingBox();
    expect(b).not.toBeNull();
    const x = b.x + Math.min(b.width / 2, 40);
    const y = b.y + Math.min(b.height / 2, 10);
    const steps = 20;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const start = Date.now();
    await page.mouse.move(x + 200, y, { steps });
    const perStep = (Date.now() - start) / steps;
    await page.mouse.up();
    report(browserName, 'drag, average per pointer step', perStep);
    expect(perStep).toBeLessThan(DRAG_STEP_LIMIT_MS);
    await expect(page.locator('#undo')).toBeEnabled();
    await page.click('#undo');
  });

  test('a big roadmap is saved and comes back after a reload', async ({ page, browserName }) => {
    const data = await openWithBigData(page);
    await page.waitForFunction((k) => (window.localStorage.getItem(k) || '').length > 100000, KEY, { timeout: 5000 });
    const size = await page.evaluate((k) => window.localStorage.getItem(k).length, KEY);
    report(browserName, 'saved size', size, 'characters');
    await page.reload();
    await expect(page.locator('#roadmap-title')).toHaveText(data.title);
    await page.click('#tabs [data-view="3pi"]');
    await expect(page.locator(item('feature', 'F1')).first()).toBeAttached();
  });
});
