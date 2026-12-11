import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4190';

export default defineConfig({
  testDir: './integration',
  testMatch: ['seo-dev.spec.js', 'solo-card-dev.spec.js'],
  outputDir: 'artifacts/dev-integration/con-10/evidence',
  reporter: [
    ['list'],
    ['json', { outputFile: 'artifacts/dev-integration/con-10/static.json' }],
    ['html', { outputFolder: 'artifacts/dev-integration/con-10/static-html', open: 'never' }],
  ],
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: 'python3 -m http.server 4190 --bind 127.0.0.1',
    url: baseURL,
  },
});
