import { deflateSync, crc32 } from 'node:zlib';

export const width = 1200;
export const height = 630;

const glyphs = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  '/': ['001', '001', '010', '100', '100'],
};

function chunk(type, data) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const payload = Buffer.concat([Buffer.from(type), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(payload));
  return Buffer.concat([size, payload, checksum]);
}

export function scoreImage(correct, total) {
  const stride = width + 1;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    pixels.fill(y < 18 ? 2 : 0, y * stride + 1, (y + 1) * stride);
  }
  const score = `${correct}/${total}`;
  const scale = 45;
  const left = (width - (4 * score.length - 1) * scale) / 2 | 0;

  [...score].forEach((character, index) => {
    glyphs[character].forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel !== '1') return;
        const column = left + (index * 4 + x) * scale;
        for (let dy = 0; dy < scale; dy++) {
          const start = (202 + y * scale + dy) * stride + 1 + column;
          pixels.fill(1, start, start + scale);
        }
      });
    });
  });

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 3;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from([13, 43, 36, 255, 246, 222, 255, 195, 66])),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
