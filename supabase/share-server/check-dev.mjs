import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const dev = 'https://xbsequfhjqdcarsidxxa.supabase.co';
const {
  CBQ_DEV_SUPABASE_URL, CBQ_DEV_PUBLIC_KEY, CBQ_SHARE_ORIGIN,
  CBQ_DEV_OWNER_JWT, CBQ_DEV_OTHER_JWT, CBQ_DEV_FIXTURE_GAME,
  CBQ_DEV_EXPECTED_SCORE,
} = process.env;

assert.equal(CBQ_DEV_SUPABASE_URL, dev, 'Identité Supabase DEV');
const origin = new URL(CBQ_SHARE_ORIGIN);
assert.equal(origin.origin, CBQ_SHARE_ORIGIN);
assert.equal(origin.protocol, 'https:');
assert.ok(CBQ_DEV_PUBLIC_KEY && CBQ_DEV_OWNER_JWT && CBQ_DEV_OTHER_JWT);
assert.match(CBQ_DEV_FIXTURE_GAME ?? '', /^[0-9a-f-]{36}$/);
assert.match(CBQ_DEV_EXPECTED_SCORE ?? '', /^\d{1,2}\/\d{1,2}$/);

const options = { redirect: 'error', signal: AbortSignal.timeout(10000) };
const key = { apikey: CBQ_DEV_PUBLIC_KEY };
async function identity(jwt) {
  const response = await fetch(dev + '/auth/v1/user', {
    ...options, headers: { ...key, Authorization: `Bearer ${jwt}` },
  });
  assert.equal(response.status, 200);
  return (await response.json()).id;
}
assert.notEqual(await identity(CBQ_DEV_OWNER_JWT), await identity(CBQ_DEV_OTHER_JWT));

const payload = {
  p_game_id: CBQ_DEV_FIXTURE_GAME, p_first_name: 'Anne-Marie', p_consent: true,
};

function rpc(name, data, jwt) {
  const headers = { ...key, 'Content-Type': 'application/json' };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  return fetch(`${dev}/rest/v1/rpc/${name}`, {
    ...options, method: 'POST', headers, body: JSON.stringify(data),
  });
}

function create(jwt, changes = {}) {
  return rpc('create_solo_result_share', { ...payload, ...changes }, jwt);
}

const anonymous = await create();
assert.ok([401, 403, 404].includes(anonymous.status), `Création anonyme HTTP ${anonymous.status}`);
assert.equal((await create(CBQ_DEV_OTHER_JWT)).status, 404);
assert.equal((await create(CBQ_DEV_OWNER_JWT, { p_consent: false })).status, 400);
assert.equal((await create(CBQ_DEV_OWNER_JWT, { p_first_name: 'secret@example.test' })).status, 400);

const created = await create(CBQ_DEV_OWNER_JWT);
assert.equal(created.status, 200);
const token = await created.json();
assert.ok(typeof token === 'string' && token.length === 36 && token !== CBQ_DEV_FIXTURE_GAME);
console.log('Partage dédié créé. Inventorier et supprimer par game_id depuis le canal opérateur DEV.');

const retry = await create(CBQ_DEV_OWNER_JWT);
assert.equal(retry.status, 200);
assert.ok((await retry.json()) === token, 'Idempotence');
const publicFields = await rpc('read_solo_result_share', { p_token: token });
assert.equal(publicFields.status, 200);
const [row] = await publicFields.json();
assert.deepEqual(Object.keys(row).sort(), ['average_seconds', 'category', 'correct', 'first_name', 'total']);
assert.equal(`${row.correct}/${row.total}`, CBQ_DEV_EXPECTED_SCORE);

const result = `${origin.origin}/r/${token}`;
for (const agent of ['facebookexternalhit/1.1', 'WhatsApp/2.0']) {
  const response = await fetch(result, { ...options, headers: { 'User-Agent': agent } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  const html = await response.text();
  assert.ok(html.includes(`Anne-Marie a obtenu ${CBQ_DEV_EXPECTED_SCORE} à Congo Brazza Quiz !`));
  assert.ok(html.includes(`rel="canonical" href="${result}"`));
  assert.ok(html.includes(`property="og:image" content="${result}/score.png"`));
  for (const property of ['title', 'description', 'url', 'site_name', 'type', 'locale', 'image:width', 'image:height', 'image:alt']) {
    assert.ok(html.includes(`property="og:${property}"`), property);
  }
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(!/<script\b|@example\.test/.test(html) && !html.includes(CBQ_DEV_FIXTURE_GAME));
  console.log(`HTML brut ${agent} HTTP 200`);
}

const image = await fetch(`${result}/score.png`, options);
assert.equal(image.status, 200);
assert.equal(image.headers.get('content-type'), 'image/png');
const bytes = Buffer.from(await image.arrayBuffer());
assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
assert.equal(bytes.readUInt32BE(16), 1200);
assert.equal(bytes.readUInt32BE(20), 630);
const head = await fetch(result, { ...options, method: 'HEAD' });
assert.equal(head.status, 200);
assert.equal(await head.text(), '');
for (const path of ['/r/invalide', `/r/${randomUUID()}`, `/r/${randomUUID()}/score.png`]) {
  assert.equal((await fetch(origin.origin + path, options)).status, 404);
}
assert.equal((await fetch(result, { ...options, method: 'POST' })).status, 405);
console.log('PNG, HEAD, erreurs, refus et projection publique vérifiés.');
