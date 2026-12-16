// Single source of truth for the app's source files and their order.
// Used by BOTH scripts/build.js (to assemble dist/) and tests/helpers/load.js (to load code in Node).
//
//   file  - path under src/app/
//   pure  - true: no DOM access, no browser globals. Pure modules are unit-tested in Node.
//           false: touches the page (document, window, localStorage ...). Only runs in the browser.
//
// Order matters: later files may use anything defined by earlier ones.
module.exports = [
  { file: 'dates.js', pure: true },
  { file: 'main.js', pure: false },
];
