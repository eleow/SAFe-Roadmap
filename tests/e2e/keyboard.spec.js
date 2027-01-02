// Keyboard-only operation on the built page (file://): every control can be reached and used without a mouse,
// dialogs return the focus where it came from, and the focus ring is visible. (Screen readers are out of scope.)
// Sample data: the single view shows PI 07; the 3-PI view shows PI 07 to PI 09.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;
const FOCUS_RING = 'rgb(31, 78, 140)'; // --focus in styles.css

async function open(page, view) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  if (view) await page.click(`#tabs [data-view="${view}"]`);
  await page.mouse.move(2, 2); // keep the pointer off the board, so no hover tooltip gets in the way
}

// A short name for whatever has the keyboard focus.
const focusName = (page) => page.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return 'body';
  if (e.id) return e.id;
  if (e.dataset.view) return 'tab:' + e.dataset.view;
  if (e.dataset.add) return 'add:' + e.dataset.add;
  if (e.dataset.kind) return e.dataset.kind + ':' + e.dataset.id;
  return e.tagName.toLowerCase();
});

// Presses Tab until the focused element matches the selector. Fails if it is never reached.
async function tabTo(page, selector, max = 150) {
  for (let i = 0; i < max; i++) {
    if (await page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), selector)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached ' + selector);
}

