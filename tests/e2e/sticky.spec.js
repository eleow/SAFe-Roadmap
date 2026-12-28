// The sticky header on the built page (file://): the header and PI rows stay in view while the page scrolls; the
// Milestones and Epics rows can be pinned too (a choice kept per browser, never in the roadmap); pinned rows stack
// under each other; a short window lets Epics go first, then Milestones; keyboard focus is never left hidden under
// the pinned rows; and dragging in a pinned row still works.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const PINS_KEY = 'safeRoadmap.pins';
const DATA_KEY = 'safeRoadmap.v1';

// The sample roadmap is short, so the page barely scrolls. Make the features row tall so there is room to scroll.
// (Only this test file does this; the app itself is untouched.)
async function open(page, height = 900, stretch = true) {
  await page.setViewportSize({ width: 1300, height });
  await page.goto(PAGE);
  if (stretch) await page.addStyleTag({ content: '.row:has(> .track.feat-track) { height: 1600px !important; }' });
  await page.mouse.move(2, 2);
}
const scrollTo = async (page, y) => {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
// the top edge (px from the top of the window) of each group of pinned rows, top to bottom
const groups = (page) => page.$$eval('#board .stick', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
const rowTop = (page, label) => page.evaluate((t) => {
  const lab = [...document.querySelectorAll('#board .row .lab')].find((l) => l.textContent.trim().startsWith(t));
  return lab ? Math.round(lab.parentElement.getBoundingClientRect().top) : null;
}, label);
const pressed = (page, which) => page.getAttribute(`[data-pin="${which}"]`, 'aria-pressed');

test('the header and PI rows stay at the top of the window while the page scrolls', async ({ page }) => {
  await open(page);
  expect(await groups(page)).toHaveLength(1);
  const before = await rowTop(page, 'Month / Year');
  expect(before).toBeGreaterThan(50); // below the toolbar to start with
  await scrollTo(page, 600);
  expect(await rowTop(page, 'Month / Year')).toBe(0);
  expect(await rowTop(page, 'PI')).toBe(await page.evaluate(() => document.querySelector('#board .row').getBoundingClientRect().height | 0));
  // Milestones, Epics and Features have scrolled away under them
  const hidden = await page.evaluate(() => document.querySelector('#board .stick').getBoundingClientRect().height);
  expect(await rowTop(page, 'Milestones')).toBeLessThan(hidden);
});

test('the header is pinned in every view', async ({ page }) => {
  await open(page);
  for (const view of ['single', '3pi', 'product']) {
    await page.click(`#tabs [data-view="${view}"]`);
    await scrollTo(page, 500);
    // the first row is "Month / Year", or "Quarter / Year" in the Product view
    expect(await page.$eval('#board .row', (r) => Math.round(r.getBoundingClientRect().top)), view).toBe(0);
    await scrollTo(page, 0);
  }
});

test('Milestones and Epics are not pinned until asked; pinning stacks each row under the one above', async ({ page }) => {
  await open(page);
  expect(await pressed(page, 'milestones')).toBe('false');
  expect(await pressed(page, 'epics')).toBe('false');
  await page.click('[data-pin="milestones"]');
  await page.click('[data-pin="epics"]');
  expect(await pressed(page, 'milestones')).toBe('true');
  expect(await pressed(page, 'epics')).toBe('true');
  await scrollTo(page, 700);
  const tops = await groups(page);
  expect(tops).toHaveLength(3);
  expect(tops[0]).toBe(0);
  const heights = await page.$$eval('#board .stick', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(tops[1]).toBe(heights[0]);
  expect(tops[2]).toBe(heights[0] + heights[1]);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--stick-h').trim()))
    .toBe(heights.reduce((a, b) => a + b, 0) + 'px');
});

test('Epics alone stick directly under the PI row', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="epics"]');
  await scrollTo(page, 700);
  const tops = await groups(page);
  expect(tops).toHaveLength(2);
  const head = await page.$eval('#board .stick', (e) => Math.round(e.getBoundingClientRect().height));
  expect(tops[1]).toBe(head);
  expect(await pressed(page, 'milestones')).toBe('false');
});

test('pinned rows hide what scrolls under them, in every theme', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="milestones"]');
  for (const theme of ['light', 'dark', 'terminal', 'atomic']) {
    await page.selectOption('#theme-select', theme);
    const alpha = await page.$$eval('#board .stick', (els) => els.map((e) => getComputedStyle(e).backgroundColor));
    for (const c of alpha) expect(c, theme).not.toMatch(/rgba\(.*, 0\)|transparent/);
  }
});

test('the connector lines pass under the pinned rows, not over them', async ({ page }) => {
  await open(page);
  const z = await page.evaluate(() => ({
    overlay: +getComputedStyle(document.querySelector('#board .overlay')).zIndex,
    sticky: [...document.querySelectorAll('#board .stick')].map((e) => +getComputedStyle(e).zIndex)
  }));
  await page.click('[data-pin="milestones"]');
  await page.click('[data-pin="epics"]');
  const all = await page.$$eval('#board .stick', (els) => els.map((e) => +getComputedStyle(e).zIndex));
  for (const s of [...z.sticky, ...all]) expect(s).toBeGreaterThan(z.overlay);
  expect([...all]).toEqual([...all].sort((a, b) => b - a)); // higher rows are above lower ones
});

