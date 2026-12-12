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
