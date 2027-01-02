// Single source of truth for the app's source files and their order.
// Used by BOTH scripts/build.js (to assemble dist/) and tests/helpers/load.js (to load code in Node).
//
//   file  - path under src/app/
//   pure  - true: no DOM access, no browser globals. Pure modules are unit-tested in Node.
//           false: touches the page (document, window, localStorage ...). Only runs in the browser.
//
// Order matters: later files may use anything defined by earlier ones.
module.exports = [
  { file: 'constants.js', pure: true },
  { file: 'dates.js', pure: true },
  { file: 'pis.js', pure: true },
  { file: 'rules.js', pure: true },
  { file: 'selectors.js', pure: true },
  { file: 'ops.js', pure: true },
  { file: 'serialize.js', pure: true },
  { file: 'sample.js', pure: true },
  { file: 'format.js', pure: true },
  { file: 'themes.js', pure: true },
  { file: 'layout.js', pure: true },
  { file: 'settings.js', pure: true },
  { file: 'render.js', pure: true },
  { file: 'drag.js', pure: true },
  { file: 'history.js', pure: true },
  { file: 'inspect.js', pure: true },
  { file: 'forms.js', pure: true },
  { file: 'persist.js', pure: true },
  { file: 'storage.js', pure: false },
  { file: 'dialogs.js', pure: false },
  { file: 'main.js', pure: false },
];
