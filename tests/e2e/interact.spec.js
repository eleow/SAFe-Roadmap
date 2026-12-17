// Highlight, Escape, hover tooltip, need-by connector and keyboard nudging on the built page (file://).
// Sample data: the single view shows PI 07; the 3-PI view shows PI 07 to PI 09.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', 'safe-roadmap.html')).href;
const TOLERANCE_PX = 1.5;
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;

async function open(page, view, startIndex) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(PAGE);
  if (view) await page.click(`#tabs [data-view="${view}"]`);
  if (startIndex) await page.selectOption('#start-pi', { index: startIndex });
}
async function box(page, selector) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error('not visible: ' + selector);
  return b;
}
const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const classesOf = (page, selector) => page.locator(selector).first().getAttribute('class');
async function click(page, selector) {
  const c = centre(await box(page, selector));
  await page.mouse.click(c.x, c.y);
}
// "kind:id" of every item with the given class
const withClass = (page, cls) => page.$$eval(`[data-kind][data-id].${cls}`, (els) => els.map((e) => e.dataset.kind + ':' + e.dataset.id).sort());

test.describe('click to highlight', () => {
  test('a feature lights up with its epics and milestone; everything else dims', async ({ page }) => {
    await open(page, '3pi');
    await click(page, item('feature', 'F2'));
    expect(await withClass(page, 'hl')).toEqual(['epic:EP1', 'feature:F2', 'milestone:M2']);
    const dim = await withClass(page, 'dim');
    expect(dim).toContain('epic:EP2');
    expect(dim).toContain('feature:F3');
    expect(dim).not.toContain('epic:EP1');
  });

  test('an epic lights up its features; a milestone lights up the features linked to it', async ({ page }) => {
    await open(page, '3pi');
    await click(page, item('epic', 'EP4'));
    expect(await withClass(page, 'hl')).toEqual(['epic:EP4', 'feature:F1', 'feature:F7']);
    await click(page, item('epic', 'EP4'));
    expect(await withClass(page, 'hl')).toEqual([]);
    const c = centre(await box(page, item('milestone', 'M2') + ' b.d'));
    await page.mouse.click(c.x, c.y);
    expect(await withClass(page, 'hl')).toEqual(['feature:F2', 'feature:F5', 'milestone:M2']);
  });

  test('clicking the same item again clears the highlight; clicking another moves it', async ({ page }) => {
    await open(page, '3pi');
    await click(page, item('feature', 'F2'));
    await click(page, item('feature', 'F3'));
    expect(await withClass(page, 'hl')).toEqual(['epic:EP1', 'feature:F3']);
    await click(page, item('feature', 'F3'));
    expect(await withClass(page, 'hl')).toEqual([]);
    expect(await withClass(page, 'dim')).toEqual([]);
  });

  test('Escape clears the highlight', async ({ page }) => {
    await open(page, '3pi');
    await click(page, item('epic', 'EP1'));
    expect((await withClass(page, 'hl')).length).toBeGreaterThan(1);
    await page.keyboard.press('Escape');
    expect(await withClass(page, 'hl')).toEqual([]);
    expect(await withClass(page, 'dim')).toEqual([]);
  });

  test('the highlight stays through a drag, a view change and undo', async ({ page }) => {
    await open(page, '3pi');
    await click(page, item('epic', 'EP1'));
    const b = await box(page, item('milestone', 'M3') + ' b.d');
    const c = centre(b);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 40, c.y, { steps: 6 });
    await page.mouse.up();
    expect(await withClass(page, 'hl')).toContain('epic:EP1');
    await page.keyboard.press('Control+z');
    expect(await withClass(page, 'hl')).toContain('epic:EP1');
    await page.click('#tabs [data-view="product"]');
    expect(await withClass(page, 'hl')).toContain('epic:EP1');
  });
});

