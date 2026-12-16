#!/usr/bin/env node
'use strict';
// Assembles src/app/* into ONE self-contained HTML file: dist/safe-roadmap.html
// (no external requests, no dependencies, opens by double-click).
//
//   node scripts/build.js              build to dist/safe-roadmap.html
//   node scripts/build.js --out <file> build to a different file (used by the tests)
//
// The page-assembly logic is exported as build() so the tests can call it without writing files.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const APP = path.join(ROOT, 'src', 'app');
const SCRIPT_MARK = '/*__SCRIPT__*/';
const STYLES_MARK = '/*__STYLES__*/';

// Read a text file and normalise line endings so the output is identical on every machine.
function read(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

// Returns the finished HTML as a string. Throws a clear Error if anything is wrong.
function build(opts) {
  opts = opts || {};
  const appDir = opts.appDir || APP;
  const modules = opts.modules || require(path.join(appDir, 'modules.js'));
  const version = opts.version || require(path.join(ROOT, 'package.json')).version;

  const template = read(path.join(appDir, 'index.template.html'));
  const styles = read(path.join(appDir, 'styles.css'));

  // Each placeholder must appear exactly once, or the page would silently be missing its code or styles.
  for (const mark of [SCRIPT_MARK, STYLES_MARK]) {
    const n = template.split(mark).length - 1;
    if (n !== 1) throw new Error(`index.template.html must contain ${mark} exactly once (found ${n}).`);
  }

  if (!Array.isArray(modules) || modules.length === 0) throw new Error('modules.js lists no modules.');
  const seen = new Set();
  const parts = modules.map((m) => {
    if (!m || typeof m.file !== 'string') throw new Error('Every entry in modules.js needs a "file".');
    if (seen.has(m.file)) throw new Error(`modules.js lists ${m.file} twice.`);
    seen.add(m.file);
    const full = path.join(appDir, m.file);
    if (!fs.existsSync(full)) throw new Error(`modules.js lists ${m.file} but the file does not exist.`);
    return `// ===== ${m.file} =====\n` + read(full).replace(/\s+$/, '') + '\n';
  });

  // The whole app runs inside one function: no accidental globals, and 'use strict' applies to all of it.
  const script =
    "(function () {\n'use strict';\n" +
    `var APP_VERSION = ${JSON.stringify(version)};\n\n` +
    parts.join('\n') +
    '})();';

  // A literal "</script" inside the code would end the page's <script> early and break everything.
  if (/<\/script/i.test(script)) {
    throw new Error('Source code contains "</script". Write it as "<\\/script" so it cannot end the page script early.');
  }
  if (/<!--/.test(script)) {
    throw new Error('Source code contains "<!--", which is unsafe inside an inline script. Rewrite it.');
  }
  if (/\/\*__(SCRIPT|STYLES)__\*\//.test(script) || /\/\*__(SCRIPT|STYLES)__\*\//.test(styles)) {
    throw new Error('Source contains a build placeholder marker. Remove it.');
  }

  // Use function replacers so "$&", "$1" etc. inside the code are never treated as replacement patterns.
  const html = template
    .replace(STYLES_MARK, () => styles.replace(/\s+$/, ''))
    .replace(SCRIPT_MARK, () => script);

  if (html.includes(SCRIPT_MARK) || html.includes(STYLES_MARK)) {
    throw new Error('A placeholder is still present in the output.');
  }
  return html;
}

function main(argv) {
  let out = path.join(ROOT, 'dist', 'safe-roadmap.html');
  const i = argv.indexOf('--out');
  if (i !== -1) {
    if (!argv[i + 1]) throw new Error('--out needs a file path.');
    out = path.resolve(argv[i + 1]);
  }
  const html = build();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
  console.log(`Built ${path.relative(ROOT, out)} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error('Build failed: ' + e.message);
    process.exit(1);
  }
}

module.exports = { build };
