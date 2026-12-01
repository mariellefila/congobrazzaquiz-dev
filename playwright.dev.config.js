import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4174';

export default defineConfig({
  testDir: './integration',
  workers: 1,
  outputDir: 'test-results/dev',
  reporter: [['list'], ['json', { outputFile: 'test-results/dev-integration.json' }]],
  use: {
    baseURL,
    browserName: 'chromium',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'python3 -m http.server 4174 --bind 127.0.0.1',
    url: baseURL,
    reuseExistingServer: false,
  },
});
