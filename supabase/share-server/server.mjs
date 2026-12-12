import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { scoreImage, width, height, portraitWidth, portraitHeight } from './score-image.mjs';

const quizOrigin = 'https://dev.congobrazza-quiz.com';
const quizUrl = quizOrigin + '/';
const { CBQ_SHARE_ORIGIN, CBQ_SHARE_DB = 'shares.sqlite', PORT = '8080' } = process.env;
// Bump this filename when the artwork changes to give social caches a new URL.
const imageVersion = 5;
const currentImageFile = `score-v${imageVersion}.png`;
const portraitImageFile = `score-portrait-v${imageVersion}.png`;
const shareOrigin = new URL(CBQ_SHARE_ORIGIN);
if (CBQ_SHARE_ORIGIN !== shareOrigin.origin || shareOrigin.protocol !== 'https:') {
  throw new Error('Configurer une origine HTTPS de partage.');
}

const db = new DatabaseSync(CBQ_SHARE_DB);
db.exec(`
  CREATE TABLE IF NOT EXISTS shares (
    token TEXT PRIMARY KEY, first_name TEXT NOT NULL, category TEXT NOT NULL,
    correct INTEGER NOT NULL, total INTEGER NOT NULL, average_seconds REAL NOT NULL
  )
`);
const insert = db.prepare('INSERT INTO shares VALUES (?, ?, ?, ?, ?, ?)');
const lookup = db.prepare('SELECT first_name, category, correct, total, average_seconds FROM shares WHERE token = ?');

async function readResult(request) {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 1024) return null;
  }

  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { first_name, category, correct, total, average_seconds, consent } = data;
  if (consent !== true || typeof first_name !== 'string' || first_name.length > 40 ||
      !/^\p{L}+(?:['’-]\p{L}+)*$/u.test(first_name) ||
      typeof category !== 'string' || !category.trim() || category.length > 80 ||
      !Number.isInteger(total) || total < 1 || total > 10 ||
      !Number.isInteger(correct) || correct < 0 || correct > total ||
      !Number.isFinite(average_seconds) || average_seconds < 0 || average_seconds > 20) return null;
  return { first_name, category: category.trim(), correct, total, average_seconds };
}

const pageStyle = 'body{margin:0;background:#071e39;color:#fff;font:1rem system-ui}main{max-width:75rem;margin:auto;padding:1rem}picture,img{display:block;width:100%;height:auto}img{margin:auto;max-width:56.25rem}@media(min-width:768px){img{max-width:75rem}}a{color:#ffdc62}';
const styleHash = createHash('sha256').update(pageStyle).digest('base64');

const headers = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': `default-src 'none'; img-src 'self'; style-src 'sha256-${styleHash}'; base-uri 'none'; frame-ancestors 'none'`,
};

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);

function html(result, page, image, portrait) {
  const { first_name, category, correct, total, average_seconds } = result;
  const title = `${first_name} a obtenu ${correct}/${total} à Congo Brazza Quiz !`;
  const time = Number(average_seconds).toLocaleString('fr-FR', { minimumFractionDigits: 1 });
  const description = `${first_name} · ${correct}/${total} · ${category} · Temps moyen par question ${time} s. Feras-tu mieux ?`;
  const alt = `Score de ${first_name} à Congo Brazza Quiz : ${correct}/${total}`;
  return `<!doctype html>
<html lang="fr" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta name="robots" content="noindex, nofollow, noarchive">
<link rel="canonical" href="${escape(page)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${escape(page)}">
<meta property="og:site_name" content="Congo Brazza Quiz">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_CG">
<meta property="og:image" content="${escape(image)}">
<meta property="og:image:secure_url" content="${escape(image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${width}">
<meta property="og:image:height" content="${height}">
<meta property="og:image:alt" content="${escape(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(title)}">
<meta name="twitter:description" content="${escape(description)}">
<meta name="twitter:image" content="${escape(image)}">
<meta name="twitter:image:alt" content="${escape(alt)}">
<style>${pageStyle}</style>
</head>
<body>
<main>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
<picture>
<source media="(min-width: 768px)" srcset="${escape(image)}" width="${width}" height="${height}">
<img src="${escape(portrait)}" alt="${escape(alt)}" width="${portraitWidth}" height="${portraitHeight}">
</picture>
<p><a href="${quizUrl}">Jouer à Congo Brazza Quiz</a></p>
</main>
</body>
</html>`;
}

const route = /^\/r\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\/(score(?:-portrait)?(?:-v[1-9]\d*)?\.png))?$/;
createServer(async (request, response) => {
  function send(status, body, type = 'text/plain; charset=utf-8', extra = {}) {
    response.writeHead(status, { ...headers, ...extra, 'Content-Type': type });
    response.end(request.method === 'HEAD' ? undefined : body);
  }

  // Match origin-form paths and use configured HTTPS origin for metadata.
  const path = request.url.split('?', 1)[0];
  if (path === '/r') {
    const cors = {
      'Access-Control-Allow-Origin': quizOrigin,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    if (request.headers.origin !== quizOrigin) return send(403, 'Origine refusée.');
    if (request.method === 'OPTIONS') return send(204, '', undefined, cors);
    if (request.method !== 'POST') return send(405, 'Méthode non autorisée.', undefined, { ...cors, Allow: 'POST, OPTIONS' });
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
      return send(415, 'Format non pris en charge.', undefined, cors);
    }
    try {
      const result = await readResult(request);
      if (!result) return send(400, 'Résultat invalide.', undefined, cors);
      const token = randomUUID();
      insert.run(token, result.first_name, result.category, result.correct, result.total, result.average_seconds);
      return send(201, JSON.stringify({ token }), 'application/json', cors);
    } catch {
      return send(503, 'Partage temporairement indisponible.', undefined, cors);
    }
  }
  const match = route.exec(path);
  if (!match) return send(404, 'Résultat introuvable.');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return send(405, 'Méthode non autorisée.', undefined, { Allow: 'GET, HEAD' });
  }

  const [, token, imagePath] = match;
  const page = `${shareOrigin.origin}/r/${token}`;
  const image = `${page}/${currentImageFile}`;
  const portrait = `${page}/${portraitImageFile}`;

  try {
    const result = lookup.get(token);
    if (!result) return send(404, 'Résultat introuvable.');
    if (imagePath) {
      const format = imagePath.startsWith('score-portrait') ? 'portrait' : 'og';
      return send(200, request.method === 'HEAD' ? undefined : await scoreImage(result, { format }), 'image/png', {
        'Access-Control-Allow-Origin': quizOrigin,
      });
    }
    return send(200, html(result, page, image, portrait), 'text/html; charset=utf-8');
  } catch {
    return send(503, 'Résultat temporairement indisponible.');
  }
}).listen(Number(PORT), '0.0.0.0');
