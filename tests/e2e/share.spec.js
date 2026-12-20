// Title editing, New empty, Save as HTML and Reset to built-in data on the built page (file://).
// Each test gets a fresh browser context; pages opened inside one test share its storage, like one browser profile.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const KEY = 'safeRoadmap.v1';
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;

async function open(page, url) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(url || PAGE);
}
const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), key);
async function rename(page, id, name) {
  await page.locator(item('feature', id)).first().dblclick();
  await expect(page.locator('#item-dialog')).toBeVisible();
  await page.fill('#f-name', name);
  await page.click('#f-save');
  await expect(page.locator('#item-dialog')).toBeHidden();
}
async function setTitle(page, text) {
  await page.click('#roadmap-title');
  await page.fill('#title-input', text);
  await page.keyboard.press('Enter');
}
// Saves a copy of the page and returns its file:// address.
async function saveCopy(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save-html-btn')]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-copy-'));
  const file = path.join(dir, download.suggestedFilename());
  await download.saveAs(file);
  return { url: pathToFileURL(file).href, name: download.suggestedFilename(), file };
}

test.describe('title', () => {
  test('click to edit; Enter keeps it, as one undo step, saved and used as the tab title', async ({ page }) => {
    await open(page);
    await setTitle(page, 'Payments programme');
    await expect(page.locator('#roadmap-title')).toHaveText('Payments programme');
    await expect(page).toHaveTitle('Payments programme');
    await expect(page.locator('#title-input')).toBeHidden();
    await expect.poll(async () => (await stored(page, KEY)) || '').toContain('Payments programme');
    await page.click('#undo');
    await expect(page.locator('#roadmap-title')).toHaveText('SAFe Roadmap');
  });

  test('Escape reverts and a blank title is ignored', async ({ page }) => {
    await open(page);
    await page.click('#roadmap-title');
    await page.fill('#title-input', 'Not kept');
    await page.keyboard.press('Escape');
    await expect(page.locator('#roadmap-title')).toHaveText('SAFe Roadmap');
    await setTitle(page, '   ');
    await expect(page.locator('#roadmap-title')).toHaveText('SAFe Roadmap');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('a title that is too long is refused with a message', async ({ page }) => {
    await open(page);
    await page.click('#roadmap-title');
    await page.evaluate(() => { document.getElementById('title-input').removeAttribute('maxlength'); });
    await page.fill('#title-input', 'x'.repeat(121));
    await page.keyboard.press('Enter');
    await expect(page.locator('#notice')).toContainText('too long');
    await expect(page.locator('#roadmap-title')).toHaveText('SAFe Roadmap');
  });

  test('HTML in a title is shown as text', async ({ page }) => {
    await open(page);
    await setTitle(page, '<b>bold</b> & co');
    await expect(page.locator('#roadmap-title')).toHaveText('<b>bold</b> & co');
    await expect(page.locator('header b')).toHaveCount(0);
  });
});

test.describe('New empty', () => {
  test('asks first; Cancel changes nothing', async ({ page }) => {
    await open(page);
    await page.click('#new-btn');
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await expect(page.locator('#confirm-cancel')).toBeFocused();
    await page.click('#confirm-cancel');
    await expect(page.locator(item('epic', 'EP1')).first()).toBeVisible();
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('confirming gives a blank roadmap in one undo step, saved; the sample note goes', async ({ page }) => {
    await open(page);
    await page.click('#banner [data-act="new-empty"]'); // the button in the sample note asks too
    await page.click('#confirm-ok');
    await expect(page.locator(item('epic', 'EP1'))).toHaveCount(0);
    await expect(page.locator('#banner')).toBeHidden();
    await expect.poll(async () => JSON.parse((await stored(page, KEY)) || '{"epics":[1]}').epics.length).toBe(0);
    await page.click('#undo');
    await expect(page.locator(item('epic', 'EP1')).first()).toBeVisible();
  });

  test('the delete confirmation still says Delete after New empty has used the same dialog', async ({ page }) => {
    await open(page);
    await page.click('#new-btn');
    await page.click('#confirm-ok');
    await page.click('#undo');
    await page.locator(item('feature', 'F1')).first().focus();
    await page.keyboard.press('Delete');
    await expect(page.locator('#confirm-ok')).toHaveText('Delete');
    await page.click('#confirm-cancel');
  });
});

test.describe('Save as HTML', () => {
  test('the released page has no Reset button', async ({ page }) => {
    await open(page);
    await expect(page.locator('#reset-btn')).toBeHidden();
  });

  test('a copy opens with the roadmap built in, under its own storage key, and is named after the title', async ({ page }) => {
    await open(page);
    await setTitle(page, 'Shared plan');
    await rename(page, 'F1', 'Edited before sharing');
    await expect.poll(async () => (await stored(page, KEY)) || '').toContain('Edited before sharing');
    const copy = await saveCopy(page);
    expect(copy.name).toMatch(/^shared-plan-\d{4}-\d{2}-\d{2}\.html$/);

    const other = await page.context().newPage();
    await open(other, copy.url);
    await expect(other.locator('#roadmap-title')).toHaveText('Shared plan');
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Edited before sharing');
    await expect(other.locator('#banner')).toBeHidden(); // built-in data is not "sample data"
    await expect(other.locator('#reset-btn')).toBeVisible();
    expect(await stored(other, KEY + '.view')).toBeNull();
    await other.close();
  });

  test('saved data of the original does not leak into a copy, and the copy keeps its own edits', async ({ page }) => {
    await open(page);
    await rename(page, 'F1', 'Shared version');
    const copy = await saveCopy(page);
    await rename(page, 'F1', 'Later private edit');
    await expect.poll(async () => (await stored(page, KEY)) || '').toContain('Later private edit');

    const other = await page.context().newPage();
    await open(other, copy.url);
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Shared version');
    await rename(other, 'F1', 'Copy edit');
    await expect.poll(async () => await other.evaluate(() => Object.keys(window.localStorage).filter((k) => /^safeRoadmap\.v1:/.test(k) && !/\.(view|broken)$/.test(k)).length)).toBe(1);
    await other.reload();
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Copy edit');
    await page.reload();
    await expect(page.locator(item('feature', 'F1')).first()).toContainText('Later private edit');
    await other.close();
  });

  test('two copies of one roadmap get different keys', async ({ page }) => {
    await open(page);
    const a = await saveCopy(page);
    const b = await saveCopy(page);
    const idOf = (file) => fs.readFileSync(file, 'utf8').match(/id="embedded-data" data-file-id="([a-z0-9]+)"/)[1];
    expect(idOf(a.file)).not.toBe(idOf(b.file));
  });

  test('a copy made from a copy has one data block and the newest roadmap', async ({ page }) => {
    await open(page);
    await setTitle(page, 'First');
    const first = await saveCopy(page);
    const other = await page.context().newPage();
    await open(other, first.url);
    await setTitle(other, 'Second');
    const second = await saveCopy(other);
    const text = fs.readFileSync(second.file, 'utf8');
    expect(text.split('<script type="application/json" id="embedded-data"').length - 1).toBe(1);
    const third = await page.context().newPage();
    await open(third, second.url);
    await expect(third.locator('#roadmap-title')).toHaveText('Second');
  });

  test('hostile text in the roadmap cannot break the saved page', async ({ page }) => {
    await open(page);
    await setTitle(page, '</script><script>window.__hacked=1</script>');
    await rename(page, 'F1', '</script><img src=x onerror="window.__hacked=1">');
    const copy = await saveCopy(page);
    const other = await page.context().newPage();
    await open(other, copy.url);
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('</script>');
    expect(await other.evaluate(() => window.__hacked)).toBeUndefined();
    await expect(other.locator('#roadmap-title')).toHaveText('</script><script>window.__hacked=1</script>');
  });
});

test.describe('Reset to built-in data', () => {
  test('asks first, then returns to the built-in roadmap as one undo step', async ({ page }) => {
    await open(page);
    await rename(page, 'F1', 'Built-in name');
    const copy = await saveCopy(page);
    const other = await page.context().newPage();
    await open(other, copy.url);
    await rename(other, 'F1', 'My later edit');
    await other.reload();
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('My later edit'); // saved data wins
    await other.click('#reset-btn');
    await expect(other.locator('#confirm-dialog')).toBeVisible();
    await other.click('#confirm-cancel');
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('My later edit');
    await other.click('#reset-btn');
    await other.click('#confirm-ok');
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Built-in name');
    await other.click('#undo');
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('My later edit');
    await other.click('#redo');
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Built-in name');
    await expect.poll(async () => (await other.evaluate(() => JSON.stringify(window.localStorage)))).not.toContain('My later edit');
    await other.reload();
    await expect(other.locator(item('feature', 'F1')).first()).toContainText('Built-in name');
  });
});
