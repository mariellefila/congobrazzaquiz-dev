import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test.describe(`Carte à ${viewport.width}px`, () => {
    test.use({ viewport });
    test(`exporte la carte PNG du score sur ${viewport.width}px`, async ({ page }, testInfo) => {
      await page.goto('/robots.txt');
      const card = await page.evaluate(async () => {
        const { renderSoloShareCard } = await import('/src/frontend/soloShareCard.js');
        const blob = await renderSoloShareCard({
          displayName: 'Marielle', category: 'Géographie', emoji: '🌍',
          correctAnswers: 9, total: 10, averageTimeSeconds: 2.4,
        });
        const bitmap = await createImageBitmap(blob);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, 0, 0);
        const scorePixels = context.getImageData(500, 220, 200, 105).data;
        const hasScoreInk = scorePixels.some((red, index) =>
          index % 4 === 0 && red === 255 && scorePixels[index + 1] === 236 && scorePixels[index + 2] === 179);
        const data = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
        return { type: blob.type, width: bitmap.width, height: bitmap.height, hasScoreInk, data };
      });
      expect({ type: card.type, width: card.width, height: card.height }).toEqual({
        type: 'image/png', width: 1200, height: 630,
      });
      expect(card.hasScoreInk, 'Le score doit être réellement dessiné dans le badge').toBe(true);
      await testInfo.attach('maquette-carte-solo', {
        body: Buffer.from(card.data.split(',')[1], 'base64'), contentType: card.type,
      });
    });
  });
}