test('a short window lets Epics go first, then Milestones; a taller one brings them back', async ({ page }) => {
  await open(page, 900);
  await page.click('[data-pin="milestones"]');
  await page.click('[data-pin="epics"]');
  await scrollTo(page, 700);
  expect(await groups(page)).toHaveLength(3);                        // 296px of 900: fits

  await page.setViewportSize({ width: 1300, height: 560 });         // limit 252: header + Milestones (214) fits, all (296) does not
  await expect.poll(() => groups(page).then((g) => g.length)).toBe(2);
  expect(await pressed(page, 'epics')).toBe('true');                 // still wanted ...
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).toContain('short'); // ... and it says it is not kept
  expect(await page.getAttribute('[data-pin="epics"]', 'title')).toContain('too short');

  await page.setViewportSize({ width: 1300, height: 400 });         // limit 180: only the header and PI rows (136)
  await expect.poll(() => groups(page).then((g) => g.length)).toBe(1);
  expect(await pressed(page, 'milestones')).toBe('true');

  await page.setViewportSize({ width: 1300, height: 900 });
  await expect.poll(() => groups(page).then((g) => g.length)).toBe(3);
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).not.toContain('short');
});

test('the choice is kept for the browser, is not part of the roadmap, and survives a reload', async ({ page }) => {
  await open(page);
  expect(await page.evaluate((k) => localStorage.getItem(k), PINS_KEY)).toBeNull(); // nothing saved until a choice is made
  await page.click('[data-pin="epics"]');
  expect(await page.evaluate((k) => localStorage.getItem(k), PINS_KEY)).toBe('{"milestones":false,"epics":true}');
  await page.focus('[data-kind="feature"][data-id="F1"]');
  await page.keyboard.press('ArrowRight'); // a real edit, so the page saves the roadmap too
  await page.waitForTimeout(600);
  const saved = await page.evaluate((k) => localStorage.getItem(k), DATA_KEY);
  expect(saved).not.toBeNull();
  expect(saved.toLowerCase()).not.toContain('pin');
  await page.reload();
  expect(await pressed(page, 'epics')).toBe('true');
  expect(await pressed(page, 'milestones')).toBe('false');
  await page.click('[data-pin="epics"]');                              // unpin again
  expect(await page.evaluate((k) => localStorage.getItem(k), PINS_KEY)).toBe('{"milestones":false,"epics":false}');
});

test('Export does not carry the choice', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="milestones"]');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  const text = require('fs').readFileSync(await download.path(), 'utf8');
  expect(text.toLowerCase()).not.toContain('pin');
});

test('an unreadable saved choice means nothing is pinned, and does not break the page', async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, '{"milestones": "yes", oops'), PINS_KEY);
  await open(page);
  expect(await pressed(page, 'milestones')).toBe('false');
  expect(await pressed(page, 'epics')).toBe('false');
  expect(await page.locator('#board .bar').count()).toBeGreaterThan(0);
});

test('the pin button works from the keyboard and keeps the focus after the board is redrawn', async ({ page }) => {
  await open(page);
  await page.focus('[data-pin="epics"]');
  await page.keyboard.press('Enter');
  expect(await pressed(page, 'epics')).toBe('true');
  expect(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-pin'))).toBe('epics');
  await page.keyboard.press('Space');
  expect(await pressed(page, 'epics')).toBe('false');
});

test('an item the browser scrolls into view is not left hidden under the pinned rows', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="milestones"]');
  // the page keeps room for the pinned rows (scroll-padding-top = their height), so an item scrolled up into view
  // by the nearest edge, which is what Tab and Shift+Tab ask for, stops just under them instead of behind them
  const stick = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick-h')));
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))).toBeGreaterThanOrEqual(stick);
  await scrollTo(page, 1200);                       // the features are now above the window
  const gap = await page.evaluate(() => {
    const bar = document.querySelector('[data-kind="feature"][data-id="F1"]');
    bar.scrollIntoView({ block: 'nearest' });
    const stickBottom = [...document.querySelectorAll('#board .stick')].reduce((n, e) => Math.max(n, e.getBoundingClientRect().bottom), 0);
    return bar.getBoundingClientRect().top - stickBottom;
  });
  expect(gap).toBeGreaterThanOrEqual(0);
});

test('a milestone in the pinned Milestones row can still be dragged, as one undo step', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="milestones"]');
  await scrollTo(page, 600);
  const ms = page.locator('#board .ms').first();
  await expect(ms.locator('b.d')).toBeVisible(); // the milestone itself has no width; its diamond is what shows
  const id = await ms.getAttribute('data-id');
  const leftBefore = await ms.evaluate((e) => e.style.left);
  const box = await ms.locator('b.d').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeLessThan(300); // it is in the pinned stack at the top of the window, not scrolled away
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const moved = page.locator(`#board .ms[data-id="${id}"]`);
  expect(await moved.evaluate((e) => e.style.left)).not.toBe(leftBefore);
  await page.keyboard.press('Control+z');
  expect(await page.locator(`#board .ms[data-id="${id}"]`).evaluate((e) => e.style.left)).toBe(leftBefore);
});

test('an epic in the pinned Epics row can still be highlighted and edited', async ({ page }) => {
  await open(page);
  await page.click('[data-pin="epics"]');
  await scrollTo(page, 600);
  const epic = page.locator('#board .bar[data-kind="epic"]').first();
  await epic.click();
  await expect(page.locator('#board .hl').first()).toBeVisible();
  await epic.dblclick();
  await expect(page.locator('#item-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#item-dialog')).toBeHidden();
});

test('the lowest pinned group gets a stronger bottom edge once the page has scrolled', async ({ page }) => {
  await open(page);
  const shadow = () => page.$eval('#board .stick.last', (e) => getComputedStyle(e).boxShadow);
  expect(await shadow()).toBe('none');
  await scrollTo(page, 400);
  await expect.poll(shadow).not.toBe('none');
  await scrollTo(page, 0);
  await expect.poll(shadow).toBe('none');
});
