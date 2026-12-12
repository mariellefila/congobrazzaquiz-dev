import { expect, test } from '@playwright/test';
import { scoreImage } from '../supabase/share-server/score-image.mjs';

const result = {
  first_name: 'Marielle', category: 'Géographie', correct: 9, total: 10, average_seconds: 4.1,
};

for (const { format, width, height } of [
  { format: 'og', width: 1200, height: 630 },
  { format: 'portrait', width: 900, height: 1200 },
]) {
  test(`rend une carte ${format} avec le moteur du serveur DEV`, async ({}, testInfo) => {
    const png = await scoreImage(result, { format });
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
    expect(png.length).toBeLessThan(600_000);
    const differentScore = await scoreImage({ ...result, correct: 3 }, { format });
    expect(png.equals(differentScore)).toBe(false);
    await testInfo.attach(`carte-${format}`, { body: png, contentType: 'image/png' });
  });
}
