// Browser storage check for file:// pages (implementation plan section 4.1).
// Uses a throwaway page, not the app. Each test prints a "FINDING" line; copy the results
// into docs/storage-findings.md, then confirm by hand in real browser profiles.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PAGE = '<!doctype html><meta charset="utf-8"><title>storage check</title><body>' +
  '<script>try{window.__r={get:localStorage.getItem("probe"),ok:true};' +
  'if(window.__r.get===null)localStorage.setItem("probe","hello");}catch(e){window.__r={ok:false,err:String(e)};}</script>';

function tmpDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'safe-' + label + '-'));
}
function writePage(dir, name) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, PAGE);
  return 'file://' + (process.platform === 'win32' ? '/' : '') + file.replace(/\\/g, '/');
}
const finding = (browserName, q, result) => console.log('FINDING | ' + browserName + ' | ' + q + ' | ' + result);
const read = (page) => page.evaluate(() => window.__r);

test('Q1 data survives a reload and a full browser restart', async ({ playwright, browserName, channel }) => {
  const browserType = playwright[browserName];
  const launch = (profile) => browserType.launchPersistentContext(profile, channel ? { channel } : {});
  const profile = tmpDir('profile');
  const url = writePage(tmpDir('a'), 'roadmap.html');
  let ctx = await launch(profile);
  let page = await ctx.newPage();
  await page.goto(url);
  expect((await read(page)).ok).toBe(true);
  await page.reload();
  const afterReload = await read(page);
  finding(browserName, 'Q1 reload', afterReload.get === 'hello' ? 'kept' : 'LOST');
  await ctx.close();
  ctx = await launch(profile);
  page = await ctx.newPage();
  await page.goto(url);
  const afterRestart = await read(page);
  finding(browserName, 'Q1 restart', afterRestart.get === 'hello' ? 'kept' : 'LOST');
  await ctx.close();
});

test('Q2 two files in different folders: shared or separate storage', async ({ browser, browserName }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(writePage(tmpDir('b1'), 'one.html'));
  await page.goto(writePage(tmpDir('b2'), 'two.html'));
  const second = await read(page);
  finding(browserName, 'Q2 different folders', second.get === 'hello' ? 'SHARED (keys must be unique per file)' : 'separate');
  await ctx.close();
});

test('Q3 data after the file is renamed or moved', async ({ browser, browserName }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(writePage(tmpDir('c1'), 'before.html'));
  await page.goto(writePage(tmpDir('c2'), 'after.html'));
  const r = await read(page);
  finding(browserName, 'Q3 moved/renamed', r.get === 'hello' ? 'kept' : 'lost');
  await ctx.close();
});

test('Q4 a copy under a Downloads-style folder behaves the same', async ({ browser, browserName }) => {
  // Playwright cannot set the Windows "downloaded file" mark. This only checks the folder name has no effect;
  // the real Mark-of-the-Web case must be checked by hand.
  const dl = path.join(tmpDir('d'), 'Downloads');
  fs.mkdirSync(dl);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(writePage(dl, 'copy.html'));
  const r = await read(page);
  finding(browserName, 'Q4 Downloads folder (automated part)', r.ok ? 'storage available; Mark-of-the-Web: CHECK BY HAND' : 'BLOCKED: ' + r.err);
  await ctx.close();
});

test('Q5 private-style window: storage does not leak between contexts', async ({ browser, browserName }) => {
  const url = writePage(tmpDir('e'), 'private.html');
  const first = await browser.newContext();
  const p1 = await first.newPage();
  await p1.goto(url);
  await first.close();
  const second = await browser.newContext(); // fresh, like a new private window
  const p2 = await second.newPage();
  await p2.goto(url);
  const r = await read(p2);
  finding(browserName, 'Q5 new private context', r.ok ? (r.get === null ? 'starts empty (lost on close)' : 'LEAKED') : 'BLOCKED: ' + r.err);
  await second.close();
});
