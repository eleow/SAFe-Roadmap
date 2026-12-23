'use strict';
// Keeps the shipped documentation honest: the sample roadmap file imports and is up to date, and (once the user guide
// exists) every picture it uses is there and every control it names is real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { M } = require('../helpers/fixtures');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

test('docs/sample-roadmap.json is up to date (regenerate with: node scripts/sample-json.js)', () => {
  const { buildJson, OUT } = require('../../scripts/sample-json');
  assert.equal(fs.readFileSync(OUT, 'utf8'), buildJson());
});

test('docs/sample-roadmap.json imports cleanly, so a user can try Import with it', () => {
  const r = M.parseRoadmapText(read('docs', 'sample-roadmap.json'));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(M.validateRoadmap(r.data), []);
  assert.equal(r.data.title, 'Sample roadmap');
  assert.ok(r.data.epics.length >= 3 && r.data.features.length >= 8 && r.data.milestones.length >= 2);
});

// ---------- the user guide ----------
const GUIDE = () => read('docs', 'user-guide.md');
const IMAGES_DIR = path.join(ROOT, 'docs', 'images');

test('user guide: every picture it shows exists, and every picture in docs/images is used', () => {
  const used = [...GUIDE().matchAll(/!\[[^\]]*\]\(images\/([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(used.length >= 13, 'the guide shows ' + used.length + ' pictures');
  for (const name of used) assert.ok(fs.existsSync(path.join(IMAGES_DIR, name)), name + ' is missing from docs/images');
  const onDisk = fs.readdirSync(IMAGES_DIR).filter((f) => f.endsWith('.png'));
  for (const name of onDisk) assert.ok(used.includes(name), name + ' is in docs/images but the guide never shows it');
  assert.equal(new Set(used).size, used.length, 'a picture is used twice');
});

test('user guide: every relative link and in-page link goes somewhere real', () => {
  const text = GUIDE();
  const headings = new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-')));
  for (const m of text.matchAll(/(?<!!)\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = m[1];
    if (/^https?:/.test(target)) continue;
    if (target.startsWith('#')) assert.ok(headings.has(target.slice(1)), 'no heading for ' + target);
    else assert.ok(fs.existsSync(path.join(ROOT, 'docs', target.split('#')[0])), 'broken link: ' + target);
  }
});

test('user guide: the numbered list under each picture has exactly as many points as the picture has circles', () => {
  const script = read('scripts', 'guide-images.js');
  const circles = {};
  for (const part of script.split(/\n  \['/).slice(1)) {
    const name = part.slice(0, part.indexOf("'"));
    const nums = [...part.matchAll(/\bn: (\d+)/g)].map((m) => Number(m[1]));
    if (nums.length) circles[name] = Math.max(...nums);
  }
  const lines = GUIDE().split('\n');
  let checked = 0;
  lines.forEach((line, i) => {
    const m = line.match(/!\[[^\]]*\]\(images\/([^)]+)\)/);
    if (!m || !circles[m[1]]) return;
    const points = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim() === '') { if (points.length) break; else continue; }
      const n = lines[j].match(/^(\d+)\. /);
      if (!n) break;
      points.push(Number(n[1]));
    }
    assert.deepEqual(points, Array.from({ length: circles[m[1]] }, (_, k) => k + 1), m[1] + ': the list does not match the circles in the picture');
    checked++;
  });
  assert.ok(checked >= 11, 'only ' + checked + ' numbered pictures were checked');
});

test('user guide: it says what Export and Save as HTML really call their files', () => {
  assert.equal(M.exportFileName('Q3 Plan', '2026-12-23'), 'q3-plan-2026-12-23.json');
  assert.ok(GUIDE().includes('q3-plan-2026-12-23.json'));
  assert.ok(GUIDE().includes('sample-roadmap.json'));
});
