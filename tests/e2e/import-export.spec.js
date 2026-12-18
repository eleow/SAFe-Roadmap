// Export and import on the built page (file://): download, round trip, bad files, cancel, undo.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const dialog = '#import-dialog';

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
}
function tempFile(name, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-roadmap-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
}
async function exportText(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  const file = await download.path();
  return { name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8') };
}

test.describe('export and import', () => {
  test('Export downloads a dated JSON file named after the title', async ({ page }) => {
    await open(page);
    const { name, text } = await exportText(page);
    expect(name).toMatch(/^[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(text);
    expect(data.version).toBeGreaterThan(0);
    expect(data.pis.length).toBeGreaterThan(0);
  });

  test('a good file shows its summary; Cancel changes nothing', async ({ page }) => {
    await open(page);
    const { text } = await exportText(page);
    const data = JSON.parse(text);
    data.title = 'Imported plan';
    await page.setInputFiles('#import-file', tempFile('plan.json', JSON.stringify(data)));
    await expect(page.locator(dialog)).toBeVisible();
    await expect(page.locator('#imp-title')).toHaveText('Import this roadmap?');
    await expect(page.locator(dialog)).toContainText('Imported plan');
    await expect(page.locator(dialog)).toContainText('replaces the roadmap');
    await expect(page.locator('#imp-cancel')).toBeFocused();
    await page.click('#imp-cancel');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#roadmap-title')).not.toHaveText('Imported plan');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('confirming replaces the roadmap as one undo step', async ({ page }) => {
    await open(page);
    const before = await page.locator('#roadmap-title').textContent();
    const { text } = await exportText(page);
    const data = JSON.parse(text);
    data.title = 'Imported plan';
    await page.setInputFiles('#import-file', tempFile('plan.json', JSON.stringify(data)));
    await page.click('#imp-ok');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#roadmap-title')).toHaveText('Imported plan');
    await page.click('#undo');
    await expect(page.locator('#roadmap-title')).toHaveText(before);
  });

  test('export then import gives the same roadmap back', async ({ page }) => {
    await open(page);
    const first = await exportText(page);
    await page.setInputFiles('#import-file', tempFile('again.json', first.text));
    await page.click('#imp-ok');
    const second = await exportText(page);
    expect(JSON.parse(second.text)).toEqual(JSON.parse(first.text));
  });

  test('a file that is not JSON, or not a roadmap, is refused with reasons and nothing changes', async ({ page }) => {
    await open(page);
    await page.setInputFiles('#import-file', tempFile('bad.json', 'this is not json'));
    await expect(page.locator('#imp-title')).toHaveText('This file cannot be imported');
    await expect(page.locator(dialog)).toContainText('not valid JSON');
    await expect(page.locator('#imp-ok')).toHaveCount(0);
    await page.click('#imp-close');
    await expect(page.locator(dialog)).toBeHidden();
    await page.setInputFiles('#import-file', tempFile('wrong.json', '{"version": 99}'));
    await expect(page.locator(dialog)).toContainText('Unsupported or missing');
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('a roadmap with many problems lists at most 10', async ({ page }) => {
    await open(page);
    const { text } = await exportText(page);
    const data = JSON.parse(text);
    data.epics.forEach((e) => { e.start = 'nonsense'; });
    data.features.forEach((f) => { f.start = 'nonsense'; });
    await page.setInputFiles('#import-file', tempFile('many.json', JSON.stringify(data)));
    await expect(page.locator('#imp-title')).toHaveText('This file cannot be imported');
    expect(await page.locator(`${dialog} ul.errs li`).count()).toBeLessThanOrEqual(10);
  });

  test('importing the same file twice in a row works', async ({ page }) => {
    await open(page);
    const file = tempFile('twice.json', (await exportText(page)).text);
    await page.setInputFiles('#import-file', file);
    await page.click('#imp-cancel');
    await page.setInputFiles('#import-file', file);
    await expect(page.locator(dialog)).toBeVisible();
  });
});
