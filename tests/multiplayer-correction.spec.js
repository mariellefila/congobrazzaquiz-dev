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
