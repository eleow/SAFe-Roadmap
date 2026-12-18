// The PI dates dialog on the built page (file://): edit, add, remove, the "what would move" step, errors and undo.
// Sample data: PI 07 to PI 12; the 3-PI view shows PI 07 to PI 09.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const dialog = '#pi-dialog';

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  await page.click('#tabs [data-view="3pi"]');
  await page.click('#pi-btn');
  await expect(page.locator(dialog)).toBeVisible();
}
const rows = (page) => page.locator('#pi-form [id^="pi-name-"]');

test.describe('PI dates dialog', () => {
  test('opens with one row per PI and the first name focused', async ({ page }) => {
    await open(page);
    await expect(rows(page)).toHaveCount(6);
    await expect(page.locator('#pi-name-0')).toBeFocused();
    await expect(page.locator('#pi-name-0')).toHaveValue('PI 07');
  });

  test('renaming a PI moves nothing: it saves straight away as one undo step', async ({ page }) => {
    await open(page);
    await page.fill('#pi-name-0', 'Release train 07');
    await page.click('#pi-save');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#start-pi')).toContainText('Release train 07');
    await expect(page.locator('#undo')).toBeEnabled();
    await page.click('#undo');
    await expect(page.locator('#start-pi')).not.toContainText('Release train 07');
  });

  test('Save with no change, Cancel and Escape add no undo step', async ({ page }) => {
    await open(page);
    await page.click('#pi-save');
    await expect(page.locator(dialog)).toBeHidden();
    await page.click('#pi-btn');
    await page.fill('#pi-name-0', 'Not kept');
    await page.click('#pi-cancel');
    await page.click('#pi-btn');
    await page.fill('#pi-name-0', 'Not kept either');
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#start-pi')).not.toContainText('Not kept');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('Add proposes the next PI, with the next number and the same length', async ({ page }) => {
    await open(page);
    await page.click('#pi-add');
    await expect(rows(page)).toHaveCount(7);
    await expect(page.locator('#pi-name-6')).toHaveValue('PI 13');
    await expect(page.locator('#pi-start-6')).toHaveValue('2028-10-01');
    await expect(page.locator('#pi-name-6')).toBeFocused();
    await page.click('#pi-save');
    await expect(page.locator(dialog)).toBeHidden();
    // the 3-PI view's starting-PI picker only lists PIs a window can start at, so check in the dialog instead
    await page.click('#pi-btn');
    await expect(rows(page)).toHaveCount(7);
    await expect(page.locator('#pi-name-6')).toHaveValue('PI 13');
  });

  test('a change that moves items shows them first; Back keeps the typed values, Save moves them', async ({ page }) => {
    await open(page);
    await page.fill('#pi-end-0', '2027-01-10'); // shortens PI 07
    await page.click('#pi-save');
    await expect(page.locator(dialog)).toBeVisible();
    await expect(page.locator('#pi-title')).toContainText('This change moves');
    expect(await page.locator('#pi-form ul.moves li').count()).toBeGreaterThan(0);
    await expect(page.locator('#pi-confirm')).toContainText('Save and move');
    await expect(page.locator('#undo')).toBeDisabled(); // nothing saved yet
    await page.click('#pi-back');
    await expect(page.locator('#pi-end-0')).toHaveValue('2027-01-10');
    await page.click('#pi-save');
    await page.click('#pi-confirm');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator('#undo')).toBeEnabled();
    await page.click('#undo');
    await page.click('#pi-btn');
    await expect(page.locator('#pi-end-0')).toHaveValue('2027-01-31');
  });

  test('problems are listed in the dialog and block saving', async ({ page }) => {
    await open(page);
    await page.fill('#pi-end-0', '2026-09-01');
    await page.click('#pi-save');
    await expect(page.locator('#pi-errs')).toContainText('ends before it starts');
    await page.fill('#pi-end-0', '2027-02-15'); // overlaps PI 08
    await page.click('#pi-save');
    await expect(page.locator('#pi-errs')).toContainText('overlap');
    await page.fill('#pi-name-0', '');
    await page.click('#pi-save');
    await expect(page.locator('#pi-errs')).toContainText('needs a name');
    await expect(page.locator(dialog)).toBeVisible();
  });

  test('a PI can be removed, but the last one cannot', async ({ page }) => {
    await open(page);
    await page.click('#pi-del-5');
    await expect(rows(page)).toHaveCount(5);
    for (let i = 4; i >= 1; i--) await page.click(`#pi-del-${i}`);
    await expect(rows(page)).toHaveCount(1);
    await expect(page.locator('#pi-del-0')).toBeDisabled();
  });

  test('typed values survive adding and removing rows', async ({ page }) => {
    await open(page);
    await page.fill('#pi-name-0', 'Typed first');
    await page.click('#pi-add');
    await expect(page.locator('#pi-name-0')).toHaveValue('Typed first');
    await page.click('#pi-del-6');
    await expect(page.locator('#pi-name-0')).toHaveValue('Typed first');
  });
});
