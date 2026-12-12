import assert from 'node:assert/strict';

const origin = 'https://share-dev.congobrazza-quiz.com';
const quiz = 'https://dev.congobrazza-quiz.com';
const page = new URL(process.argv[2]);
assert.equal(page.origin, origin);
assert.match(page.pathname, /^\/r\/[0-9a-f-]{36}$/);

const headers = { 'User-Agent': 'facebookexternalhit/1.1' };
const response = await fetch(page, { headers, redirect: 'error' });
assert.equal(response.status, 200);
assert.match(response.headers.get('content-type'), /text\/html/);
const html = await response.text();
assert.ok(html.includes(`property="og:url" content="${page.href}"`));
assert.ok(html.includes(`href="${quiz}/"`));
assert.match(html, /property="og:title" content="[^"]+ a obtenu \d+\/\d+/);
assert.match(html, /property="og:description" content="[^"]+Feras-tu mieux/);

const imageURL = `${page.href}/score.png`;
assert.ok(html.includes(`property="og:image" content="${imageURL}"`));
const image = await fetch(imageURL, { headers, redirect: 'error' });
assert.equal(image.status, 200);
assert.equal(image.headers.get('content-type'), 'image/png');
const png = Buffer.from(await image.arrayBuffer());
assert.equal(png.readUInt32BE(16), 1200);
assert.equal(png.readUInt32BE(20), 630);
console.log('HTML Open Graph et PNG public 1200 × 630 vérifiés.');
