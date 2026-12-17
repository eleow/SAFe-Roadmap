// Playwright config. Dev dependency only; never shipped. Run with: npm run test:e2e
// Browsers: Chromium, Firefox, WebKit, plus installed Edge when present (set E2E_EDGE=1 to include it).
const { defineConfig, devices } = require('@playwright/test');

const projects = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } }
];
if (process.env.E2E_EDGE) {
  projects.push({ name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge' } });
}

module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  fullyParallel: false,
  reporter: [['list']],
  projects
});
