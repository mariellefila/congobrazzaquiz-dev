import { createServer } from 'node:http';
import { scoreImage, width, height } from './score-image.mjs';

const devOrigin = 'https://xbsequfhjqdcarsidxxa.supabase.co';
const quizUrl = 'https://dev.congobrazza-quiz.com/';
const { CBQ_DEV_SUPABASE_URL, CBQ_DEV_PUBLIC_KEY, CBQ_SHARE_ORIGIN, PORT = '8080' } = process.env;

const shareOrigin = new URL(CBQ_SHARE_ORIGIN ?? 'https://localhost');
if (CBQ_DEV_SUPABASE_URL !== devOrigin || !CBQ_DEV_PUBLIC_KEY ||
    CBQ_SHARE_ORIGIN !== shareOrigin.origin || shareOrigin.protocol !== 'https:') {
  throw new Error('Configurer le projet Supabase DEV confirmé et une origine HTTPS de partage.');
}

const headers = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
};

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);

function html(result, page, image) {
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
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${width}">
<meta property="og:image:height" content="${height}">
<meta property="og:image:alt" content="${escape(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(title)}">
<meta name="twitter:description" content="${escape(description)}">
<meta name="twitter:image" content="${escape(image)}">
<meta name="twitter:image:alt" content="${escape(alt)}">
</head>
<body>
<main>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
<img src="${escape(image)}" alt="${escape(alt)}" width="${width}" height="${height}">
<p><a href="${quizUrl}">Jouer à Congo Brazza Quiz</a></p>
</main>
</body>
</html>`;
}

async function lookup(token) {
  const upstream = await fetch(`${devOrigin}/rest/v1/rpc/read_solo_result_share`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: { apikey: CBQ_DEV_PUBLIC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  if (!upstream.ok) throw new Error(`Supabase HTTP ${upstream.status}`);
  const [result] = await upstream.json();
  return result;
}

const route = /^\/r\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(\/score\.png)?$/;
createServer(async (request, response) => {
  function send(status, body, type = 'text/plain; charset=utf-8', extra = {}) {
    response.writeHead(status, { ...headers, ...extra, 'Content-Type': type });
    response.end(request.method === 'HEAD' ? undefined : body);
  }

  // Match origin-form paths and use configured HTTPS origin for metadata.
  const path = request.url.split('?', 1)[0];
  const match = route.exec(path);
  if (!match) return send(404, 'Résultat introuvable.');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return send(405, 'Méthode non autorisée.', undefined, { Allow: 'GET, HEAD' });
  }

  const [, token, imagePath] = match;
  const page = `${shareOrigin.origin}/r/${token}`;
  const image = `${page}/score.png`;

  try {
    const result = await lookup(token);
    if (!result) return send(404, 'Résultat introuvable.');
    if (imagePath) {
      return send(200, request.method === 'HEAD' ? undefined : scoreImage(result.correct, result.total), 'image/png');
    }
    return send(200, html(result, page, image), 'text/html; charset=utf-8');
  } catch {
    return send(503, 'Résultat temporairement indisponible.');
  }
}).listen(Number(PORT), '127.0.0.1');
