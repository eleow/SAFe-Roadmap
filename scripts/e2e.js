// Builds dist/safe-roadmap.html, then runs the Playwright tests against it. Usage: npm run test:e2e [-- playwright args]
const { spawnSync } = require('child_process');
const run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });

if (run('node', ['scripts/build.js']).status !== 0) process.exit(1);
process.exit(run('npx', ['playwright', 'test', ...process.argv.slice(2)]).status || 0);
