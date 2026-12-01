import { readFileSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const approvedRef = process.env.CON2_APPROVED_DEV_REF;
if (!/^[a-z0-9]{20}$/.test(approvedRef ?? '')) {
  throw new Error('Renseigner la référence DEV confirmée par CON-2 avant la recette.');
}

const supabaseOrigin = `https://${approvedRef}.supabase.co`;
const frontendConfig = readFileSync(new URL('./supabase-config.js', import.meta.url), 'utf8');
const configuredUrls = [...frontendConfig.matchAll(
  /^\s*window\.SUPABASE_URL\s*=\s*["']([^"']+)["']\s*;?\s*$/gm
)];
if (configuredUrls.length !== 1 || configuredUrls[0][1] !== supabaseOrigin) {
  throw new Error('La configuration du frontend ne correspond pas au projet DEV approuvé.');
}

const baseURL = 'http://127.0.0.1:4174';
export default defineConfig({
  testDir: './integration/dev',
  outputDir: './test-results/dev-integration',
  reporter: [['list'], ['json', { outputFile: 'test-results/dev-integration.json' }]],
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: 'python3 -m http.server 4174 --bind 127.0.0.1',
    url: baseURL,
    reuseExistingServer: false,
  },
});
