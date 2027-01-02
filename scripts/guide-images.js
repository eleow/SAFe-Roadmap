'use strict';
// Developer tool: takes the pictures for docs/user-guide.md from the REAL built page (dist/safe-roadmap.html), so
// they show what the tool really looks like. Numbered black circles are added to each picture; the guide explains
// every number in the text under the picture.
//
//   npm run build                              (the pictures come from the built page)
//   node scripts/guide-images.js               takes every picture into docs/images/
//   node scripts/guide-images.js 05 08         takes only the pictures whose file name starts with 05 or 08
//
// Needs Playwright and its Chromium (npx playwright install chromium). It is NOT part of npm test: pictures differ a
// little from computer to computer (fonts), so run it again when the screen changes, and commit the new pictures.
// Every picture starts from a fresh browser profile and the built-in sample roadmap, so the result is repeatable.
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const PAGE = pathToFileURL(path.join(ROOT, 'dist', 'safe-roadmap.html')).href;
const OUT = path.join(ROOT, 'docs', 'images');
const SAMPLE_JSON = path.join(ROOT, 'docs', 'sample-roadmap.json');
const W = 1100;
const H = 900;
const SCALE = 2; // pictures are taken at 2x so the text stays sharp when GitHub shrinks them
const item = (kind, id) => `[data-kind="${kind}"][data-id="${id}"]`;

async function openPage(browser, opts) {
  opts = opts || {};
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  const page = await context.newPage();
  await page.goto(PAGE);
  if (opts.view) await page.click(`#tabs [data-view="${opts.view}"]`);
  if (!opts.banner) await page.click('#banner [data-act="dismiss"]'); // the "sample data" note takes room
  await page.mouse.move(2, 2); // keep the pointer off the board, so no tooltip appears
  return page;
}

// Draws numbered circles next to elements. marks: [{ n, sel, at, dx, dy }]
//   at: where on the element the circle goes: tl, tr, l, r, c, t, b, bl (default tl). dx, dy nudge it.
//   nth: use the n-th element that matches sel (default 0, the first).
//   text: true measures where the element's text ends, for a wide element with short text.
//   root: a selector to put the circles into; a dialog must hold its own, because an open dialog covers the page.
async function mark(page, marks, root) {
  await page.evaluate(({ marks, root }) => {
    const parent = root ? document.querySelector(root) : document.body;
    const S = 22;
    marks.forEach((m) => {
      const el = document.querySelectorAll(m.sel)[m.nth || 0];
      if (!el) throw new Error('mark ' + m.n + ': nothing matches ' + m.sel);
      let r = el.getBoundingClientRect();
      if (m.text) { const g = document.createRange(); g.selectNodeContents(el); r = g.getBoundingClientRect(); }
      const spots = {
        tl: [r.left - S / 2, r.top - S / 2], tr: [r.right - S / 2, r.top - S / 2],
        l: [r.left - S - 4, r.top + r.height / 2 - S / 2], r: [r.right + 4, r.top + r.height / 2 - S / 2],
        c: [r.left + r.width / 2 - S / 2, r.top + r.height / 2 - S / 2],
        t: [r.left + r.width / 2 - S / 2, r.top - S - 4], b: [r.left + r.width / 2 - S / 2, r.bottom + 4],
        bl: [r.left - S / 2, r.bottom - S / 2]
      };
      const p = spots[m.at || 'tl'];
      const d = document.createElement('div');
      d.className = 'guide-mark';
      d.textContent = String(m.n);
      d.style.cssText = 'position:fixed;left:' + (p[0] + (m.dx || 0)) + 'px;top:' + (p[1] + (m.dy || 0)) + 'px;width:' + S + 'px;height:' + S +
        'px;box-sizing:border-box;border-radius:50%;background:#111;color:#fff;border:2px solid #fff;font:700 12px/18px Arial,sans-serif;' +
        'text-align:center;z-index:2147483647;pointer-events:none;box-shadow:0 0 0 1px #111';
      parent.appendChild(d);
    });
  }, { marks, root: root || null });
}

// Saves the part of the page that holds the given elements (and all the circles), with some space around it.
async function shot(page, name, selectors, pad) {
  const clip = await page.evaluate(({ selectors, pad, W, H }) => {
    let x1 = 1e9; let y1 = 1e9; let x2 = -1e9; let y2 = -1e9;
    const list = selectors.map((s) => {
      const el = document.querySelector(s);
      if (!el) throw new Error('shot: nothing matches ' + s);
      return el;
    }).concat(Array.prototype.slice.call(document.querySelectorAll('.guide-mark')));
    list.forEach((el) => {
      const r = el.getBoundingClientRect();
      x1 = Math.min(x1, r.left); y1 = Math.min(y1, r.top); x2 = Math.max(x2, r.right); y2 = Math.max(y2, r.bottom);
    });
    const x = Math.max(0, Math.floor(x1 - pad));
    const y = Math.max(0, Math.floor(y1 - pad));
    return { x, y, width: Math.min(W, Math.ceil(x2 + pad)) - x, height: Math.min(H, Math.ceil(y2 + pad)) - y };
  }, { selectors, pad: pad == null ? 12 : pad, W, H });
  await page.screenshot({ path: path.join(OUT, name), clip });
  console.log('  ' + name + '  ' + clip.width + 'x' + clip.height);
}

