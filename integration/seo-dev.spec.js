import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const origin = `https://${readFileSync('CNAME', 'utf8').trim()}`;
const publicPaths = [
  '/', '/pages/mode.html', '/pages/categorie.html', '/pages/leaderboard.html',
  '/pages/multijoueur.html', '/pages/politique-confidentialite.html',
  '/pages/proposer-publicite.html', '/pages/proposer-question.html',
  '/pages/conditions-utilisation.html', '/pages/suppression-donnees.html', '/pages/mentions-legales.html', '/pages/regles-du-jeu.html',
];

test('le HTML brut expose des métadonnées uniques et les crawlers peuvent lire le DEV', async ({ request }) => {
  const crawler = { headers: { 'User-Agent': 'facebookexternalhit/1.1' }, maxRedirects: 0 };
  const titles = new Set();
  const descriptions = new Set();
  const imageURL = `${origin}/og/congo-brazza-quiz.png`;

  for (const path of publicPaths) {
    const response = await request.get(path, crawler);
    expect(response.status(), path).toBe(200);
    const head = (await response.text()).split('</head>')[0];
    const title = head.match(/<title>(.+)<\/title>/)?.[1];
    const description = head.match(/name="description" content="([^"]+)"/)?.[1];
    expect(title, path).toBeTruthy();
    expect(description, path).toBeTruthy();
    titles.add(title);
    descriptions.add(description);
    expect(head).toContain(`rel="canonical" href="${origin}${path}"`);
    for (const [property, value] of Object.entries({
      title, description, image: imageURL, url: `${origin}${path}`, type: 'website',
      site_name: 'Congo Brazza Quiz', locale: 'fr_CG', 'image:width': '1200', 'image:height': '630',
    })) {
      expect(head).toContain(`property="og:${property}" content="${value}"`);
    }
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
    expect(head).toContain('name="robots" content="noindex, follow"');
  }
  expect(titles.size).toBe(publicPaths.length);
  expect(descriptions.size).toBe(publicPaths.length);

  for (const page of ['dashboard', 'question-edit', 'questions']) {
    const response = await request.get(`/pages/admin/${page}.html`, crawler);
    expect(response.ok()).toBe(true);
    expect(await response.text()).toContain('name="robots" content="noindex, nofollow"');
  }

  const robots = await request.get('/robots.txt', crawler);
  expect(await robots.text()).toContain(`Allow: /\nSitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get('/sitemap.xml', crawler);
  expect(await sitemap.text()).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
  const image = await request.get(new URL(imageURL).pathname, crawler);
  expect(image.headers()['content-type']).toBe('image/png');
  const bytes = await image.body();
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
});