test.describe('hover tooltip and need-by connector', () => {
  test('hovering shows the details; leaving hides them', async ({ page }) => {
    await open(page, '3pi');
    const c = centre(await box(page, item('feature', 'F2')));
    await page.mouse.move(c.x, c.y);
    const tip = page.locator('#tip');
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('F2 Dashboard widgets');
    await expect(tip).toContainText('PI 08');
    await expect(tip).toContainText('Funding: B1');
    await expect(tip).toContainText('Need-by: 14 May 2027 (for Compliance audit)');
    await expect(tip).toContainText('Needed for the compliance audit.');
    await expect(tip).not.toContainText('Status:'); // single view only
    await page.mouse.move(5, 5);
    await expect(tip).toBeHidden();
  });

  test('the tooltip stays on screen near the right edge', async ({ page }) => {
    await open(page, 'product');
    const b = await box(page, item('feature', 'F9'));
    await page.mouse.move(b.x + b.width - 4, b.y + 6);
    await expect(page.locator('#tip')).toBeVisible();
    const t = await box(page, '#tip');
    expect(t.x + t.width).toBeLessThanOrEqual(1400);
    expect(t.x).toBeGreaterThanOrEqual(0);
  });

  test('single view adds status and the IP-sprint warning', async ({ page }) => {
    await open(page, 'single', 1);
    const c = centre(await box(page, item('feature', 'F5')));
    await page.mouse.move(c.x, c.y);
    await expect(page.locator('#tip')).toContainText('Status: At risk');
    await expect(page.locator('#tip')).toContainText('Planned in the IP sprint');
    await expect(page.locator('#tip')).toContainText('Finishes 14 days after need-by');
  });

  test('hovering a feature draws its connector to the milestone, red when it is late', async ({ page }) => {
    await open(page, '3pi');
    const ok = centre(await box(page, item('feature', 'F2')));
    await page.mouse.move(ok.x, ok.y);
    await expect(page.locator('#board .overlay path.connector')).toHaveCount(1);
    await expect(page.locator('#board .overlay path.connector.late')).toHaveCount(0);
    await page.mouse.move(5, 5);
    await expect(page.locator('#board .overlay path')).toHaveCount(0);
    const late = centre(await box(page, item('feature', 'F5')));
    await page.mouse.move(late.x, late.y);
    await expect(page.locator('#board .overlay path.connector.late')).toHaveCount(1);
  });

  test('hovering a milestone draws a connector for each feature linked to it; an epic draws none', async ({ page }) => {
    await open(page, '3pi');
    const m = centre(await box(page, item('milestone', 'M2') + ' b.d'));
    await page.mouse.move(m.x, m.y);
    await expect(page.locator('#board .overlay path.connector')).toHaveCount(2);
    const e = await box(page, item('epic', 'EP1'));
    await page.mouse.move(e.x + 30, e.y + 8);
    await expect(page.locator('#board .overlay path')).toHaveCount(0);
  });

  test('the connector ends on the need-by marker and on the milestone diamond', async ({ page }) => {
    await open(page, '3pi');
    const f = centre(await box(page, item('feature', 'F2')));
    await page.mouse.move(f.x, f.y);
    const d = await page.locator('#board .overlay path.connector').getAttribute('d');
    const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number); // M x1,y1 C x1,mid x2,mid x2,y2
    const board = await box(page, '#board');
    const marker = await box(page, '[data-nb="F2"]');
    const diamond = await box(page, item('milestone', 'M2') + ' b.d');
    expect(Math.abs(nums[0] + board.x - (marker.x + marker.width / 2))).toBeLessThanOrEqual(TOLERANCE_PX + 1);
    expect(Math.abs(nums[1] + board.y - marker.y)).toBeLessThanOrEqual(TOLERANCE_PX + 1);
    expect(Math.abs(nums[nums.length - 2] + board.x - (diamond.x + diamond.width / 2))).toBeLessThanOrEqual(TOLERANCE_PX + 1);
  });

  test('no tooltip is shown while dragging', async ({ page }) => {
    await open(page, '3pi');
    const c = centre(await box(page, item('epic', 'EP4')));
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 60, c.y, { steps: 6 });
    await expect(page.locator('#tip')).toBeHidden();
    await page.mouse.up();
  });
});

