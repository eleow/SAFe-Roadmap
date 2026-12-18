// The item details dialog on the built page (file://): open, edit, add, cancel, delete, keyboard and undo.
// Sample data: the single view shows PI 07; the 3-PI view shows PI 07 to PI 09.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;
const dialog = '#item-dialog';

async function open(page, view) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  if (view) await page.click(`#tabs [data-view="${view}"]`);
}
async function edit(page, kind, id) {
  // a milestone's own box is 0 px wide, so Playwright would call it invisible; its diamond is the thing to click
  const target = page.locator(item(kind, id) + (kind === 'milestone' ? ' b.d' : '')).first();
  await target.dblclick();
  await expect(page.locator(dialog)).toBeVisible();
}

test.describe('item dialog', () => {
  test('double-click opens the item, Save changes it as one undo step', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F2');
    await expect(page.locator('#f-title')).toHaveText('Edit feature');
    await expect(page.locator('#f-name')).toBeFocused();
    await page.fill('#f-name', 'Renamed feature');
    await page.click('#f-save');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator(item('feature', 'F2'))).toContainText('Renamed feature');
    await expect(page.locator('#undo')).toBeEnabled();
    await page.click('#undo');
    await expect(page.locator(item('feature', 'F2'))).not.toContainText('Renamed feature');
  });

  test('Cancel and Escape change nothing', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F2');
    await page.fill('#f-name', 'Not kept');
    await page.click('#f-cancel');
    await expect(page.locator(dialog)).toBeHidden();
    await edit(page, 'feature', 'F2');
    await page.fill('#f-name', 'Not kept either');
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator(item('feature', 'F2'))).not.toContainText('Not kept');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('a duplicate ID is reported as you type and blocks saving', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F2');
    await page.fill('#f-id', 'f3');
    await expect(page.locator('#f-id-msg')).toContainText('already used');
    await page.click('#f-save');
    await expect(page.locator(dialog)).toBeVisible();
    await expect(page.locator('#f-errs li').first()).toContainText('already used');
  });

  test('renaming an epic ID repoints its features and keeps the highlight', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'epic', 'EP1');
    await page.fill('#f-id', 'EP-PAY');
    await page.press('#f-name', 'Enter'); // Enter in a field saves
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator(item('epic', 'EP-PAY'))).toHaveClass(/\bhl\b/);
    await expect(page.locator(item('feature', 'F2'))).toHaveClass(/\bhl\b/); // still linked
  });

  test('a feature that leaves its PI is refused with a clear message', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F2');
    await page.fill('#f-end', '2027-06-15');
    await page.click('#f-save');
    await expect(page.locator('#f-errs li').first()).toContainText('finish within PI 08');
  });

  test('changing type follows a generated ID but not a typed one', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F1');
    await page.selectOption('#f-type', 'T');
    await expect(page.locator('#f-id')).toHaveValue('T3');
    await expect(page.locator('#f-title')).toHaveText('Edit feature'); // title is fixed while open
    await page.selectOption('#f-type', 'F');
    await expect(page.locator('#f-id')).toHaveValue('F1');
    await page.fill('#f-id', 'PAY-1');
    await page.selectOption('#f-type', 'T');
    await expect(page.locator('#f-id')).toHaveValue('PAY-1');
  });

  test('status and the IP warning show in the Single PI view only', async ({ page }) => {
    await open(page, 'single');
    await edit(page, 'feature', 'T1');
    await expect(page.locator('#f-status')).toBeVisible();
    await expect(page.locator('#f-ipw')).toBeVisible();
    await page.fill('#f-end', '2027-01-08');
    await expect(page.locator('#f-ipw')).toBeHidden();
    await page.click('#f-cancel');
    await page.click('#tabs [data-view="3pi"]');
    await edit(page, 'feature', 'T1');
    await expect(page.locator('#f-status')).toHaveCount(0);
  });

  test('saving in the 3-PI and Product views keeps an item\'s status (the field is hidden there)', async ({ page }) => {
    await open(page, 'single');
    // T1 starts as "in progress" and EP1 as "in progress": give them values that differ from both that and any default
    await edit(page, 'feature', 'T1');
    await page.selectOption('#f-status', 'dn');
    await page.click('#f-save');
    await expect(page.locator(dialog)).toBeHidden();
    await edit(page, 'epic', 'EP1');
    await page.selectOption('#f-status', 'ar');
    await page.click('#f-save');
    await expect(page.locator(dialog)).toBeHidden();
    // save both again from views that do not show the status field
    for (const view of ['3pi', 'product']) {
      await page.click(`#tabs [data-view="${view}"]`);
      for (const [kind, id] of [['feature', 'T1'], ['epic', 'EP1']]) {
        await edit(page, kind, id);
        await expect(page.locator('#f-status')).toHaveCount(0);
        await page.fill('#f-name', `${kind} saved in ${view}`);
        await page.click('#f-save');
        await expect(page.locator(dialog)).toBeHidden();
      }
    }
    // back in Single PI the status must be what it was
    await page.click('#tabs [data-view="single"]');
    await edit(page, 'feature', 'T1');
    await expect(page.locator('#f-name')).toHaveValue('feature saved in product');
    await expect(page.locator('#f-status')).toHaveValue('dn');
    await page.click('#f-cancel');
    await edit(page, 'epic', 'EP1');
    await expect(page.locator('#f-status')).toHaveValue('ar');
  });

  test('+ buttons add only on save; a new feature supports the highlighted epic', async ({ page }) => {
    await open(page, '3pi');
    const before = await page.locator('[data-kind="feature"]').count();
    await page.click('[data-add="F"]');
    await page.click('#f-cancel');
    expect(await page.locator('[data-kind="feature"]').count()).toBe(before);

    await page.locator(item('epic', 'EP2')).click(); // highlight EP2
    await page.click('[data-add="T"]');
    await expect(page.locator('#f-title')).toHaveText('New technical enabler');
    await expect(page.locator('.f-ep[value="EP2"]')).toBeChecked();
    await expect(page.locator('.f-ep[value="EP1"]')).not.toBeChecked();
    const id = await page.inputValue('#f-id');
    await page.fill('#f-name', 'Added enabler');
    await page.click('#f-save');
    await expect(page.locator(item('feature', id))).toContainText('Added enabler');

    await page.click('[data-add="milestone"]');
    await page.fill('#f-name', 'Go live');
    await page.click('#f-save');
    await expect(page.locator('[data-kind="milestone"]', { hasText: 'Go live' })).toHaveCount(1);
  });

  test('Delete in the dialog asks first, warns about links, and can be undone', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'milestone', 'M2');
    await page.click('#f-delete');
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await expect(page.locator('#confirm-question')).toContainText('Delete deliverable M2');
    await expect(page.locator('#confirm-lines')).toContainText('F2 and F5');
    await expect(page.locator('#confirm-cancel')).toBeFocused();
    await page.keyboard.press('Escape'); // closes only the question
    await expect(page.locator('#confirm-dialog')).toBeHidden();
    await expect(page.locator(dialog)).toBeVisible();
    await page.click('#f-delete');
    await page.click('#confirm-ok');
    await expect(page.locator(dialog)).toBeHidden();
    await expect(page.locator(item('milestone', 'M2'))).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(page.locator(item('milestone', 'M2'))).toHaveCount(1);
  });

  test('keyboard: Enter opens the focused item, Delete asks to remove it', async ({ page }) => {
    await open(page, '3pi');
    await page.locator(item('feature', 'F3')).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(dialog)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(item('feature', 'F3'))).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#confirm-dialog')).toBeHidden();
    await expect(page.locator(item('feature', 'F3'))).toBeFocused();
    await expect(page.locator(item('feature', 'F3'))).toHaveCount(1);
    await page.keyboard.press('Delete');
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await page.click('#confirm-ok');
    await expect(page.locator(item('feature', 'F3'))).toHaveCount(0);
  });

  test('undo shortcuts do nothing while a dialog is open', async ({ page }) => {
    await open(page, '3pi');
    await edit(page, 'feature', 'F2');
    await page.fill('#f-name', 'Step one');
    await page.click('#f-save');
    await edit(page, 'feature', 'F2');
    await page.locator('#f-cancel').focus();
    await page.keyboard.press('Control+z');
    await expect(page.locator(dialog)).toBeVisible();
    await page.click('#f-cancel');
    await expect(page.locator(item('feature', 'F2'))).toContainText('Step one');
  });
});
