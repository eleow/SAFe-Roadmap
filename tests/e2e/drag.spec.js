// Drag, resize and undo/redo on the built page, opened from disk as users open it (file://).
// Positions are checked against what is drawn (sprint cells, PI blocks), not against internal state, so the
// app needs no test hooks. Sample data: the single view shows PI 07; the 3-PI view shows PI 07 to PI 09.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const TOLERANCE_PX = 1.5;

const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;

async function open(page, view) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  if (view) await page.click(`#tabs [data-view="${view}"]`);
}

async function box(page, selector) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error('not visible: ' + selector);
  return b;
}

// Left and right edges of every element matching the selector.
async function edges(page, selector) {
  return page.$$eval(selector, (els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, right: r.right };
  }));
}
const onAny = (x, list) => list.some((v) => Math.abs(v - x) <= TOLERANCE_PX);

// Presses at (x, y), moves by dx in small steps (optionally via another point), releases.
async function dragBy(page, x, y, dx, options) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (options && options.via) await page.mouse.move(options.via.x, options.via.y, { steps: 5 });
  await page.mouse.move(x + dx, y, { steps: 12 });
  await page.mouse.up();
}

const styleOf = (page, selector) => page.locator(selector).getAttribute('style');

test.describe('drag and resize', () => {
  test('single view: a moved feature snaps to whole sprints, and undo/redo restore it', async ({ page }) => {
    await open(page, 'single');
    const sel = item('feature', 'F1');
    const before = await styleOf(page, sel);
    const sprint = (await edges(page, '#board .cell.sp'))[0];
    const b = await box(page, sel);
    await dragBy(page, b.x + b.width / 2, b.y + 10, (sprint.right - sprint.left) * 2);

    const after = await box(page, sel);
    const cells = await edges(page, '#board .cell.sp');
    expect(onAny(after.x, cells.map((c) => c.left)), 'start is on a sprint start').toBe(true);
    expect(onAny(after.x + after.width, cells.map((c) => c.right)), 'end is on a sprint end').toBe(true);
    expect(after.x).toBeGreaterThan(b.x);
    await expect(page.locator('#undo')).toBeEnabled();

    await page.keyboard.press('Control+z');
    expect(await styleOf(page, sel)).toBe(before);
    await expect(page.locator('#undo')).toBeDisabled();
    await page.keyboard.press('Control+y');
    expect(await styleOf(page, sel)).not.toBe(before);
    await page.click('#undo');
    expect(await styleOf(page, sel)).toBe(before);
  });

  test('the board shows the move while the pointer is still down', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('milestone', 'M1');
    const b = await box(page, sel + ' b.d');
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2, { steps: 8 });
    const during = await box(page, sel + ' b.d');
    expect(during.x).toBeGreaterThan(b.x + 40);
    await expect(page.locator(sel)).toHaveClass(/dragging/);
    await page.mouse.up();
    await expect(page.locator(sel)).not.toHaveClass(/dragging/);
  });

  test('single view: resizing the end edge lands on a sprint end and makes the bar longer', async ({ page }) => {
    await open(page, 'single');
    const sel = item('feature', 'F1');
    const b = await box(page, sel);
    const h = await box(page, sel + ' .h.he');
    const sprint = (await edges(page, '#board .cell.sp'))[0];
    await dragBy(page, h.x + h.width / 2, h.y + h.height / 2, sprint.right - sprint.left);
    const after = await box(page, sel);
    const ends = (await edges(page, '#board .cell.sp')).map((c) => c.right);
    expect(onAny(after.x + after.width, ends)).toBe(true);
    expect(after.x + after.width).toBeGreaterThan(b.x + b.width);
  });

  test('resizing the start edge keeps the end where it was (3-PI view, by week)', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('feature', 'F2'); // ends mid-week (30 Apr): only the dragged edge snaps, so the end stays put
    const b = await box(page, sel);
    const h = await box(page, sel + ' .h.hs');
    await dragBy(page, h.x + h.width / 2, h.y + h.height / 2, 40);
    const after = await box(page, sel);
    expect(after.x).toBeGreaterThan(b.x + 20);
    expect(Math.abs((after.x + after.width) - (b.x + b.width))).toBeLessThanOrEqual(TOLERANCE_PX);
  });

  test('an epic moves by whole PIs, even when the pointer passes over the toolbar', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('epic', 'EP4');
    const pis = await edges(page, '.pib');
    const b = await box(page, sel);
    const piWidth = pis[0].right - pis[0].left;
    // go up over the header on the way: the drag must keep going (pointer capture).
    // 1.2 PIs, so the new start is clearly nearer PI 08 than PI 07 whatever the rounding.
    await dragBy(page, b.x + 40, b.y + 10, piWidth * 1.2, { via: { x: b.x + 60, y: 5 } });
    const after = await box(page, sel);
    expect(Math.abs(after.x - pis[1].left)).toBeLessThanOrEqual(TOLERANCE_PX);
    expect(Math.abs(after.x + after.width - pis[1].right)).toBeLessThanOrEqual(TOLERANCE_PX);
  });

  test('an epic resizes by whole PIs', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('epic', 'EP4'); // PI 07 only
    const pis = await edges(page, '.pib');
    const b = await box(page, sel);
    const h = await box(page, sel + ' .h.he');
    await dragBy(page, h.x + h.width / 2, h.y + h.height / 2, (pis[1].right - pis[1].left) * 0.8);
    const after = await box(page, sel);
    expect(Math.abs(after.x - b.x)).toBeLessThanOrEqual(TOLERANCE_PX);
    expect(Math.abs(after.x + after.width - pis[1].right)).toBeLessThanOrEqual(TOLERANCE_PX);
  });

  test('a feature stays inside one PI when dragged towards the next', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('feature', 'F2'); // in PI 08
    const pis = await edges(page, '.pib');
    const b = await box(page, sel);
    // a little past the end of PI 08: it is pushed back inside
    await dragBy(page, b.x + b.width / 2, b.y + 10, pis[1].right - (b.x + b.width) + 30);
    const after = await box(page, sel);
    expect(after.x + after.width).toBeLessThanOrEqual(pis[1].right + TOLERANCE_PX);
    expect(after.x).toBeGreaterThanOrEqual(pis[1].left - TOLERANCE_PX);
  });

  test('a milestone moves by day and its label shows the new date', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('milestone', 'M1');
    const label = await page.locator(sel + ' span').innerText();
    const b = await box(page, sel + ' b.d');
    await dragBy(page, b.x + b.width / 2, b.y + b.height / 2, 60);
    expect(await page.locator(sel + ' span').innerText()).not.toBe(label);
    await page.keyboard.press('Control+z');
    expect(await page.locator(sel + ' span').innerText()).toBe(label);
  });

  test('a press without moving is a click: nothing changes and there is nothing to undo', async ({ page }) => {
    await open(page, 'single');
    const sel = item('feature', 'F1'); // off the sprint grid: a real drag would snap it
    const before = await styleOf(page, sel);
    const b = await box(page, sel);
    await dragBy(page, b.x + b.width / 2, b.y + 10, 2);
    expect(await styleOf(page, sel)).toBe(before);
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('a drag that ends where it began adds no undo step', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('epic', 'EP1');
    const b = await box(page, sel);
    await page.mouse.move(b.x + 40, b.y + 10);
    await page.mouse.down();
    await page.mouse.move(b.x + 80, b.y + 10, { steps: 4 });
    await page.mouse.move(b.x + 40, b.y + 10, { steps: 4 });
    await page.mouse.up();
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('several drags undo one at a time, in reverse order', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('milestone', 'M3');
    const styles = [await styleOf(page, sel)];
    for (let i = 0; i < 3; i++) {
      const b = await box(page, sel + ' b.d');
      await dragBy(page, b.x + b.width / 2, b.y + b.height / 2, -30);
      styles.push(await styleOf(page, sel));
    }
    for (let i = 2; i >= 0; i--) {
      await page.keyboard.press('Control+z');
      expect(await styleOf(page, sel)).toBe(styles[i]);
    }
    await page.keyboard.press('Control+Shift+z');
    expect(await styleOf(page, sel)).toBe(styles[1]);
  });
});
