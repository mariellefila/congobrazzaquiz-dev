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

test('sert l’invitation et le partage solo sur le même serveur local', async ({ request }) => {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const origin = 'https://share-dev.congobrazza-quiz.com';
  const quiz = 'https://dev.congobrazza-quiz.com';
  const code = 'A1B2C3D4E5';
  // Keep the HTTP server and artwork real. The invitation lookup is a local fixture.
  const source = `
    import { Server } from 'node:net';
    const listen = Server.prototype.listen;
    Server.prototype.listen = function () {
      return listen.call(this, 0, '127.0.0.1', () => process.stdout.write(String(this.address().port)));
    };
    globalThis.fetch = async (url, options) => {
      if (!url.endsWith('/rest/v1/rpc/mp_invitation')) throw new Error('Requête inattendue');
      if (JSON.parse(options.body).p_code !== '${code}') {
        return Response.json({ message: 'MP_NOT_FOUND' }, { status: 400 });
      }
      return Response.json({ host_name: 'Test < &', category: 'Géographie', mode: 'network' });
    };
    await import('./supabase/share-server/server.mjs');
  `;
  const server = spawn(process.execPath, ['--input-type=module', '-e', source], {
    env: { ...process.env, CBQ_SHARE_ORIGIN: origin, CBQ_SHARE_DB: ':memory:', CBQ_INVITATION_DEV_KEY: 'fixture' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(server, 'close');
  try {
    const port = await Promise.race([
      once(server.stdout, 'data').then(([data]) => Number(String(data).trim())),
      closed.then(([status]) => { throw new Error('Serveur de test arrêté (' + status + ')'); }),
    ]);
    const local = 'http://127.0.0.1:' + port;
    const invitation = '/i/' + code;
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

    const solo = await request.post(local + '/r', {
      headers: { Origin: quiz }, data: { ...result, consent: true },
    });
    expect(solo.status()).toBe(201);
    const { token } = await solo.json();
    const card = await request.get(local + '/r/' + token);
    expect(card.status()).toBe(200);
    expect(await card.text()).toContain('Marielle a obtenu 9/10');
    expect((await request.get(local + '/r/' + token + '/score.png')).status()).toBe(200);
  } finally {
    server.kill();
    await closed;
  }
});
