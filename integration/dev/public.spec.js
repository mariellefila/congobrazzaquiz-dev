import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html');
  const expectedOrigin = `https://${process.env.CON2_APPROVED_DEV_REF}.supabase.co`;
  const status = await page.evaluate(async (origin) => {
    if (window.SUPABASE_URL !== origin) return 'configuration inattendue';
    try {
      const response = await fetch(`${origin}/auth/v1/settings`, {
        headers: { apikey: window.SUPABASE_ANON_KEY },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      return response.status;
    } catch {
      return 'API Auth inaccessible depuis le navigateur';
    }
  }, expectedOrigin);
  expect(status, 'Accès public à Auth DEV depuis le frontend local').toBe(200);

  await expect.poll(() => page.evaluate(async () => {
    const { isSupabaseInitialized } = await import('/src/lib/supabaseClient.js');
    return isSupabaseInitialized();
  }), { message: 'Initialisation du vrai client Supabase sur la page d’accueil' }).toBe(true);
});

async function startGuestQuiz(page) {
  await page.getByRole('link', { name: 'Jouer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Se connecter' })).toBeVisible();
  await page.getByRole('link', { name: 'Continuer sans se connecter' }).click();
  await page.locator('[data-mode-slug="solo"]').click();
  await expect(page.getByRole('heading', { name: /^Choisissez votre catégorie$/i })).toBeVisible();
  await page.getByRole('button', { name: 'Géographie' }).click();
  await expect(page.locator('.quiz-option-btn')).toHaveCount(4);
}

test('quiz invité complet et navigation de fin', async ({ page }) => {
  await startGuestQuiz(page);
  for (let question = 0; question < 10; question += 1) {
    await page.locator('.quiz-option-btn').first().click();
  }

  await expect(page.locator('.solo-result-title')).toBeVisible();
  await expect(page.locator('.solo-result-score strong')).toHaveText(/^\d+$/);
  await page.getByRole('button', { name: 'Rejouer' }).click();
  await expect(page.locator('.quiz-option-btn')).toHaveCount(4);
  await page.locator('[data-solo-quiz-back]').click();
  await expect(page.getByRole('heading', { name: /^Choisissez votre catégorie$/i })).toBeVisible();
  await page.getByRole('button', { name: 'Fermer la fenêtre des catégories' }).click();
  await expect(page.locator('[data-category-modal]')).toBeHidden();
});

for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
  test(`quiz invité sans défilement sur mobile ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startGuestQuiz(page);
    const answers = page.locator('.quiz-option-btn');
    for (const answer of await answers.all()) {
      await expect(answer).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('[data-solo-quiz-next]')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(viewport.height);
  });
}

test('un visiteur est invité à se connecter pour proposer une question', async ({ page }) => {
  await page.goto('/pages/proposer-question.html');
  await expect(page.getByText('Connectez-vous pour proposer une question.')).toBeVisible();
  await expect(page.locator('[data-question-submission-form]')).toBeHidden();
  await page.getByRole('link', { name: 'Retour à l’accueil' }).click();
  await expect(page).toHaveURL(/\/index\.html$/);
});
