// The Settings dialog (M9) on the built page (file://): opened by the gear; Theme, gap between feature lanes,
// pinned rows limit and length of a new feature or enabler; every change applies at once, is kept per browser and
// survives a reload; none of it reaches the roadmap, its export or a Save as HTML copy. Rules: requirements.md
// "User settings".
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const SETTINGS_KEY = 'safeRoadmap.settings';
const THEME_KEY = 'safeRoadmap.theme';

async function open(page, height = 900) {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1300, height });
  await page.goto(PAGE);
  await page.mouse.move(2, 2);
}
const openSettings = (page) => page.click('#settings-btn');
const closeSettings = (page) => page.keyboard.press('Escape');
// moves a slider the way a person does: the value changes and "input" fires
async function slide(page, id, value) {
  await page.$eval('#' + id, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
}
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), SETTINGS_KEY);
const featureRowHeight = (page) => page.$eval('#board .feat-track', (t) => t.parentNode.getBoundingClientRect().height);
// [top of the triangle, bottom of the triangle, top of the highest bar in its lane] in px, for one need-by marker
const markerAndBar = (page, id) => page.evaluate((fid) => {
  const nb = document.querySelector('#board [data-nb="' + fid + '"]');
  const lane = nb.getAttribute('data-lane');
  const bars = [...document.querySelectorAll('#board .bar.feat[data-lane="' + lane + '"]')];
  const r = nb.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, barTop: Math.min(...bars.map((b) => b.getBoundingClientRect().top)) };
}, id);

test('the gear opens Settings at the top right with the focus on Theme; Escape closes it and the focus goes back', async ({ page }) => {
  await open(page);
  expect(await page.$('#theme-wrap')).toBeNull();                       // the Theme list left the header
  expect(await page.getAttribute('#settings-btn', 'aria-label')).toBe('Settings');
  expect(await page.$eval('#settings-btn svg', (s) => s.getAttribute('aria-hidden'))).toBe('true');
  await page.focus('#settings-btn');
  await page.keyboard.press('Enter');
  await expect(page.locator('#settings-dialog')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement.id)).toBe('theme-select');
  const box = await page.locator('#settings-dialog').boundingBox();
  expect(box.x + box.width).toBeGreaterThan(1300 - 40);                // right edge near the window's
  expect(box.y).toBeLessThan(80);                                      // near the top, under the gear
  await closeSettings(page);
  await expect(page.locator('#settings-dialog')).toBeHidden();
  expect(await page.evaluate(() => document.activeElement.id)).toBe('settings-btn');
});

test('the defaults: no gap (0 px), 70% pin limit and 2 sprints; nothing is saved until something changes', async ({ page }) => {
  await open(page);
  await openSettings(page);
  expect(await page.inputValue('#set-gap')).toBe('0');
  expect(await page.textContent('#set-gap-out')).toBe('0 px');
  expect(await page.inputValue('#set-pin')).toBe('70');
  expect(await page.textContent('#set-pin-out')).toBe('70%');
  expect(await page.inputValue('#set-len')).toBe('2sprints');
  expect(await saved(page)).toBeNull();
});

test('the gap applies at once, is saved, and survives a reload', async ({ page }) => {
  await open(page);
  const before = await featureRowHeight(page);
  await openSettings(page);
  await slide(page, 'set-gap', 18);
  expect(await page.textContent('#set-gap-out')).toBe('18 px');
  const after = await featureRowHeight(page);
  expect(after).toBeGreaterThan(before + 30);                          // every lane gained 18 px (less the 5 px lift)
  expect(await saved(page)).toEqual({ featureGap: 18, pinnedMaxPercent: 70, newFeatureLength: '2sprints' });
  await page.reload();
  expect(await featureRowHeight(page)).toBe(after);
  await openSettings(page);
  expect(await page.inputValue('#set-gap')).toBe('18');
});

test('need-by marker: tip on the bar edge from 10 px; in a smaller gap it overlaps the edge by at most half', async ({ page }) => {
  await open(page);
  await page.click('#tabs [data-view="3pi"]');
  await openSettings(page);
  for (const gap of [18, 10, 6, 2, 0]) {
    await slide(page, 'set-gap', gap);
    const m = await markerAndBar(page, 'F5');                          // F5 is LATE and has a need-by date over its own bar
    const into = m.bottom - m.barTop;
    if (gap >= 10) expect(Math.abs(into), gap + ' px').toBeLessThan(1);
    else { expect(into, gap + ' px').toBeGreaterThan(0); expect(into, gap + ' px').toBeLessThanOrEqual(5.5); }
  }
  // the first lane's markers are never cut off at the top of the row
  const clipped = await page.$$eval('#board .feat-track .nb', (els) => els.filter((e) => e.offsetTop < 0).length);
  expect(clipped).toBe(0);
});