test.describe('keyboard', () => {
  test('every board item can be reached with Tab', async ({ page }) => {
    await open(page, '3pi');
    const n = await page.$$eval('#board [data-kind][data-id]', (els) => els.filter((e) => e.tabIndex === 0).length);
    const all = await page.$$eval('#board [data-kind][data-id]', (els) => els.length);
    expect(n).toBe(all);
    expect(all).toBeGreaterThan(10);
  });

  test('focusing an item shows its tooltip, like hovering', async ({ page }) => {
    await open(page, '3pi');
    await page.focus(item('milestone', 'M1'));
    await expect(page.locator('#tip')).toContainText('M1 Beta launch');
    await page.keyboard.press('Tab');
    await page.mouse.move(5, 5);
  });

  test('arrow keys move a milestone one day, Shift a week, and one undo step each', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('milestone', 'M1');
    const label = () => page.locator(sel + ' span').innerText();
    const before = await label();
    await page.focus(sel);
    await page.keyboard.press('ArrowRight');
    expect(await label()).toContain('23 Jan');
    await page.keyboard.press('Shift+ArrowRight');
    expect(await label()).toContain('30 Jan');
    await expect(page.locator(sel)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    expect(await label()).toContain('29 Jan');
    await page.keyboard.press('Control+z');
    expect(await label()).toContain('30 Jan');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await label()).toBe(before);
  });

  test('arrow keys move an epic one whole PI, and stop at the last PI', async ({ page }) => {
    await open(page, '3pi');
    const sel = item('epic', 'EP4'); // PI 07
    const pis = await page.$$eval('.pib', (els) => els.map((e) => e.getBoundingClientRect().left));
    await page.focus(sel);
    await page.keyboard.press('ArrowRight');
    expect(Math.abs((await box(page, sel)).x - pis[1])).toBeLessThanOrEqual(TOLERANCE_PX);
    await page.keyboard.press('ArrowLeft');
    expect(Math.abs((await box(page, sel)).x - pis[0])).toBeLessThanOrEqual(TOLERANCE_PX);
    await page.keyboard.press('ArrowLeft'); // already first: nothing happens, no undo step added
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('single view: arrow keys move a feature by whole sprints', async ({ page }) => {
    await open(page, 'single', 1); // PI 08
    const sel = item('feature', 'F3'); // 1 Mar to 28 May: ends in the last sprint, so it can only go earlier
    const cells = async () => page.$$eval('#board .cell.sp', (els) => els.map((e) => ({ l: e.getBoundingClientRect().left, r: e.getBoundingClientRect().right })));
    const before = await box(page, sel);
    await page.focus(sel);
    await page.keyboard.press('ArrowLeft');
    const after = await box(page, sel);
    expect(after.x).toBeLessThan(before.x - 10);
    const grid = await cells();
    expect(grid.some((c) => Math.abs(c.l - after.x) <= TOLERANCE_PX), 'starts on a sprint start').toBe(true);
    expect(grid.some((c) => Math.abs(c.r - (after.x + after.width)) <= TOLERANCE_PX), 'ends on a sprint end').toBe(true);
    await page.keyboard.press('Control+z');
    expect(Math.abs((await box(page, sel)).x - before.x)).toBeLessThanOrEqual(TOLERANCE_PX);
  });

  test('Escape in the page does nothing harmful when nothing is selected, and arrow keys elsewhere are ignored', async ({ page }) => {
    await open(page, '3pi');
    await page.keyboard.press('Escape');
    await page.focus('#tabs [data-view="3pi"]');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#undo')).toBeDisabled();
  });
});
