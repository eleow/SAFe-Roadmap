// The funding sources dialog on the built page (file://): add, rename, recolour, remove, blocked removal, errors, undo.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const dialog = '#funding-dialog';

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  await page.click('#funding-btn');
  await expect(page.locator(dialog)).toBeVisible();
}

test.describe('funding sources dialog', () => {
  test('a source that is in use cannot be removed, and says why', async ({ page }) => {
    await open(page);
    const disabled = page.locator('#funding-form button[id^="fs-del-"]:disabled');
    expect(await disabled.count()).toBeGreaterThan(0);
    await expect(page.locator('#funding-form [id^="fs-use-"]').first()).toContainText('Used by ');
  });

  test('add a source, save: one undo step, and the legend shows the new name', async ({ page }) => {
    await open(page);
    const before = await page.locator('#funding-form [id^="fs-name-"]').count();
    await page.click('#fs-add');
    await expect(page.locator('#funding-form [id^="fs-name-"]')).toHaveCount(before + 1);
    await expect(page.locator(`#fs-name-${before}`)).toBeFocused();
    await page.fill(`#fs-name-${before}`, 'Zebra funding');
    await page.click('#fs-save');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#legend')).toContainText('Zebra funding');
    await expect(page.locator('#undo')).toBeEnabled();
    await page.click('#undo');
    await expect(page.locator('#legend')).not.toContainText('Zebra funding');
  });

  test('Cancel and Escape change nothing; Save with no change adds no undo step', async ({ page }) => {
    await open(page);
    await page.fill('#fs-name-0', 'Not kept');
    await page.click('#fs-cancel');
    await expect(page.locator(dialog)).toBeHidden();
    await page.click('#funding-btn');
    await page.fill('#fs-name-0', 'Not kept either');
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#legend')).not.toContainText('Not kept');
    await page.click('#funding-btn');
    await page.click('#fs-save');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('empty and duplicate names are reported and block saving', async ({ page }) => {
    await open(page);
    await page.click('#fs-add');
    const last = (await page.locator('#funding-form [id^="fs-name-"]').count()) - 1;
    await page.click('#fs-save');
    await expect(page.locator('#fs-errs')).toContainText('needs a name');
    await expect(page.locator(dialog)).toBeVisible();
    const first = await page.inputValue('#fs-name-0');
    await page.fill(`#fs-name-${last}`, first.toUpperCase());
    await page.click('#fs-save');
    await expect(page.locator('#fs-errs')).toContainText('Two funding sources are called');
    await expect(page.locator(dialog)).toBeVisible();
  });

  test('a newly added source can be removed again before saving', async ({ page }) => {
    await open(page);
    const before = await page.locator('#funding-form [id^="fs-name-"]').count();
    await page.click('#fs-add');
    await page.click(`#fs-del-${before}`);
    await expect(page.locator('#funding-form [id^="fs-name-"]')).toHaveCount(before);
  });

  test('rename keeps what was typed in other rows when rows are added', async ({ page }) => {
    await open(page);
    await page.fill('#fs-name-0', 'Typed first');
    await page.click('#fs-add');
    await expect(page.locator('#fs-name-0')).toHaveValue('Typed first');
  });
});
