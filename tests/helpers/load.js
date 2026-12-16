'use strict';
// Loads the app's PURE modules into Node so they can be unit-tested, using the SAME module list as the
// build. Only modules marked pure:true are loaded; they are run in an isolated context with no document,
// window or localStorage, so a pure module that touches the DOM fails its test instead of passing by accident.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.resolve(__dirname, '..', '..', 'src', 'app');

// Names a test may need from the modules. Add a name here when a new pure function is created.
function loadPure(extraNames) {
  const modules = require(path.join(APP, 'modules.js'));
  const pure = modules.filter((m) => m.pure);
  const src = pure.map((m) => fs.readFileSync(path.join(APP, m.file), 'utf8')).join('\n');

  // Collect every top-level function/var name so tests can reach them without the app exposing globals.
  const names = new Set(extraNames || []);
  for (const m of src.matchAll(/^(?:function|var|const|let)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);

  const code = `'use strict';\n${src}\n;({${[...names].map((n) => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',')}})`;
  const sandbox = Object.create(null); // deliberately empty: no document, window, localStorage, console
  return vm.runInNewContext(code, sandbox, { filename: 'app-pure-modules.js' });
}

module.exports = { loadPure, APP };
