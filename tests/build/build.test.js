'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { build } = require('../../scripts/build');

const ROOT = path.resolve(__dirname, '..', '..');
const html = build();

test('output is a complete, single, self-contained HTML document', () => {
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<\/html>\s*$/);
  // Outside the code itself: the code script, the built-in data block and the tiny theme-boot script (it sets the
  // theme before the first paint), nothing else.
  const page = html.replace(/<script>\n[\s\S]*\n<\/script>/, '<script></script>');
  assert.equal((page.match(/<script>/g) || []).length, 1, 'exactly one code <script>');
  assert.equal((page.match(/<script\b/g) || []).length, 3, 'the code script, the built-in data block and the theme-boot script');
  assert.equal((page.match(/<\/script>/g) || []).length, 3, 'three </script>');
  assert.equal((html.match(/<style\b/g) || []).length, 1, 'exactly one <style>');
});

test('no external requests: nothing loads from a URL', () => {
  assert.doesNotMatch(html, /<link\b[^>]*\bhref\s*=/i, 'no <link href>');
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i, 'no <script src>');
  assert.doesNotMatch(html, /<img\b[^>]*\bsrc\s*=\s*["']?https?:/i, 'no remote images');
  assert.doesNotMatch(html, /@import|url\(\s*["']?https?:/i, 'no CSS imports or remote urls');
  assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest)\s*\(/, 'no network calls');
});

test('placeholders are replaced and every module is included, in order', () => {
  assert.ok(!html.includes('/*__SCRIPT__*/') && !html.includes('/*__STYLES__*/'));
  const modules = require('../../src/app/modules.js');
  let last = -1;
  for (const m of modules) {
    const at = html.indexOf(`// ===== ${m.file} =====`);
    assert.ok(at > last, `${m.file} missing or out of order`);
    last = at;
  }
});

test('the version from package.json is baked in', () => {
  const v = require('../../package.json').version;
  assert.ok(html.includes(`var APP_VERSION = ${JSON.stringify(v)};`));
});

test('the released page has an empty built-in data block before the code, and the code never contains its opening text', () => {
  const open = '<script type="application/json" id="embedded-data">';
  assert.equal(html.split(open).length - 1, 1, 'exactly one block, with no file ID');
  assert.ok(html.indexOf(open + '</script>') !== -1, 'the block is empty');
  assert.ok(html.indexOf(open) < html.indexOf('<script>\n'), 'the block comes before the code');
  const { M } = require('../helpers/fixtures');
  const found = M.findBuiltIn(html);
  assert.ok(found, 'Save as HTML can find the block in the released page');
  assert.equal(found.text, '');
  assert.equal(found.fileId, '');
});

test('the built script is valid JavaScript', () => {
  const script = html.match(/<script>\n([\s\S]*)\n<\/script>/)[1];
  assert.doesNotThrow(() => new Function(script));
});

test('building twice gives identical output (deterministic)', () => {
  assert.equal(build(), build());
});

test('dist file written by the CLI matches build()', () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'safe-build-')), 'out.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build.js'), '--out', out], { encoding: 'utf8' });
  assert.equal(fs.readFileSync(out, 'utf8'), html);
  fs.rmSync(path.dirname(out), { recursive: true, force: true });
});

// ---- failure cases: the build must refuse to produce a broken page ----
function fixture(files, modules, template) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-fix-'));
  const t = template === undefined ? '<!DOCTYPE html><html><head><style>\n/*__STYLES__*/\n</style></head><body><script>\n/*__SCRIPT__*/\n</script></body></html>' : template;
  fs.writeFileSync(path.join(dir, 'index.template.html'), t);
  fs.writeFileSync(path.join(dir, 'styles.css'), 'body{}');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return { appDir: dir, modules, version: '9.9.9' };
}

test('refuses source containing a literal </script', () => {
  const o = fixture({ 'a.js': 'var s = "</script>";' }, [{ file: 'a.js', pure: true }]);
  assert.throws(() => build(o), /<\/script/);
});

test('refuses source containing <!--', () => {
  const o = fixture({ 'a.js': 'var s = "<!--";' }, [{ file: 'a.js', pure: true }]);
  assert.throws(() => build(o), /<!--/);
});

test('refuses a module that is listed but missing', () => {
  const o = fixture({}, [{ file: 'nope.js', pure: true }]);
  assert.throws(() => build(o), /does not exist/);
});

test('refuses a module listed twice', () => {
  const o = fixture({ 'a.js': 'var a=1;' }, [{ file: 'a.js', pure: true }, { file: 'a.js', pure: true }]);
  assert.throws(() => build(o), /twice/);
});

test('refuses an empty module list', () => {
  const o = fixture({}, []);
  assert.throws(() => build(o), /no modules/);
});

test('refuses a template with a missing or duplicated placeholder', () => {
  const none = fixture({ 'a.js': 'var a=1;' }, [{ file: 'a.js', pure: true }], '<html><style>/*__STYLES__*/</style></html>');
  assert.throws(() => build(none), /__SCRIPT__/);
  const two = fixture({ 'a.js': 'var a=1;' }, [{ file: 'a.js', pure: true }], '<html><style>/*__STYLES__*/</style><script>/*__SCRIPT__*//*__SCRIPT__*/</script></html>');
  assert.throws(() => build(two), /__SCRIPT__.*exactly once|exactly once/);
});

test('replacement patterns such as $& and $1 in source code are kept literally', () => {
  const o = fixture({ 'a.js': "var s = 'cost: $& $1 $$ $`';" }, [{ file: 'a.js', pure: true }]);
  assert.ok(build(o).includes("var s = 'cost: $& $1 $$ $`';"));
});
