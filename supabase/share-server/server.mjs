import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { formatAverageTime, scoreImage, width, height } from './score-image.mjs';

const quizOrigin = 'https://dev.congobrazza-quiz.com';
const quizUrl = quizOrigin + '/';
const { CBQ_INVITATION_DEV_KEY, CBQ_SHARE_ORIGIN, CBQ_SHARE_DB = 'shares.sqlite', PORT = '8080' } = process.env;
// Bump this filename when the artwork changes to give social caches a new URL.
const imageVersion = 7;
const currentImageFile = `score-v${imageVersion}.png`;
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

const pageStyle = `
body{margin:0;background:#071e39;color:#fff;font:1rem system-ui}
main{max-width:75rem;margin:auto;padding:1rem}
.result-card{position:relative;max-width:56.25rem;margin:auto}
.result-card img{display:block;width:100%;height:auto}
.result-card-play{position:absolute;inset:80% 21.5% 10.5%;border-radius:100vmax}
.result-card-play:focus-visible{outline:3px solid white;outline-offset:3px}
a{color:#ffdc62}
`;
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

function html(result, page, image) {
  const { first_name, category, correct, total, average_seconds } = result;
  const title = `${first_name} a obtenu ${correct}/${total} à Congo Brazza Quiz !`;
  const time = formatAverageTime(average_seconds);
  const description = `${first_name} · ${correct}/${total} · ${category} · Temps moyen par question ${time}. Feras-tu mieux ?`;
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
<div class="result-card">
<img src="${escape(image)}" alt="${escape(alt)}" width="${width}" height="${height}">
<a class="result-card-play" href="${quizUrl}" aria-label="Relève le défi !"></a>
</div>
<p><a href="${quizUrl}">Jouer à Congo Brazza Quiz</a></p>
</main>
</body>
</html>`;
}

const invitationRoute = /^\/i\/([A-F0-9]{10})$/;
const invitationImagePath = '/i/congo-brazza-quiz-v1.png';
const invitationImage = readFileSync(new URL('../../og/congo-brazza-quiz.png', import.meta.url));
const invitationWidth = invitationImage.readUInt32BE(16);
const invitationHeight = invitationImage.readUInt32BE(20);
const invitationRpc = 'https://xbsequfhjqdcarsidxxa.supabase.co/rest/v1/rpc/mp_invitation';
let invitationWindow = 0;
let remainingLookups = 0;

function allowInvitationLookup() {
  const now = Date.now();
  if (now >= invitationWindow) {
    invitationWindow = now + 60_000;
    remainingLookups = 240;
  }
  if (remainingLookups === 0) return false;
  remainingLookups--;
  return true;
}

async function lookupInvitation(code) {
  const response = await fetch(invitationRpc, {
    method: 'POST',
    headers: {
      apikey: CBQ_INVITATION_DEV_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_code: code }),
    signal: AbortSignal.timeout(3000),
  });
  const preview = await response.json();
  if (!response.ok) {
    if (preview.message === 'MP_NOT_FOUND') return null;
    throw new Error('RPC invitation indisponible');
  }
  return preview;
}

function invitationHtml(code, { host_name, category, mode }) {
  const title = 'Invitation à Congo Brazza Quiz';
  const description = `${host_name ? host_name + ' vous invite' : 'Rejoignez une partie'} · ${category} · ${mode === 'room' ? 'Salle' : 'Réseau'}`;
  const page = shareOrigin.origin + '/i/' + code;
  const image = shareOrigin.origin + invitationImagePath;
  const join = quizOrigin + '/pages/multijoueur.html?code=' + code;
  const alt = 'Logo officiel de Congo Brazza Quiz';
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, noarchive">
<title>${escape(title)}</title>
<link rel="canonical" href="${escape(page)}">
<meta property="og:url" content="${escape(page)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_CG">
<meta property="og:site_name" content="Congo Brazza Quiz">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${escape(image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="${escape(alt)}">
<meta property="og:image:width" content="${invitationWidth}">
<meta property="og:image:height" content="${invitationHeight}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(title)}">
<meta name="twitter:description" content="${escape(description)}">
<meta name="twitter:image" content="${escape(image)}">
<meta name="twitter:image:alt" content="${escape(alt)}">
<style>${pageStyle}</style>
</head><body><main>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
<p><a href="${escape(join)}">Rejoindre la partie</a></p>
</main></body></html>`;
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
  const invitation = invitationRoute.exec(path);
  if (invitation || path === invitationImagePath) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return send(405, 'Méthode non autorisée.', undefined, { Allow: 'GET, HEAD' });
    }
    if (path === invitationImagePath) {
      return send(200, invitationImage, 'image/png', {
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Length': invitationImage.length,
      });
    }
    if (!CBQ_INVITATION_DEV_KEY) return send(503, 'Invitations temporairement indisponibles.');
    if (!allowInvitationLookup()) {
      return send(429, 'Trop de demandes.', undefined, { 'Retry-After': '60' });
    }
    try {
      const [, code] = invitation;
      const preview = await lookupInvitation(code);
      if (!preview) return send(404, 'Invitation introuvable.');
      return send(200, invitationHtml(code, preview), 'text/html; charset=utf-8');
    } catch {
      return send(503, 'Invitations temporairement indisponibles.');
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

  try {
    const result = lookup.get(token);
    if (!result) return send(404, 'Résultat introuvable.');
    if (imagePath) {
      return send(200, request.method === 'HEAD' ? undefined : await scoreImage(result), 'image/png', {
        'Access-Control-Allow-Origin': quizOrigin,
      });
    }
    return send(200, html(result, page, image), 'text/html; charset=utf-8');
  } catch {
    return send(503, 'Résultat temporairement indisponible.');
  }
}).listen(Number(PORT), '0.0.0.0');
