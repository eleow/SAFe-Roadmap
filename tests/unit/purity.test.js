'use strict';
// Guards the "pure modules stay pure" rule from docs/implementation-plan.md section 3.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { APP } = require('../helpers/load');

const modules = require(path.join(APP, 'modules.js'));
const BROWSER_ONLY = /\b(document|window|localStorage|sessionStorage|navigator|location|alert|confirm|prompt|requestAnimationFrame|setTimeout|setInterval|fetch|XMLHttpRequest|FileReader|Blob|URL|HTMLElement)\b/;

// Strip comments and strings so a word in a comment or message does not count as code.
function codeOnly(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, '""');
}

test('modules.js is well formed', () => {
  assert.ok(Array.isArray(modules) && modules.length > 0);
  const files = modules.map((m) => m.file);
  assert.equal(new Set(files).size, files.length, 'duplicate file in modules.js');
  for (const m of modules) {
    assert.equal(typeof m.pure, 'boolean', `${m.file} needs pure: true or false`);
    assert.ok(fs.existsSync(path.join(APP, m.file)), `${m.file} is listed but missing`);
  }
});

test('every .js file in src/app is listed in modules.js (so it is built and tested)', () => {
  const onDisk = fs.readdirSync(APP).filter((f) => f.endsWith('.js') && f !== 'modules.js');
  const listed = new Set(modules.map((m) => m.file));
  for (const f of onDisk) assert.ok(listed.has(f), `${f} exists in src/app but is not in modules.js`);
});

test('pure modules do not use browser-only APIs', () => {
  for (const m of modules.filter((x) => x.pure)) {
    const code = codeOnly(fs.readFileSync(path.join(APP, m.file), 'utf8'));
    const hit = code.match(BROWSER_ONLY);
    assert.equal(hit, null, `${m.file} is marked pure but uses ${hit && hit[0]}`);
  }
});