test.describe('keyboard only', () => {
  test('Tab visits the header controls in order, and Shift+Tab goes back', async ({ page }) => {
    await open(page); // no view tab is clicked, so the focus starts at the top of the page (the Single PI view is the default)
    const seen = [];
    for (let i = 0; i < 11; i++) {
      await page.keyboard.press('Tab');
      seen.push(await focusName(page));
    }
    // Undo and Redo are disabled with nothing to undo, and Reset only shows for a built-in roadmap: all skipped
    // The Theme list moved into the Settings dialog (M9); the gear comes last, after Undo and Redo
    expect(seen).toEqual(['roadmap-title', 'tab:single', 'tab:3pi', 'tab:product', 'start-pi', 'import-btn', 'export-btn', 'save-html-btn', 'new-btn', 'pi-btn', 'funding-btn']);
    await page.keyboard.press('Tab');
    expect(await focusName(page)).toBe('settings-btn');
    await page.keyboard.press('Shift+Tab');
    expect(await focusName(page)).toBe('funding-btn');
  });

  test('the view tabs work with Enter', async ({ page }) => {
    await open(page);
    await tabTo(page, '#tabs [data-view="3pi"]');
    await page.keyboard.press('Enter');
    await expect(page.locator('#tabs [data-view="3pi"]')).toHaveClass(/on/);
    await tabTo(page, '#tabs [data-view="product"]');
    await page.keyboard.press('Enter');
    await expect(page.locator('#tabs [data-view="product"]')).toHaveClass(/on/);
  });

  test('rename the roadmap: Enter on the title, type, Enter to keep, focus returns, Ctrl+Z undoes', async ({ page }) => {
    await open(page);
    await page.focus('#roadmap-title');
    await page.keyboard.press('Enter');
    await expect(page.locator('#title-input')).toBeFocused();
    await page.keyboard.type('Renamed by keyboard');
    await page.keyboard.press('Enter');
    await expect(page.locator('#roadmap-title')).toHaveText('Renamed by keyboard');
    await expect(page.locator('#roadmap-title')).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(page.locator('#roadmap-title')).not.toHaveText('Renamed by keyboard');
  });

  test('Escape while renaming puts the old title back', async ({ page }) => {
    await open(page);
    const before = await page.locator('#roadmap-title').innerText();
    await page.focus('#roadmap-title');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Not kept');
    await page.keyboard.press('Escape');
    await expect(page.locator('#roadmap-title')).toHaveText(before);
    await expect(page.locator('#roadmap-title')).toBeFocused();
  });

  test('edit a feature: Enter opens it, type, Enter saves, the focus is back on the feature, Ctrl+Z undoes', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('feature', 'F2');
    await page.focus(sel);
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeVisible();
    await expect(page.locator('#f-name')).toBeFocused();
    await page.keyboard.type('Edited without a mouse'); // the name is selected when the dialog opens, so this replaces it
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeHidden();
    await expect(page.locator(sel)).toContainText('Edited without a mouse');
    await expect(page.locator(sel)).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(page.locator(sel)).not.toContainText('Edited without a mouse');
    await expect(page.locator(sel)).toBeFocused(); // undo does not throw the focus to the top of the page
    await page.keyboard.press('Control+y');
    await expect(page.locator(sel)).toContainText('Edited without a mouse');
    await expect(page.locator(sel)).toBeFocused();
  });

  test('Escape closes the item dialog and the focus goes back to the item', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('epic', 'EP1');
    await page.focus(sel);
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#item-dialog')).toBeHidden();
    await expect(page.locator(sel)).toBeFocused();
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('add a feature from its + button with the keyboard, and land on the new feature', async ({ page }) => {
    await open(page, '3pi');
    await tabTo(page, '[data-add="F"]');
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeVisible();
    const id = await page.inputValue('#f-id');
    await page.keyboard.type('Keyboard feature');
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeHidden();
    await expect(page.locator(item('feature', id))).toContainText('Keyboard feature');
    await expect(page.locator(item('feature', id))).toBeFocused();
  });

  test('Space highlights an item and what it links to, Escape clears it', async ({ page }) => {
    await open(page, '3pi');
    const f2 = item('feature', 'F2');
    await page.focus(f2);
    await page.keyboard.press('Space');
    await expect(page.locator(f2)).toHaveClass(/\bhl\b/);
    await expect(page.locator(item('epic', 'EP1'))).toHaveClass(/\bhl\b/);
    await expect(page.locator(item('milestone', 'M2'))).toHaveClass(/\bhl\b/);
    await expect(page.locator(item('feature', 'F3'))).toHaveClass(/\bdim\b/);
    await page.keyboard.press('Space'); // again: clears, like a second click
    await expect(page.locator(f2)).not.toHaveClass(/\bhl\b/);
    await page.keyboard.press('Space');
    await expect(page.locator(f2)).toHaveClass(/\bhl\b/);
    await page.keyboard.press('Escape');
    await expect(page.locator(f2)).not.toHaveClass(/\bhl\b/);
    await expect(page.locator(f2)).not.toHaveClass(/\bdim\b/);
  });

  test('Delete asks first with Cancel focused; confirming with the keyboard removes it, focus lands on + Feature, Ctrl+Z restores it', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('feature', 'F10');
    await page.focus(sel);
    await page.keyboard.press('Delete');
    await expect(page.locator('#confirm-dialog')).toBeVisible();
    await expect(page.locator('#confirm-cancel')).toBeFocused(); // the safe choice is the default
    await page.keyboard.press('Tab');
    await expect(page.locator('#confirm-ok')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#confirm-dialog')).toBeHidden();
    await expect(page.locator(sel)).toHaveCount(0);
    await expect(page.locator('[data-add="F"]')).toBeFocused(); // not lost at the top of the page
    await page.keyboard.press('Control+z');
    await expect(page.locator(sel)).toHaveCount(1);
    await expect(page.locator('[data-add="F"]')).toBeFocused(); // and the focus stays where it was
  });

  test('Delete then Escape on the question keeps the item and the focus', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('feature', 'F10');
    await page.focus(sel);
    await page.keyboard.press('Delete');
    await page.keyboard.press('Escape');
    await expect(page.locator('#confirm-dialog')).toBeHidden();
    await expect(page.locator(sel)).toHaveCount(1);
    await expect(page.locator(sel)).toBeFocused();
  });

  test('the header dialogs open with Enter, start on their first field, and Escape returns the focus to the button', async ({ page }) => {
    await open(page, '3pi');
    await page.focus('#funding-btn');
    await page.keyboard.press('Enter');
    await expect(page.locator('#funding-dialog')).toBeVisible();
    await expect(page.locator('#fs-name-0')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#funding-dialog')).toBeHidden();
    await expect(page.locator('#funding-btn')).toBeFocused();

    await page.focus('#pi-btn');
    await page.keyboard.press('Enter');
    await expect(page.locator('#pi-dialog')).toBeVisible();
    await expect(page.locator('#pi-name-0')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pi-dialog')).toBeHidden();
    await expect(page.locator('#pi-btn')).toBeFocused();
  });

  test('the keyboard cannot leave an open dialog for the page behind it', async ({ page }) => {
    await open(page, '3pi');
    await page.focus(item('feature', 'F2'));
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeVisible();
    // The dialog has about 20 controls, so 45 presses go round it twice each way. The focus may sit on the browser's
    // own toolbar for a press (reported as the body); it must never land on the page behind the dialog.
    const where = () => page.evaluate(() => {
      const e = document.activeElement;
      return !e || e === document.body ? 'body' : (e.closest('dialog') ? 'dialog' : 'page');
    });
    let inDialog = 0;
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      const w = await where();
      expect(w, 'Tab press ' + (i + 1)).not.toBe('page');
      if (w === 'dialog') inDialog++;
    }
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Shift+Tab');
      const w = await where();
      expect(w, 'Shift+Tab press ' + (i + 1)).not.toBe('page');
      if (w === 'dialog') inDialog++;
    }
    expect(inDialog).toBeGreaterThan(60); // it really did move around inside the dialog
  });

  test('resizing has a keyboard route too: edit the dates in the item dialog', async ({ page }) => {
    // Dragging an edge is a mouse gesture; the dates in the item dialog give the same result from the keyboard.
    await open(page, '3pi');
    const sel = item('feature', 'F2');
    await page.focus(sel);
    await page.keyboard.press('Enter');
    await page.fill('#f-end', '2027-04-23');
    await page.focus('#f-save');
    await page.keyboard.press('Enter');
    await expect(page.locator('#item-dialog')).toBeHidden();
    await expect(page.locator(sel)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#f-end')).toHaveValue('2027-04-23');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    await expect(page.locator(sel)).toBeFocused(); // undo keeps the focus where it was
    await page.keyboard.press('Enter');
    await expect(page.locator('#f-end')).toHaveValue('2027-04-30');
  });

  test('the focus ring is the same strong blue on every kind of control', async ({ page }) => {
    await open(page);
    // In the order Tab reaches them (page order), so each press carries on from the last control.
    const targets = [
      ['#roadmap-title', '#roadmap-title'],
      ['#tabs [data-view="3pi"]', '#tabs [data-view="3pi"]'],
      ['#start-pi', '#start-pi'],
      ['#funding-btn', '#funding-btn'],
      ['.ms[data-kind="milestone"]', '.ms[data-kind="milestone"] b.d'], // the milestone draws its ring on its diamond
      ['[data-add="epic"]', '[data-add="epic"]'],
      ['.bar[data-kind="epic"]', '.bar[data-kind="epic"]'],
      ['.bar.feat', '.bar.feat']
    ];
    for (const [focused, ringOn] of targets) {
      await tabTo(page, focused);
      const ring = await page.evaluate((sel) => {
        const s = getComputedStyle(document.querySelector(sel));
        return { style: s.outlineStyle, width: s.outlineWidth, colour: s.outlineColor };
      }, ringOn);
      expect(ring, focused).toEqual({ style: 'solid', width: '3px', colour: FOCUS_RING });
    }
  });
});