test('at gap 0 a bar under a need-by marker can still be double-clicked and dragged', async ({ page }) => {
  await open(page);
  await page.click('#tabs [data-view="3pi"]');
  await openSettings(page);
  await slide(page, 'set-gap', 0);
  await closeSettings(page);
  // a point inside a need-by triangle that is over a bar: the bar, not the triangle, is under the pointer
  const hit = await page.evaluate(() => {
    for (const nb of document.querySelectorAll('#board .feat-track .nb')) {
      const r = nb.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.bottom - 2;
      const el = document.elementFromPoint(x, y);
      const bar = el && el.closest('.bar.feat');
      const br = bar && bar.getBoundingClientRect();
      // well inside the bar, away from the resize handles at its ends
      if (bar && x > br.left + 20 && x < br.right - 20) return { x, y, id: bar.getAttribute('data-id'), isMarker: el.classList.contains('nb') };
    }
    return null;
  });
  expect(hit).not.toBeNull();
  expect(hit.isMarker).toBe(false);
  await page.mouse.dblclick(hit.x, hit.y);
  await expect(page.locator('#item-dialog')).toBeVisible();
  expect(await page.inputValue('#f-id')).toBe(hit.id);
  await page.keyboard.press('Escape');
  // and dragged from the same point (to the left: F5 already reaches the end of its PI)
  const startBefore = await page.$eval(`[data-kind="feature"][data-id="${hit.id}"]`, (e) => e.getBoundingClientRect().left);
  await page.mouse.move(hit.x, hit.y);
  await page.mouse.down();
  await page.mouse.move(hit.x - 60, hit.y, { steps: 5 });
  await page.mouse.up();
  const startAfter = await page.$eval(`[data-kind="feature"][data-id="${hit.id}"]`, (e) => e.getBoundingClientRect().left);
  expect(startAfter).toBeLessThan(startBefore - 20);
});

test('at gap 0 the need-by connector still starts at the top of the marker', async ({ page }) => {
  await open(page);                                                    // Single PI view: F7 needs Beta launch by 22 Jan
  await openSettings(page);
  await slide(page, 'set-gap', 0);
  await closeSettings(page);
  const b = await page.locator('[data-kind="feature"][data-id="F7"]').boundingBox();
  await page.mouse.move(b.x + 6, b.y + b.height / 2);
  const gap = await page.evaluate(() => {
    const p = document.querySelector('#board .overlay path.connector');
    if (!p) return null;
    const ov = document.querySelector('#board .overlay').getBoundingClientRect();
    const s = p.getPointAtLength(0);
    const nb = document.querySelector('#board [data-nb="F7"]').getBoundingClientRect();
    return Math.hypot(ov.left + s.x - (nb.left + nb.width / 2), ov.top + s.y - nb.top);
  });
  expect(gap).not.toBeNull();
  expect(gap).toBeLessThan(2);
});

test('the pinned rows limit applies at once and survives a reload', async ({ page }) => {
  await open(page, 360);                                               // header + PI 136, + Milestones 214, + Epics 296 px
  await page.click('[data-pin="milestones"]');
  await page.click('[data-pin="epics"]');
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).toContain('short');   // 70% of 360 = 252: Epics let go
  await openSettings(page);
  await slide(page, 'set-pin', 30);                                    // 108: even Milestones go
  expect(await page.textContent('#set-pin-out')).toBe('30%');
  expect(await page.getAttribute('[data-pin="milestones"]', 'class')).toContain('short');
  await closeSettings(page);
  await page.setViewportSize({ width: 1300, height: 900 });            // 30% of 900 = 270: Milestones back, Epics not
  await expect.poll(() => page.getAttribute('[data-pin="milestones"]', 'class')).not.toContain('short');
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).toContain('short');
  await page.reload();
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).toContain('short');
  await openSettings(page);
  await slide(page, 'set-pin', 70);                                    // 630: everything fits
  expect(await page.getAttribute('[data-pin="epics"]', 'class')).not.toContain('short');
});

test('the length of a new feature or enabler follows the setting; epics still cover a whole PI', async ({ page }) => {
  await open(page);                                                    // Single PI view on PI 07: 1 Oct 2026 to 31 Jan 2027
  const ends = {};
  for (const len of ['1sprint', '2sprints', 'halfpi', '1pi']) {
    await openSettings(page);
    await page.selectOption('#set-len', len);
    await closeSettings(page);
    await page.click('[data-add="F"]');
    expect(await page.inputValue('#f-start')).toBe('2026-10-01');
    ends[len] = await page.inputValue('#f-end');
    await page.keyboard.press('Escape');
  }
  expect(ends).toEqual({ '1sprint': '2026-10-14', '2sprints': '2026-10-28', halfpi: '2026-11-11', '1pi': '2027-01-17' });
  await page.click('[data-add="T"]');
  expect(await page.inputValue('#f-end')).toBe('2027-01-17');          // enablers too
  await page.keyboard.press('Escape');
  await page.click('[data-add="epic"]');
  expect(await page.$eval('#f-end-pi', (s) => s.options[s.selectedIndex].textContent)).toContain('PI 07');   // the whole PI
  await page.keyboard.press('Escape');
  await page.reload();
  await page.click('[data-add="F"]');
  expect(await page.inputValue('#f-end')).toBe('2027-01-17');          // kept across a reload
});

