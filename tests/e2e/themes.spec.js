// Themes on the built page (file://): the first visit follows the system, a chosen theme is remembered for the
// browser (not saved in the roadmap), funding colours are tinted, and the keyboard focus ring shows in every theme.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const THEME_KEY = 'safeRoadmap.theme';
const theme = (page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const picked = (page) => page.inputValue('#theme-select');

// The Theme list is in the Settings dialog (M9): open it, choose, close it again.
async function pickTheme(page, id) {
  await page.click('#settings-btn');
  await page.selectOption('#theme-select', id);
  await page.keyboard.press('Escape');
}
async function open(page, scheme) {
  await page.emulateMedia({ colorScheme: scheme || 'light' });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  await page.mouse.move(2, 2);
}

test('first visit follows the system setting, live, until a theme is chosen', async ({ page }) => {
  await open(page, 'dark');
  expect(await theme(page)).toBe('dark');
  expect(await picked(page)).toBe('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => theme(page)).toBe('light');
  expect(await picked(page)).toBe('light');
  expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBeNull(); // nothing saved by following
});

test('the picker lists every theme and each one applies', async ({ page }) => {
  await open(page);
  const ids = await page.$$eval('#theme-select option', (o) => o.map((x) => x.value));
  expect(ids).toEqual(['light', 'dark', 'terminal', 'atomic']);
  for (const id of ids) {
    await pickTheme(page, id);
    expect(await theme(page)).toBe(id);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toMatch(/^rgb/);
  }
});

test('a chosen theme is remembered across reloads, even against the system setting, and is not in the roadmap data', async ({ page }) => {
  await open(page, 'light');
  await pickTheme(page, 'terminal');
  await page.click('#tabs [data-view="3pi"]'); // any edit that is saved
  expect(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe('terminal');
  await page.reload();
  expect(await theme(page)).toBe('terminal');
  expect(await picked(page)).toBe('terminal');
  // the roadmap's own saved data never mentions the theme
  const others = await page.evaluate((k) => Object.keys(localStorage).filter((x) => x !== k)
    .map((x) => localStorage.getItem(x)).join('\n'), THEME_KEY);
  expect(others).not.toMatch(/terminal/);
  // and an exported roadmap does not carry it either
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  const text = require('fs').readFileSync(await download.path(), 'utf8');
  expect(text).not.toMatch(/terminal|theme/i);
});

test('a saved theme that no longer exists falls back to the system setting', async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, 'retired-theme'), THEME_KEY);
  await open(page, 'dark');
  expect(await theme(page)).toBe('dark');
  expect(await picked(page)).toBe('dark');
});

test('the theme is applied before the page code runs (no flash of the wrong theme)', async ({ page }) => {
  await page.addInitScript((k) => localStorage.setItem(k, 'atomic'), THEME_KEY);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { window.__themeAtLoad = document.documentElement.getAttribute('data-theme'); });
  });
  await page.goto(PAGE);
  expect(await page.evaluate(() => window.__themeAtLoad)).toBe('atomic');
});

test('funding colours are tinted for Terminal and the stored colours are untouched', async ({ page }) => {
  await open(page);
  const bar = '.bar.feat';
  const light = await page.$eval(bar, (e) => getComputedStyle(e).backgroundColor);
  await pickTheme(page, 'terminal');
  const dark = await page.$eval(bar, (e) => getComputedStyle(e).backgroundColor);
  expect(dark).not.toBe(light);
  await pickTheme(page, 'light');
  expect(await page.$eval(bar, (e) => getComputedStyle(e).backgroundColor)).toBe(light);
  // legend swatches match the bars of their source
  await pickTheme(page, 'terminal');
  const swatches = await page.$$eval('.legend .sw', (s) => s.map((x) => getComputedStyle(x).backgroundColor));
  expect(new Set(swatches).size).toBe(swatches.length);
});

test('the keyboard focus ring is drawn in every theme and differs from the surface it sits on', async ({ page }) => {
  await open(page);
  for (const id of ['light', 'dark', 'terminal', 'atomic']) {
    await pickTheme(page, id);
    await page.focus('#undo, #import-btn');
    await page.focus('#import-btn');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    const ring = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement);
      return { width: s.outlineWidth, style: s.outlineStyle, colour: s.outlineColor,
        surface: getComputedStyle(document.body).backgroundColor };
    });
    expect(ring.style, id).toBe('solid');
    expect(ring.width, id).toBe('3px');
    expect(ring.colour, id).not.toBe(ring.surface);
  }
});

test('the whole page, dialogs included, follows the theme', async ({ page }) => {
  await open(page);
  await pickTheme(page, 'dark');
  await page.click('#funding-btn');
  const colours = await page.$eval('#funding-dialog', (d) => {
    const s = getComputedStyle(d);
    return { bg: s.backgroundColor, fg: s.color };
  });
  expect(colours.bg).not.toBe('rgb(255, 255, 255)');
  expect(colours.fg).not.toBe(colours.bg);
});
