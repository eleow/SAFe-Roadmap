'use strict';
// Developer tool: writes docs/sample-roadmap.json, a roadmap file to try Import with. It is the app's own sample
// roadmap (PI 07 to PI 12, five funding sources, epics, features, enablers, milestones), written by the app's own
// exportJson(), so it is always in the current file format and always passes the importer.
//
//   node scripts/sample-json.js          writes docs/sample-roadmap.json
//   node scripts/sample-json.js --check  fails if the file on disk is out of date (used by a unit test)
const fs = require('fs');
const path = require('path');
const { loadPure } = require('../tests/helpers/load');

const OUT = path.resolve(__dirname, '..', 'docs', 'sample-roadmap.json');

function buildJson() {
  const M = loadPure();
  const data = M.sampleRoadmap();
  data.title = 'Sample roadmap';
  return M.exportJson(data);
}

if (require.main === module) {
  const text = buildJson();
  if (process.argv.includes('--check')) {
    const onDisk = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (onDisk !== text) { console.error('docs/sample-roadmap.json is out of date: run node scripts/sample-json.js'); process.exit(1); }
    console.log('docs/sample-roadmap.json is up to date');
  } else {
    fs.writeFileSync(OUT, text);
    console.log('wrote ' + path.relative(process.cwd(), OUT) + ' (' + text.length + ' bytes)');
  }
}

module.exports = { buildJson, OUT };