test('bad saved settings fall back one by one and do not break the page', async ({ page }) => {
  // saved text is put in place, then the page is loaded again to read it (no init script: it would run on every reload)
  await open(page);
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ featureGap: 'wide', pinnedMaxPercent: 40, newFeatureLength: 'forever', extra: '<b>' })), SETTINGS_KEY);
  await page.reload();
  await openSettings(page);
  expect(await page.inputValue('#set-gap')).toBe('0');
  expect(await page.inputValue('#set-pin')).toBe('40');
  expect(await page.inputValue('#set-len')).toBe('2sprints');
  await page.evaluate((k) => localStorage.setItem(k, '{not json'), SETTINGS_KEY);
  await page.reload();
  await openSettings(page);
  expect(await page.inputValue('#set-pin')).toBe('70');
  await expect(page.locator('#board .bar.feat').first()).toBeVisible();
});

test('Restore defaults resets every setting and the theme goes back to following the system, live', async ({ page }) => {
  await open(page);
  await openSettings(page);
  await page.selectOption('#theme-select', 'terminal');
  await slide(page, 'set-gap', 3);
  await slide(page, 'set-pin', 40);
  await page.selectOption('#set-len', '1pi');
  expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe('terminal');
  await page.click('#set-reset');
  expect(await page.inputValue('#set-gap')).toBe('0');
  expect(await page.inputValue('#set-pin')).toBe('70');
  expect(await page.inputValue('#set-len')).toBe('2sprints');
  expect(await page.inputValue('#theme-select')).toBe('light');
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('light');
  expect(await page.evaluate(([a, b]) => [localStorage.getItem(a), localStorage.getItem(b)], [SETTINGS_KEY, THEME_KEY])).toEqual([null, null]);
  await page.emulateMedia({ colorScheme: 'dark' });                    // following the system again
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');
  expect(await page.inputValue('#theme-select')).toBe('dark');
});

test('everything works from the keyboard', async ({ page }) => {
  await open(page);
  await page.focus('#settings-btn');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('set-gap');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await page.textContent('#set-gap-out')).toBe('2 px');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('set-pin');
  await page.keyboard.press('ArrowLeft');
  expect(await page.textContent('#set-pin-out')).toBe('65%');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('set-len');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('set-close');
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineWidth);
  expect(ring).toBe('3px');
  await page.keyboard.press('Enter');
  await expect(page.locator('#settings-dialog')).toBeHidden();
  expect(await saved(page)).toEqual({ featureGap: 2, pinnedMaxPercent: 65, newFeatureLength: '2sprints' });
  // Ctrl+Z is not taken by the open dialog, and a setting is not an undo step
  await page.click('#tabs [data-view="3pi"]');
  await page.keyboard.press('Control+z');
  expect(await saved(page)).toEqual({ featureGap: 2, pinnedMaxPercent: 65, newFeatureLength: '2sprints' });
});

test('settings never reach the export or a Save as HTML copy', async ({ page }) => {
  await open(page);
  await openSettings(page);
  await slide(page, 'set-gap', 5);
  await page.selectOption('#set-len', 'halfpi');
  await closeSettings(page);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-'));
  const [exp] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  await exp.saveAs(path.join(dir, 'export.json'));
  const json = fs.readFileSync(path.join(dir, 'export.json'), 'utf8');
  const [copy] = await Promise.all([page.waitForEvent('download'), page.click('#save-html-btn')]);
  await copy.saveAs(path.join(dir, 'copy.html'));
  const html = fs.readFileSync(path.join(dir, 'copy.html'), 'utf8');
  for (const word of ['featureGap', 'pinnedMaxPercent', '"halfpi"']) {
    expect(json.includes(word), 'export ' + word).toBe(false);
  }
  const data = html.slice(html.indexOf('id="embedded-data"'), html.indexOf('</script>', html.indexOf('id="embedded-data"')));
  expect(data.includes('featureGap')).toBe(false);
  expect(data.includes('halfpi')).toBe(false);
});

test('printing keeps the gap and uses the Light theme', async ({ page }) => {
  await open(page);
  await openSettings(page);
  await page.selectOption('#theme-select', 'dark');
  await slide(page, 'set-gap', 2);
  await closeSettings(page);
  const screen = await featureRowHeight(page);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('light');
  expect(await featureRowHeight(page)).toBe(screen);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');
});
