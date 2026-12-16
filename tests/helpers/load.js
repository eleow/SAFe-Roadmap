'use strict';
// Loads the app's PURE modules into Node so they can be unit-tested, using the SAME module list as the
// build. Only modules marked pure:true are loaded; they are run in an isolated context with no document,
// window or localStorage, so a pure module that touches the DOM fails its test instead of passing by accident.
//
// Objects and arrays made inside that isolated context have different prototypes from the test's own, which
// makes assert.deepStrictEqual reject structurally identical values. So every function is wrapped: its
// arguments are copied into the sandbox and its result is copied back out as plain JSON-style values.
// (All app data is plain JSON, so nothing is lost. Functions that return undefined or throw behave as usual.)

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.resolve(__dirname, '..', '..', 'src', 'app');

// Copies a value across the boundary. JSON round trip keeps only plain data, which is all the app uses.
function toPlain(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function loadPure(extraNames) {
  const modules = require(path.join(APP, 'modules.js'));
  const pure = modules.filter((m) => m.pure);
  const src = pure.map((m) => fs.readFileSync(path.join(APP, m.file), 'utf8')).join('\n');

  // Collect every top-level function/var name so tests can reach them without the app exposing globals.
  const names = new Set(extraNames || []);
  for (const m of src.matchAll(/^(?:function|var|const|let)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);

  const code = `'use strict';\n${src}\n;({${[...names].map((n) => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',')}})`;
  const sandbox = Object.create(null); // deliberately empty: no document, window, localStorage, console
  const raw = vm.runInNewContext(code, sandbox, { filename: 'app-pure-modules.js' });

  const out = {};
  for (const [name, value] of Object.entries(raw)) {
    out[name] = typeof value === 'function'
      ? (...args) => toPlain(value(...args.map(toPlain)))
      : toPlain(value);
  }
  return out;
}

module.exports = { loadPure, APP };
