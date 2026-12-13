import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

const project = 'xbsequfhjqdcarsidxxa';
const frontend = '/pages/multijoueur.html';
const config = { window: {} };
runInNewContext(readFileSync('supabase-config.js', 'utf8'), config);

function devClient() {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = config.window;
  if (SUPABASE_URL !== `https://${project}.supabase.co` || !SUPABASE_ANON_KEY) {
    throw new Error('Le frontend doit cibler le projet Supabase DEV approuvé.');
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

test.beforeAll(async () => {
  const { error } = await devClient().rpc('mp_projection', {
    p_game_id: '00000000-0000-0000-0000-000000000000',
    p_token: 'invalid',
  });
  expect(error?.message === 'MP_NOT_FOUND' || error?.message === 'MP_FORBIDDEN',
    `RPC DEV indisponible ou contrôle inattendu (${error?.code ?? 'réponse acceptée'}).`).toBe(true);
});

async function authenticatedPage(browser, baseURL, index, viewport) {
  const email = process.env[`CON6_TEST_EMAIL_${index}`];
  const password = process.env[`CON6_TEST_PASSWORD_${index}`];
  if (!email || !password) throw new Error(`Compte DEV dédié ${index} requis.`);
  const client = devClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`Connexion DEV impossible pour le compte dédié ${index}.`);
  const context = await browser.newContext({
    baseURL, viewport,
    storageState: {
      cookies: [],
      origins: [{
        origin: baseURL,
        localStorage: [{ name: `sb-${project}-auth-token`, value: JSON.stringify(data.session) }],
      }],
    },
  });
  return { context, client, page: await context.newPage() };
}

for (const mode of ['network', 'room']) {
  test(`Parcours DEV ${mode}`, async ({ browser, baseURL }, testInfo) => {
    if (process.env.CON12_ALLOW_DEV_FIXTURES !== '1') {
      throw new Error('Recette avec création bloquée sans autorisation explicite des fixtures DEV.');
    }
    const category = process.env.CON6_TEST_CATEGORY_ID;
    if (!category) throw new Error('CON6_TEST_CATEGORY_ID doit identifier une catégorie de test dédiée.');
    const total = mode === 'room' ? 4 : 2;
    const host = await authenticatedPage(browser, baseURL, 0, { width: 1280, height: 720 });
    const contexts = [host.context];
    let gameId;
    try {
      await host.page.goto(frontend + '?create=' + mode);
      await host.page.getByLabel('Catégorie').selectOption(category);
      await expect(host.page.getByLabel('Questions', { exact: true })).toHaveCount(0);
      await expect(host.page.getByLabel('Secondes par question')).toHaveCount(0);
      await host.page.getByLabel('Places joueurs').fill(String(total));
      await host.page.getByRole('button', { name: 'Créer la partie' }).click();
      await host.page.waitForURL(/\?game=[0-9a-f-]+$/);
      gameId = new URL(host.page.url()).searchParams.get('game');
      await expect(host.page.getByRole('heading', { name: 'Ma partie à plusieurs' })).toBeVisible();
      await expect(host.page.locator('canvas')).toHaveJSProperty('width', 200);
      await host.context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await host.page.getByRole('button', { name: 'Copier le code' }).click();
      await expect(host.page.getByRole('status').filter({ hasText: 'Code copié.' })).toBeVisible();
      expect(await host.page.evaluate(() => navigator.clipboard.readText())).toMatch(/^[A-F0-9]{10}$/);
      await expect(host.page.getByText('1 point par bonne réponse')).toBeVisible();
      const shareField = host.page.getByRole('textbox', { name: 'Lien à envoyer' });
      const directLink = new URL(await shareField.inputValue());
      expect(directLink.searchParams.get('code')).toMatch(/^[A-F0-9]{10}$/);
      const verifyPreview = process.env.CON12_VERIFY_PUBLIC_INVITATION === '1';
      const shareOrigin = await host.page.evaluate(() => window.CBQ_SHARE_ORIGIN);
      if (verifyPreview) {
        expect(shareOrigin).toBeTruthy();
        await host.page.getByRole('button', { name: 'Publier le lien avec aperçu' }).click();
        await expect(host.page.getByRole('status').filter({ hasText: 'Lien avec aperçu prêt à partager.' })).toBeVisible();
        await expect(shareField).toHaveValue(/^https:\/\/[^/]+\/i\/[0-9a-f-]{36}$/);
      }
      const sharedLink = await shareField.inputValue();
      for (const [label, pattern] of [['Email', /^mailto:/], ['WhatsApp', /^https:\/\/wa\.me/],
        ['Facebook', /^https:\/\/www\.facebook\.com/]]) {
        const channel = host.page.getByRole('link', { name: label, exact: true });
        await expect(channel).toHaveAttribute('href', pattern);
        expect(decodeURIComponent(await channel.getAttribute('href'))).toContain(sharedLink);
      }
      await host.page.getByRole('button', { name: 'Copier le lien à envoyer' }).click();
      await expect(host.page.getByRole('status').filter({ hasText: 'Lien copié.' })).toBeVisible();
      expect(await host.page.evaluate(() => navigator.clipboard.readText())).toBe(sharedLink);
      let publishedJoin;
      if (verifyPreview) {
        const invitation = new URL(sharedLink);
        expect(invitation.origin).toBe(shareOrigin);
        const headers = { 'User-Agent': 'facebookexternalhit/1.1' };
        const preview = await host.page.request.get(invitation.href, { headers, maxRedirects: 0 });
        expect(preview.status()).toBe(200);
        const html = await preview.text();
        publishedJoin = html.match(/href="([^"]+)">Rejoindre la partie/)[1];
        expect(new URL(publishedJoin).searchParams.get('code')).toBe(directLink.searchParams.get('code'));
        expect(html).toContain('Rejoignez une partie');
        expect(html).toContain(`rel="canonical" href="${invitation.href}"`);
        expect(html).toContain('name="twitter:card"');
        const image = new URL(html.match(/property="og:image" content="([^"]+)"/)[1]);
        expect(image.origin).toBe(invitation.origin);
        const png = await host.page.request.get(image.href, { headers, maxRedirects: 0 });
        expect(png.headers()['content-type']).toBe('image/png');
        const bytes = await png.body();
        expect(html).toContain(`property="og:image:width" content="${bytes.readUInt32BE(16)}"`);
        expect(html).toContain(`property="og:image:height" content="${bytes.readUInt32BE(20)}"`);
        expect((await host.page.request.head(invitation.href, { headers })).status()).toBe(200);
        expect((await host.page.request.head(image.href, { headers })).status()).toBe(200);
      }
      const joinPath = await host.page.getByRole('link', { name: 'Lien pour rejoindre' }).getAttribute('href');
      await host.page.screenshot({ path: testInfo.outputPath('animateur-salon.png') });

      const audience = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 } });
      contexts.push(audience);
      const guest = await audience.newPage();
      if (publishedJoin) {
        await guest.goto(sharedLink);
        await guest.getByRole('link', { name: 'Rejoindre la partie' }).click();
        await expect(guest).toHaveURL(publishedJoin);
      } else {
        await guest.goto(joinPath);
      }
      await expect(guest.getByRole('button', { name: 'Continuer avec Google' })).toBeVisible();
      await expect(guest.getByRole('button', { name: 'Continuer avec Facebook' })).toBeVisible();

      // Keep the projection in a context with no Supabase session.
      let screen;
      if (mode === 'room') {
        const popup = host.page.waitForEvent('popup');
        await host.page.getByRole('button', { name: 'Ouvrir la projection' }).click();
        const opened = await popup;
        await opened.waitForURL(/\?projection=/);
        screen = await audience.newPage();
        await screen.goto(opened.url());
        await opened.close();
        await expect(screen.getByRole('heading', { name: 'Projection · Salon' })).toBeVisible();
        await expect(screen.getByRole('button', { name: 'Démarrer' })).toHaveCount(0);
        const fullscreen = screen.getByRole('button', { name: 'Basculer en plein écran' });
        await fullscreen.click();
        await expect.poll(() => screen.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
        await fullscreen.click();
        await expect.poll(() => screen.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
      }

      const players = [];
      for (let index = 1; index <= total; index++) {
        const player = await authenticatedPage(browser, baseURL, index, { width: 320, height: 640 });
        contexts.push(player.context);
        players.push(player.page);
        await player.page.goto(joinPath);
        await expect(player.page.getByLabel('Pseudo')).not.toHaveValue('');
        await player.page.getByLabel('Pseudo').fill(`Test CON-12 ${index}`);
        await expect(player.page.getByText(/Animateur ·/)).toBeVisible();
        await player.page.getByRole('radio', { name: /Lion/ }).check();
        await player.page.getByRole('button', { name: 'Rejoindre la partie' }).click();
        await expect(player.page.getByRole('heading', {
          name: mode === 'room' ? 'Vous avez rejoint la salle !' : 'Vous avez rejoint la partie !',
        })).toBeVisible();
        await expect(player.page.getByText('En attente du lancement de la partie par l’animateur.')).toBeVisible();
      }
      await expect(players[0].getByRole('heading', { name: `Joueurs dans la partie (${total})` })).toBeVisible();
      await host.page.locator('#mp-background-video').evaluate(video => { video.dataset.stable = 'true'; });
      await host.page.getByRole('button', { name: 'Démarrer la partie' }).click();
      const player = players[0];
      await expect(player.locator('[data-answer]')).toHaveCount(4);
      if (mode === 'room') {
        await expect(player.locator('[data-answer]')).toHaveText(['A', 'B', 'C', 'D']);
        await expect(player.locator('h2')).toHaveCount(0);
        await expect(screen.locator('.mp-choices p')).toHaveText([/^A .+/, /^B .+/, /^C .+/, /^D .+/]);
        await expect(screen.locator('[data-answer]')).toHaveCount(0);
        await screen.screenshot({ path: testInfo.outputPath('projection-question.png') });
      } else {
        await expect(player.locator('[data-answer]')).toHaveText([/^A .+/, /^B .+/, /^C .+/, /^D .+/]);
      }
      const visibleChoices = await (screen ? screen.locator('.mp-choices p') : player.locator('[data-answer]')).allTextContents();
      expect(await player.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await player.screenshot({ path: testInfo.outputPath('joueur-question.png') });
      for (const page of players) {
        await page.locator('[data-answer="A"]').click();
        await expect(page.getByText('Réponse enregistrée.', { exact: true })).toBeVisible();
        await expect(page.locator('[data-answer]')).toHaveCount(0);
      }
      await expect(host.page.locator('.mp-votes')).toHaveCount(0);
      await player.reload();
      await expect(player.getByText('Réponse enregistrée.', { exact: true })).toBeVisible();
      await expect(host.page.locator('.mp-votes')).toBeVisible({ timeout: 50_000 });
      for (const page of [host.page, screen ?? player]) {
        const bars = page.locator('.mp-votes li');
        await expect(bars).toHaveCount(4);
        for (const [index, choice] of visibleChoices.entries()) {
          await expect(bars.nth(index).locator('strong')).toHaveText(choice[0]);
          await expect(bars.nth(index).locator('.mp-track + span')).toHaveText(index === 0 ? '100 %' : '0 %');
        }
      }
      if (screen) {
        await expect(player.getByRole('heading', { name: 'Manche terminée' })).toBeVisible();
        await expect(player.locator('#content')).toHaveText('Attendez la suite sur l’écran de projection.');
        await screen.screenshot({ path: testInfo.outputPath('projection-correction.png') });
      }
      await host.page.screenshot({ path: testInfo.outputPath('animateur-correction.png') });
      await expect(host.page.locator('#mp-background-video')).toHaveAttribute('data-stable', 'true');
      const snapshot = await host.client.rpc('mp_state', { p_game_id: gameId });
      expect(snapshot.error).toBeNull();
      expect(snapshot.data.question_count).toBe(10);
      const correct = snapshot.data.result.correct_choice;
      for (const page of [host.page, screen ?? player]) {
        await expect(page.locator('.mp-answer')).toHaveText('✓' + snapshot.data.question.choices[correct]);
        await expect(page.locator('.mp-right-choice strong')).toHaveText(correct);
      }
      expect(snapshot.data.result.ranking.every(entry => Number.isInteger(entry.total_time_ms))).toBe(true);
      for (let round = 1; round < 10; round++) {
        const next = await host.client.rpc('mp_next', { p_game_id: gameId, p_round: round });
        expect(next.error).toBeNull();
        await expect(host.page.getByRole('heading', { name: 'Correction · Question ' + (round + 1), exact: true }))
          .toBeVisible({ timeout: 25_000 });
      }
      await host.page.getByRole('button', { name: 'Afficher le classement final' }).click();
      const results = screen ?? player;
      await expect(results.getByText('Classement final', { exact: true })).toBeVisible();
      await expect(results.getByText('Réponses aux questions')).toBeVisible();
      await results.screenshot({ path: testInfo.outputPath('classement-final.png') });
    } finally {
      try {
        if (gameId) {
          const { error } = await host.client.rpc('mp_close', { p_game_id: gameId });
          if (error) throw new Error(`Nettoyage de la partie de test impossible (${error.code}).`);
        }
      } finally {
        await Promise.all(contexts.map((context) => context.close()));
      }
    }
  });
}
