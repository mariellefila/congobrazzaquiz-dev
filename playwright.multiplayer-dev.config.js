import { defineConfig } from '@playwright/test';

const published = process.env.CON12_PUBLISHED_DEV === '1';
const baseURL = published ? 'https://dev.congobrazza-quiz.com' : 'http://127.0.0.1:4175';

export default defineConfig({
  testDir: './integration',
  testMatch: 'multiplayer.dev.js',
  workers: 1,
  timeout: 360_000,
  outputDir: 'artifacts/dev-integration/multiplayer/evidence',
  reporter: [
    ['list'],
    ['json', { outputFile: 'artifacts/dev-integration/multiplayer/results.json' }],
    ['html', { outputFolder: 'artifacts/dev-integration/multiplayer/html', open: 'never' }],
  ],
  use: { baseURL, browserName: 'chromium', trace: 'off' },
  webServer: published ? undefined : {
    command: 'python3 -m http.server 4175 --bind 127.0.0.1',
    url: baseURL,
    reuseExistingServer: false,
  },
});
