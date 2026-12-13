import { expect, test } from '@playwright/test';
import { formatAverageTime, scoreImage } from '../supabase/share-server/score-image.mjs';

const result = {
  first_name: 'Marielle', category: 'Géographie', correct: 9, total: 10, average_seconds: 2.924,
};

test('rend la maquette carrée et personnalisée avec le moteur du serveur DEV', async ({}, testInfo) => {
  const png = await scoreImage(result);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 1200]);
  expect(png.length).toBeLessThan(600_000);
  const differentScore = await scoreImage({ ...result, correct: 3 });
  expect(png.equals(differentScore)).toBe(false);
  await testInfo.attach('carte-carrée', { body: png, contentType: 'image/png' });
});

test('arrondit le temps moyen à une décimale, même pour un nombre entier', () => {
  expect(formatAverageTime(2.924)).toBe('2,9 s');
  expect(formatAverageTime(3)).toBe('3,0 s');
});

async function withOfflineShareServer(run) {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'cbq-share-'));
  const database = join(directory, 'shares.sqlite');
  const origin = 'https://share-fixture.example';
  const quiz = 'https://dev.congobrazza-quiz.com';
  const source = `
    import { Server, Socket } from 'node:net';
    const listen = Server.prototype.listen;
    Server.prototype.listen = function () {
      return listen.call(this, 0, '127.0.0.1', () => process.stdout.write(String(this.address().port)));
    };
    Socket.prototype.connect = globalThis.fetch = () => { process.exit(91); };
    await import('./supabase/share-server/server.mjs');
  `;
  const server = spawn(process.execPath, ['--input-type=module', '-e', source], {
    env: { CBQ_SHARE_ORIGIN: origin, CBQ_SHARE_DB: database },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(server, 'close');
  try {
    const port = await Promise.race([
      once(server.stdout, 'data').then(([data]) => Number(String(data).trim())),
      closed.then(([status]) => { throw new Error('Serveur de test arrêté (' + status + ')'); }),
    ]);
    await run({ local: 'http://127.0.0.1:' + port, quiz, origin, database });
    expect(server.exitCode).toBeNull();
  } finally {
    server.kill();
    await closed;
    await rm(directory, { recursive: true, force: true });
  }
}

test('publie et expire une invitation SQLite avec les connexions sortantes bloquées', async ({ request }) => {
  await withOfflineShareServer(async ({ local, quiz, origin, database }) => {
    const { DatabaseSync } = await import('node:sqlite');
    const code = 'A1B2C3D4E5';
    const payload = { code, category: 'Géographie', mode: 'network', consent: true, host_name: 'Test < &' };
    const publish = (data, origin = quiz) => request.post(local + '/i', { headers: { Origin: origin }, data });
    const preflight = await request.fetch(local + '/i', { method: 'OPTIONS', headers: { Origin: quiz } });
    expect(preflight.status()).toBe(204);
    expect(preflight.headers()['access-control-allow-origin']).toBe(quiz);
    expect((await publish(payload, 'https://other.example')).status()).toBe(403);
    for (const invalid of [
      { consent: false }, { code: 'INVALIDE' }, { category: 'x'.repeat(81) }, { mode: 'solo' },
      { host_name: 'private@example.test' }, { projection_token: 'fixture' },
    ]) {
      expect((await publish({ ...payload, ...invalid })).status()).toBe(400);
    }
    const created = await publish(payload);
    expect(created.status()).toBe(201);
    const { token, expires_at } = await created.json();
    expect(Date.parse(expires_at) - Date.now()).toBeGreaterThan(59 * 60_000);
    expect(Date.parse(expires_at) - Date.now()).toBeLessThanOrEqual(60 * 60_000);
    const invitation = '/i/' + token;
    const headers = { 'User-Agent': 'facebookexternalhit/1.1' };
    const get = await request.get(local + invitation, { headers });
    expect(get.status()).toBe(200);
    expect(get.headers()['cache-control']).toBe('no-store');
    const page = await get.text();
    expect(page).toContain(`rel="canonical" href="${origin + invitation}"`);
    expect(page).toContain('Test &lt; &amp; vous invite');
    expect(page).toContain(`${quiz}/pages/multijoueur.html?code=${code}`);
    expect(page).toContain('name="twitter:card"');
    const image = new URL(page.match(/property="og:image" content="([^"]+)"/)[1]);
    expect(image.origin).toBe(origin);
    const png = await request.get(local + image.pathname, { headers });
    const data = await png.body();
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toBe('image/png');
    expect(png.headers()['cache-control']).toContain('immutable');
    expect(page).toContain(`property="og:image:width" content="${data.readUInt32BE(16)}"`);
    expect(page).toContain(`property="og:image:height" content="${data.readUInt32BE(20)}"`);
    for (const route of [invitation, image.pathname]) {
      const head = await request.head(local + route, { headers });
      expect(head.status()).toBe(200);
      expect(await head.body()).toHaveLength(0);
    }
    expect((await request.get(local + '/i/1234567890')).status()).toBe(404);

    const nameless = await (await publish({ ...payload, host_name: null })).json();
    expect(nameless.token).not.toBe(token);
    const namelessHtml = await (await request.get(local + '/i/' + nameless.token)).text();
    expect(namelessHtml).toContain('Rejoignez une partie');
    expect(namelessHtml).not.toContain('Test &lt; &amp;');
    const db = new DatabaseSync(database);
    try {
      expect(db.prepare('SELECT code, host_name FROM invitations WHERE token = ?').get(token)).toEqual({
        code, host_name: payload.host_name,
      });
      db.prepare('UPDATE invitations SET expires_at = 0 WHERE token = ?').run(token);
    } finally {
      db.close();
    }
    expect((await request.get(local + invitation)).status()).toBe(404);
    expect((await request.head(local + invitation)).status()).toBe(404);
  });
});

test('conserve la création, le HTML et les images du score avec les connexions sortantes bloquées', async ({ request }) => {
  await withOfflineShareServer(async ({ local, quiz }) => {
    const solo = await request.post(local + '/r', {
      headers: { Origin: quiz }, data: { ...result, consent: true },
    });
    expect(solo.status()).toBe(201);
    const { token } = await solo.json();
    const card = await request.get(local + '/r/' + token);
    expect(card.status()).toBe(200);
    expect(await card.text()).toContain('Marielle a obtenu 9/10');
    const score = '/r/' + token;
    for (const path of [score, score + '/score.png', score + '/score-portrait.png']) {
      expect((await request.head(local + path)).status()).toBe(200);
    }
    const png = await request.get(local + score + '/score.png');
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toBe('image/png');
  });
});
