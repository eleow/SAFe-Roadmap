'use strict';
// forms.js: the import dialog's HTML (summary, warning, error list, escaping).
const test = require('node:test');
const assert = require('node:assert/strict');
const { M, sample } = require('../helpers/fixtures');

const HOSTILE = '<img src=x onerror=alert(1)> "><script>alert(2)</script> \'-alert(3)-\' &amp;';
const tagsOf = (out) => [...new Set([...out.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]))].sort();

test('import dialog: a good file shows the title and the counts, the replace warning, and Cancel as well as the confirm button', () => {
  const d = sample();
  const out = M.importDialogHtml({ ok: true, data: d }, 'plan.json');
  assert.match(out, /Import this roadmap\?/);
  assert.ok(out.includes('plan.json'));
  assert.ok(out.includes(d.title));
  assert.match(out, new RegExp(d.pis.length + ' PIs'));
  assert.match(out, new RegExp(d.epics.length + ' epics'));
  assert.match(out, /replaces the roadmap on screen/);
  assert.match(out, /id="imp-cancel"/);
  assert.match(out, /id="imp-ok"/);
  assert.doesNotMatch(out, /id="imp-close"/);
});

test('import dialog: counts use the singular for one', () => {
  const d = sample();
  d.pis = d.pis.slice(0, 1);
  d.epics = d.epics.slice(0, 1);
  const out = M.importDialogHtml({ ok: true, data: d }, 'x.json');
  assert.match(out, /<li>1 PI<\/li>/);
  assert.match(out, /<li>1 epic<\/li>/);
});

test('import dialog: a bad file lists the first 10 problems, says how many more, changes nothing and has no confirm button', () => {
  const errors = Array.from({ length: 14 }, (_, i) => 'Problem ' + (i + 1));
  const out = M.importDialogHtml({ ok: false, errors }, 'bad.json');
  assert.match(out, /cannot be imported/);
  assert.equal((out.match(/<li>Problem /g) || []).length, 10);
  assert.ok(out.includes('Problem 10') && !out.includes('Problem 11'));
  assert.match(out, /and 4 more problems/);
  assert.match(out, /Nothing has been changed/);
  assert.match(out, /id="imp-close"/);
  assert.doesNotMatch(out, /id="imp-ok"/);
  const exactly = M.importDialogHtml({ ok: false, errors: errors.slice(0, 10) }, 'bad.json');
  assert.doesNotMatch(exactly, /more problem/);
  assert.match(M.importDialogHtml({ ok: false, errors: errors.slice(0, 11) }, 'b'), /and 1 more problem\./);
});

test('import dialog: text from the file (name, title, errors) is escaped and only our own markup appears', () => {
  const d = sample();
  d.title = HOSTILE;
  const good = M.importDialogHtml({ ok: true, data: d }, HOSTILE);
  const bad = M.importDialogHtml({ ok: false, errors: [HOSTILE] }, HOSTILE);
  for (const out of [good, bad]) {
    assert.doesNotMatch(out, /<img|<script/i);
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.deepEqual(tagsOf(out).filter((t) => !['h2', 'div', 'b', 'ul', 'li', 'button', 'span'].includes(t)), []);
  }
});

test('import: real parse results flow through (valid export, invalid JSON, wrong version)', () => {
  const d = sample();
  const ok = M.parseRoadmapText(M.exportJson(d));
  assert.equal(ok.ok, true);
  assert.match(M.importDialogHtml(ok, 'a.json'), /Import this roadmap/);
  const notJson = M.parseRoadmapText('not json');
  assert.match(M.importDialogHtml(notJson, 'a.json'), /not valid JSON/);
  const wrong = M.parseRoadmapText('{"version": 99}');
  assert.match(M.importDialogHtml(wrong, 'a.json'), /Unsupported or missing/);
});
