// Auto-save, loading, broken saved data, blocked storage, two tabs and view settings on the built page (file://).
// Each Playwright test gets a fresh browser context, so storage starts empty; reloads and second pages within
// one test share that context's storage, which is how a real browser profile behaves.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const KEY = 'safeRoadmap.v1';
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
}
const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), key);
async function rename(page, id, name) {
  await page.locator(item('feature', id)).first().dblclick();
  await expect(page.locator('#item-dialog')).toBeVisible();
  await page.fill('#f-name', name);
  await page.click('#f-save');
  await expect(page.locator('#item-dialog')).toBeHidden();
}
// Waits for the 300 ms debounce: the stored roadmap contains the text.
async function waitSaved(page, text) {
  await expect.poll(async () => (await stored(page, KEY)) || '').toContain(text);
}

test.describe('auto-save and loading', () => {
  test('a first visit shows the sample note and saves nothing until something changes', async ({ page }) => {
    await open(page);
    await expect(page.locator('#banner')).toContainText('This is sample data');
    await page.waitForTimeout(600);
    expect(await stored(page, KEY)).toBeNull();
  });

  test('an edit is saved, survives a reload, and the sample note is gone', async ({ page }) => {
    await open(page);
    await rename(page, 'F1', 'Saved across reload');
    await waitSaved(page, 'Saved across reload');
    await page.reload();
    await expect(page.locator(item('feature', 'F1')).first()).toContainText('Saved across reload');
    await expect(page.locator('#banner')).toBeHidden();
    await expect(page.locator('#undo')).toBeDisabled(); // undo history is not kept across a reload
  });

  test('undo is saved too', async ({ page }) => {
    await open(page);
    await rename(page, 'F1', 'Temporary name');
    await waitSaved(page, 'Temporary name');
    await page.click('#undo');
    await expect.poll(async () => (await stored(page, KEY)) || '').not.toContain('Temporary name');
    await page.reload();
    await expect(page.locator(item('feature', 'F1')).first()).not.toContainText('Temporary name');
  });

  test('a keyboard nudge is saved', async ({ page }) => {
    await open(page);
    await page.locator(item('feature', 'F1')).first().focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await stored(page, KEY)) !== null).toBe(true);
    const saved = JSON.parse(await stored(page, KEY));
    expect(saved.features.find((f) => f.id === 'F1').start).not.toBe('2026-10-05');
  });

  test('the view, starting PI and product count are kept, apart from the roadmap', async ({ page }) => {
    await open(page);
    await page.click('#tabs [data-view="product"]');
    await page.selectOption('#pi-count', '4');
    await page.reload();
    await expect(page.locator('#tabs [data-view="product"]')).toHaveClass(/on/);
    await expect(page.locator('#pi-count')).toHaveValue('4');
    expect(await stored(page, KEY)).toBeNull(); // changing the view is not a change to the roadmap
    await page.click('#tabs [data-view="single"]');
    await page.selectOption('#start-pi', { index: 2 });
    await page.reload();
    await expect(page.locator('#tabs [data-view="single"]')).toHaveClass(/on/);
    await expect(page.locator('#start-pi')).toHaveValue('2');
  });

  test('view settings are not part of an export', async ({ page }) => {
    await open(page);
    await page.click('#tabs [data-view="3pi"]');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
    const text = fs.readFileSync(await download.path(), 'utf8');
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['epics', 'features', 'fundingSources', 'milestones', 'pis', 'title', 'version']);
  });

  test('an import is saved', async ({ page }) => {
    await open(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
    const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    data.title = 'Imported and kept';
    await page.setInputFiles('#import-file', { name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await page.click('#imp-ok');
    await waitSaved(page, 'Imported and kept');
    await page.reload();
    await expect(page.locator('#roadmap-title')).toHaveText('Imported and kept');
  });
});

test.describe('broken saved data', () => {
  test('is set aside and the sample shown with a warning; nothing overwrites it until the user edits', async ({ page }) => {
    await open(page);
    await page.evaluate((k) => window.localStorage.setItem(k, '{"version":1,"title":'), KEY);
    await page.reload();
    await expect(page.locator('#banner')).toContainText('could not be read');
    await expect(page.locator('#banner')).toContainText('not valid JSON');
    await expect(page.locator(item('epic', 'EP1')).first()).toBeVisible(); // the sample
    expect(await stored(page, KEY + '.broken')).toBe('{"version":1,"title":');
    expect(await stored(page, KEY)).toBe('{"version":1,"title":'); // untouched by simply opening the page
  });

  test('the unreadable copy can be downloaded', async ({ page }) => {
    await open(page);
    await page.evaluate((k) => window.localStorage.setItem(k, 'my precious text'), KEY);
    await page.reload();
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#banner [data-act="download-broken"]')]);
    expect(download.suggestedFilename()).toMatch(/^safe-roadmap-unreadable-\d{4}-\d{2}-\d{2}\.txt$/);
    expect(fs.readFileSync(await download.path(), 'utf8')).toBe('my precious text');
  });

  test('data from a newer version is treated as unreadable and kept', async ({ page }) => {
    await open(page);
    const future = JSON.stringify({ version: 2, title: 'From the future' });
    await page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [KEY, future]);
    await page.reload();
    await expect(page.locator('#banner')).toContainText('could not be read');
    expect(await stored(page, KEY + '.broken')).toBe(future);
  });

  test('Dismiss hides the note', async ({ page }) => {
    await open(page);
    await page.evaluate((k) => window.localStorage.setItem(k, 'junk'), KEY);
    await page.reload();
    await page.click('#banner [data-act="dismiss"]');
    await expect(page.locator('#banner')).toBeHidden();
  });
});

test.describe('storage that cannot be used', () => {
  test('a blocked storage shows the note, and the page still works', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    });
    await open(page);
    await expect(page.locator('#banner')).toContainText('not saving your work');
    await rename(page, 'F1', 'Works without saving');
    await expect(page.locator(item('feature', 'F1')).first()).toContainText('Works without saving');
  });

  test('a write that fails shows the note once and the edit stays on screen', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    });
    await rename(page, 'F1', 'Too big to save');
    await expect(page.locator('#banner')).toContainText('not saving your work');
    await rename(page, 'F7', 'Second edit');
    await expect(page.locator('#banner p[data-code="storage-off"]')).toHaveCount(1);
    await expect(page.locator(item('feature', 'F7')).first()).toContainText('Second edit');
  });
});

test.describe('two tabs', () => {
  test('a save in another tab stops saving here and offers Reload; nothing is overwritten', async ({ page, context }) => {
    await open(page);
    const other = await context.newPage();
    await open(other);
    await rename(other, 'F1', 'Changed in the other tab');
    await waitSaved(other, 'Changed in the other tab');
    await expect(page.locator('#banner')).toContainText('changed in another tab');
    await expect(page.locator('#banner [data-act="reload"]')).toBeVisible();
    await expect(page.locator('#banner p[data-code="other-tab"]')).toHaveCount(1);
    await expect(page.locator('#banner p[data-code="other-tab"] [data-act="dismiss"]')).toHaveCount(0);
    await rename(page, 'F7', 'Edit here after the warning');
    await page.waitForTimeout(600);
    expect(await stored(page, KEY)).not.toContain('Edit here after the warning');
    await page.click('#banner [data-act="reload"]');
    await expect(page.locator(item('feature', 'F1')).first()).toContainText('Changed in the other tab');
  });
});
