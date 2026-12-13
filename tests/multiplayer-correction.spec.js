import { expect, test } from '@playwright/test';

const gameId = '12345678-1234-1234-1234-123456789abc';
const choices = { A: 'Dolisie', B: 'Owando', C: 'Nkayi', D: 'Ouesso' };
const distribution = { A: 2, B: 0, C: 1, D: 3 };

async function openGame(page, role) {
  const projection = role === 'projection';
  const pad = role === 'pad';
  const state = {
    mode: role === 'network' ? 'network' : 'room',
    phase: pad ? 'question' : 'results',
    round: 1,
    question_count: 2,
    server_now: '2026-12-04T18:00:00Z',
    deadline: pad ? '2026-12-04T18:01:00Z' : null,
    choice_ids: Object.keys(choices),
  };
  if (!pad) {
    state.question = { text: 'Quelle ville ?', choices };
    state.result = { correct_choice: 'A', distribution, unanswered: 1, ranking: [
      { name: 'Joueur A', avatar: '⭐', rank: 1, score: 2, total_time_ms: 5050 },
      { name: 'Joueur B', avatar: '🦁', rank: 1, score: 2, total_time_ms: 5050 },
      { name: 'Joueur C', avatar: '🌴', rank: 3, score: 1, total_time_ms: 3000 },
    ] };
    if (!projection) {
      state.personal_choice = 'B';
      state.player_rank = 1;
    }
  }
  if (role === 'host') {
    Object.assign(state, {
      phase: 'lobby', round: 0, code: 'A1B2C3D4E5', category: 'Géographie',
      host_name: 'Animateur test', share_host_name: false, players: [],
    });
  }
  let snapshot = state;
  await page.route('**/src/lib/supabaseClient.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export async function initSupabase() {
        return {
          auth: {
            getSession: async () => ({ data: { session: ${JSON.stringify(
              projection ? null : { user: { id: 'test-player' } },
            )} } }),
            onAuthStateChange() {},
          },
          rpc: (name) => ({
            abortSignal: () => fetch('/fixture/' + name).then((response) => response.json()),
          }),
        };
      }
    `,
  }));
  await page.route('**/fixture/mp_*', (route) => {
    const expected = projection ? '/fixture/mp_projection' : '/fixture/mp_state';
    if (new URL(route.request().url()).pathname !== expected) return route.abort();
    return route.fulfill({ json: { data: snapshot, error: null } });
  });
  const query = projection ? `projection=${gameId}#token=test` : `game=${gameId}`;
  await page.goto('/pages/multijoueur.html?' + query);
  return () => { snapshot = { ...state, phase: 'results', deadline: null }; };
}

for (const { role, viewport } of [
  { role: 'network', viewport: { width: 375, height: 667 } },
  { role: 'projection', viewport: { width: 1280, height: 720 } },
]) {
  test(`Correction ${role} : chaque barre identifie le choix et son nombre de votes`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await openGame(page, role);

    const bars = page.locator('.mp-chart li');
    await expect(bars).toHaveCount(4);
    const panel = await page.locator('.mp-panel').boundingBox();
    const card = await page.locator('.solo-quiz-card').boundingBox();
    expect(card.x).toBeGreaterThanOrEqual(panel.x);
    expect(card.x + card.width).toBeLessThanOrEqual(panel.x + panel.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    for (const [index, [letter, choice]] of Object.entries(choices).entries()) {
      const bar = bars.nth(index);
      await expect(bar.locator('strong')).toHaveText(letter);
      await expect(bar.locator('.mp-chart-choice')).toBeVisible();
      await expect(bar.locator('.mp-chart-choice')).toHaveText(choice);
      await expect(bar.locator('.mp-track + span')).toHaveText(String(distribution[letter]));
    }
    await expect(bars.first().locator('.mp-fill')).toHaveClass(/mp-correct/);
    await expect(page.locator('.mp-dashboard > :first-child').getByRole('heading', { name: 'Correction', exact: true })).toBeVisible();
    await expect(page.locator('.mp-podium .mp-place-1')).toHaveCount(2);
    await expect(page.locator('.mp-podium .mp-place-3')).toHaveCount(1);
    await expect(page.locator('.mp-podium')).toContainText('5,05 s');
    await expect(page.getByText('Votre réponse · Owando')).toHaveCount(role === 'network' ? 1 : 0);
    await page.screenshot({ path: testInfo.outputPath('correction-' + role + '.png') });
  });
}

test('Pad Salle : lettres seules pendant la question et aucune correction sur le téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  const finishRound = await openGame(page, 'pad');
  await expect(page.locator('[data-answer]')).toHaveText(Object.keys(choices));

  finishRound();
  await expect(page.getByRole('heading', { name: 'Manche terminée' })).toBeVisible();
  await expect(page.locator('#content')).toHaveText('Attendez la suite sur l’écran de projection.');
});

test('Le salon publie les seuls champs publics vers l’origine configurée après consentement', async ({ page }, testInfo) => {
  const origin = 'https://share-fixture.example';
  const token = '12345678-1234-4234-8234-123456789abc';
  await page.route('**/supabase-config.js', (route) => route.fulfill({
    contentType: 'text/javascript', body: `window.CBQ_SHARE_ORIGIN = '${origin}';`,
  }));
  const payloads = [];
  await page.route(origin + '/i', (route) => {
    payloads.push(route.request().postDataJSON());
    if (payloads.length === 1) return route.fulfill({ status: 503 });
    return route.fulfill({ status: 201, json: {
      token, expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
    } });
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openGame(page, 'host');
  const field = page.getByRole('textbox', { name: 'Lien à envoyer' });
  const publish = page.getByRole('button', { name: 'Publier le lien avec aperçu' });
  const consentName = page.getByRole('checkbox', { name: /Inclure mon nom public/ });
  await expect(field).toHaveValue(/code=A1B2C3D4E5$/);
  await expect(consentName).not.toBeChecked();
  const copy = page.getByRole('button', { name: 'Copier le lien à envoyer' });
  await page.getByRole('button', { name: 'Copier le code' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('A1B2C3D4E5');
  await copy.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await field.inputValue());
  expect(payloads).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('salon-avant-consentement.png'), fullPage: true });

  await publish.click();
  await expect(page.getByText('Aperçu indisponible. Le lien direct reste disponible.')).toBeVisible();
  await expect(field).toHaveValue(/code=A1B2C3D4E5$/);
  await consentName.check();
  await publish.click();
  const link = origin + '/i/' + token;
  await expect(field).toHaveValue(link);
  await copy.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Permission denied'); };
  });
  await copy.click();
  await expect(page.getByText('Lien sélectionné. Copiez-le depuis le champ.')).toBeVisible();
  expect(await field.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd))).toBe(link);
  const fields = { code: 'A1B2C3D4E5', category: 'Géographie', mode: 'room', consent: true };
  expect(payloads).toEqual([{ ...fields, host_name: null }, { ...fields, host_name: 'Animateur test' }]);
  for (const name of ['Email', 'WhatsApp', 'Facebook']) {
    const href = await page.getByRole('link', { name, exact: true }).getAttribute('href');
    expect(decodeURIComponent(href)).toContain(link);
  }
  await page.screenshot({ path: testInfo.outputPath('salon-apercu-publie.png'), fullPage: true });
});