async function tabTo(page, selector) {
  for (let i = 0; i < 80; i++) {
    if (await page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), selector)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached ' + selector);
}

const SHOTS = [
  ['01-overview.png', async (b, name) => {
    const page = await openPage(b, { banner: true });
    await mark(page, [
      { n: 1, sel: '#roadmap-title', at: 'b', dy: 2 }, { n: 2, sel: '#tabs', at: 'tl' }, { n: 3, sel: '#start-wrap', at: 'r' },
      { n: 4, sel: '#import-btn', at: 'l' }, { n: 5, sel: '#undo', at: 't' },
      { n: 6, sel: '#legend', at: 'tr', dx: -24, dy: 8 }, { n: 7, sel: '#banner', at: 'tr', dx: -24, dy: 8 },
      { n: 8, sel: '#board', at: 'tr', dx: -16, dy: 8 }, { n: 9, sel: '[data-add="epic"]', at: 'r' },
      { n: 10, sel: '#settings-btn', at: 't' }
    ]);
    await shot(page, name, ['header', '#banner', '#board']);
  }],

  ['02-board-details.png', async (b, name) => {
    const page = await openPage(b, { view: 'single' });
    await mark(page, [
      { n: 1, sel: '#board .cell.sp.ip', at: 'l', dx: 2 },
      { n: 2, sel: '.feat-track .ipband', at: 'b', dy: -44 },
      { n: 3, sel: '.nb', at: 'r' },
      { n: 4, sel: item('milestone', 'M1') + ' b.d', at: 'l', dx: -4 },
      { n: 5, sel: item('feature', 'F1') + ' .ic', at: 't' },
      { n: 6, sel: item('feature', 'T1') + ' .ty', at: 'l' },
      { n: 7, sel: item('feature', 'T1') + ' .ipw', at: 'r' }
    ]);
    await shot(page, name, ['#board']);
  }],

  ['03-view-3pi.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await shot(page, name, ['#board']);
  }],

  ['04-view-product.png', async (b, name) => {
    const page = await openPage(b, { view: 'product' });
    await shot(page, name, ['#board']);
  }],

  ['05-drag.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    const box = await page.locator(item('feature', 'F2')).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + 14;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y, { steps: 10 }); // far enough to run into the end of PI 08
    await mark(page, [
      { n: 1, sel: item('feature', 'F2'), at: 'tl' },
      { n: 2, sel: '.feat-track .pt', nth: 1, at: 'b', dx: 18, dy: -30 },
      { n: 3, sel: item('feature', 'F2') + ' .late', at: 'r' }
    ]);
    await shot(page, name, ['#board']);
    await page.mouse.up();
  }],

  ['06-highlight.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    const box = await page.locator(item('epic', 'EP1')).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(2, 2);
    await mark(page, [
      { n: 1, sel: item('epic', 'EP1'), at: 'tl' },
      { n: 2, sel: item('feature', 'F2'), at: 'tl' },
      { n: 3, sel: item('feature', 'T1'), at: 'tl' }
    ]);
    await shot(page, name, ['#board']);
  }],

  ['07-hover.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    const box = await page.locator(item('feature', 'F5')).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.waitForSelector('#tip:not([hidden])');
    await mark(page, [
      { n: 1, sel: '#tip', at: 'r' },
      { n: 2, sel: 'svg.overlay path', at: 'c' },
      { n: 3, sel: item('feature', 'F5') + ' .late', at: 'r', dx: 2 },
      { n: 4, sel: '.nb.late', at: 'r' }
    ]);
    await shot(page, name, ['#board', '#tip']);
  }],

  ['08-item-dialog.png', async (b, name) => {
    const page = await openPage(b, { view: 'single' });
    await page.focus(item('feature', 'T1'));
    await page.keyboard.press('Enter');
    await page.waitForSelector('#item-dialog[open]');
    await mark(page, [
      { n: 1, sel: '#f-id', at: 'tr', dx: -12, dy: -8 }, { n: 2, sel: '#f-name', at: 'tr', dx: -12, dy: -8 },
      { n: 3, sel: '#f-start', at: 'tr', dx: -12, dy: -8 }, { n: 4, sel: '#f-ipw', at: 'tr', dx: -12, dy: -8 },
      { n: 5, sel: '#f-fs', at: 'tr', dx: -12, dy: -8 }, { n: 6, sel: '#f-status', at: 'tr', dx: -12, dy: -8 },
      { n: 7, sel: '#f-needby', at: 'tr', dx: -12, dy: -8 }, { n: 8, sel: '#f-ms', at: 'tr', dx: -12, dy: -8 },
      { n: 9, sel: 'fieldset.chk legend', at: 'r', dx: 6 }, { n: 10, sel: '#f-delete', at: 'tl' }
    ], '#item-dialog');
    await shot(page, name, ['#item-dialog'], 18);
  }],

  ['09-funding.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await page.click('#funding-btn');
    await page.waitForSelector('#funding-dialog[open]');
    await mark(page, [
      { n: 1, sel: '#fs-name-0', at: 'tr', dx: -12, dy: -8 }, { n: 2, sel: '#fs-col-0', at: 'tr', dx: -6, dy: -8 },
      { n: 3, sel: '#fs-del-0', at: 'tr', dx: -12, dy: -8 }, { n: 4, sel: '#fs-add', at: 'tl' }, { n: 5, sel: '#fs-use-0', at: 'r', dx: 8, text: true }
    ], '#funding-dialog');
    await shot(page, name, ['#funding-dialog'], 18);
  }],

  ['10-pi-dates.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await page.click('#pi-btn');
    await page.waitForSelector('#pi-dialog[open]');
    await mark(page, [
      { n: 1, sel: '#pi-name-0', at: 'tr', dx: -12, dy: -8 }, { n: 2, sel: '#pi-start-0', at: 'tr', dx: -12, dy: -8 },
      { n: 3, sel: '#pi-sw-0', at: 't', dy: 2 }, { n: 4, sel: '#pi-del-0', at: 'tl', dy: 6 },
      { n: 5, sel: '#pi-add', at: 'tl' }
    ], '#pi-dialog');
    await shot(page, name, ['#pi-dialog'], 18);
  }],

  ['11-pi-preview.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await page.click('#pi-btn');
    await page.waitForSelector('#pi-dialog[open]');
    await page.fill('#pi-start-0', '2026-11-01'); // PI 07 starts a month later, so items that began in October would have to move
    await page.click('#pi-save');
    await page.waitForSelector('#pi-confirm');
    await mark(page, [
      { n: 1, sel: 'ul.moves', at: 'tr', dx: -10, dy: -8 }, { n: 2, sel: '#pi-back', at: 'tl' }, { n: 3, sel: '#pi-confirm', at: 'tl' }
    ], '#pi-dialog');
    await shot(page, name, ['#pi-dialog'], 18);
  }],

  ['12-import.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await page.setInputFiles('#import-file', SAMPLE_JSON);
    await page.waitForSelector('#import-dialog[open]');
    await mark(page, [
      { n: 1, sel: '#import-box ul.sum', at: 'tr', dx: -10, dy: -8 }, { n: 2, sel: '#import-box .hint.warn', at: 'tr', dx: -10, dy: -8 },
      { n: 3, sel: '#imp-cancel', at: 'tl' }, { n: 4, sel: '#imp-ok', at: 'tl' }
    ], '#import-dialog');
    await shot(page, name, ['#import-dialog'], 18);
  }],

  ['14-settings.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await page.click('#settings-btn');
    await page.waitForSelector('#settings-dialog[open]');
    await page.mouse.move(2, 2);
    await page.evaluate(() => document.activeElement.blur()); // no focus ring in the picture
    await mark(page, [
      { n: 1, sel: '#theme-select', at: 'tr', dx: -12, dy: -8 }, { n: 2, sel: '#set-gap-out', at: 'tr', dx: -12, dy: -16 },
      { n: 3, sel: '#set-pin-out', at: 'tr', dx: -12, dy: -16 }, { n: 4, sel: '#set-len', at: 'tr', dx: -12, dy: -8 },
      { n: 5, sel: '#set-reset', at: 'tl' }
    ], '#settings-dialog');
    await shot(page, name, ['#settings-dialog'], 18);
  }],

  ['13-keyboard.png', async (b, name) => {
    const page = await openPage(b, { view: '3pi' });
    await tabTo(page, item('feature', 'F2'));
    await page.waitForSelector('#tip:not([hidden])');
    await mark(page, [
      { n: 1, sel: item('feature', 'F2'), at: 'tr', dy: -4 },
      { n: 2, sel: '#tip', at: 'tr' }
    ]);
    await shot(page, name, ['#board', '#tip']);
  }]
];

(async () => {
  if (!fs.existsSync(path.join(ROOT, 'dist', 'safe-roadmap.html'))) { console.error('Run npm run build first.'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const browser = await chromium.launch();
  let failed = 0;
  console.log('writing ' + path.relative(process.cwd(), OUT));
  for (const [name, run] of SHOTS) {
    if (only.length && !only.some((p) => name.startsWith(p))) continue;
    try { await run(browser, name); } catch (e) { failed++; console.error('  ' + name + ' FAILED: ' + e.message.split('\n')[0]); }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
