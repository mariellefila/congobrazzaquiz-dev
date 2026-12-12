import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { PNG } from 'pngjs';

export const width = 1200;
export const height = 630;

const local = (file) => readFileSync(new URL(file, import.meta.url));
const data = (type, buffer) => `data:image/${type};base64,${buffer.toString('base64')}`;
const squareBackground = data('jpeg', local('./graphics/square-background.jpg'));
const panorama = data('jpeg', local('../../images/brand/brazzaville-pont.jpg'));
const svgOptions = {
  font: {
    loadSystemFonts: false,
    defaultFontFamily: 'DejaVu Sans',
    fontFiles: ['DejaVuSans', 'DejaVuSans-Bold', 'DejaVuSans-BoldOblique']
      .map((font) => fileURLToPath(new URL(`./graphics/fonts/${font}.ttf`, import.meta.url))),
  },
};
const rasterAsset = (path, size) => data('png', new Resvg(local(path), {
  fitTo: { mode: 'width', value: size },
}).render().asPng());

const asset = (directory, file) => `../../rebuild/${directory}/${file.normalize('NFD')}`;
const logo = rasterAsset('../../images/brand/logo-cbq.svg', 480);
const leftLaurel = rasterAsset(asset('résultat', 'laurier-gauche.svg'), 256);
const rightLaurel = rasterAsset(asset('résultat', 'laurier-droite.svg'), 256);
const categoryFiles = {
  geographie: 'Géographie.svg',
  histoire: 'Histoire.svg',
  gastronomie: 'Gastronomie.svg',
  politique: 'Politique.svg',
  litterature: 'Littérature.svg',
  tourisme: 'Tourisme.svg',
  droitsociete: 'Droit  & société.svg',
  droitetsociete: 'Droit  & société.svg',
  aleatoire: 'Aléatoire.svg',
  culturegenerale: 'Aléatoire.svg',
};
const categoryIcons = new Map();
const normalize = (value) => value.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '');

function categoryIcon(category) {
  const file = categoryFiles[normalize(category)] ?? categoryFiles.aleatoire;
  if (!categoryIcons.has(file)) {
    categoryIcons.set(file, rasterAsset(asset('asette-catégorie', file), 230));
  }
  return categoryIcons.get(file);
}

function escape(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[char]);
}

function image(href, x, y, w, h, fit = 'xMidYMid meet') {
  return `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${fit}"/>`;
}

function text(value, x, y, size, { color = '#fff', anchor = 'middle', italic = false, regular = false } = {}) {
  const properties = `x="${x}" font-size="${size}" text-anchor="${anchor}" font-weight="${regular ? 400 : 700}"${italic ? ' font-style="italic"' : ''}`;
  return `<text ${properties} y="${y + 3}" fill="#071328" opacity=".85">${escape(value)}</text>
    <text ${properties} y="${y}" fill="${color}">${escape(value)}</text>`;
}

function fit(value, nominalSize, maxWidth) {
  return Math.min(nominalSize, Math.floor(maxWidth / (Math.max(1, [...value].length) * 0.77)));
}

function playerName(name, { x, y, size, maxWidth, lineHeight }) {
  const options = { italic: true };
  const characters = [...name];
  if (characters.length <= 20) return text(name, x, y, fit(name, size, maxWidth), options);

  const middle = Math.ceil(characters.length / 2);
  const separators = characters.flatMap((character, index) => character === '-' ? [index + 1] : []);
  const split = separators.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle;
  const lines = [
    characters.slice(0, split).join(''),
    characters.slice(split).join(''),
  ];
  const fontSize = Math.min(lineHeight, ...lines.map((line) => fit(line, size, maxWidth)));
  return text(lines[0], x, y - lineHeight, fontSize, options) + text(lines[1], x, y, fontSize, options);
}

function categoryBadge(result, { center, y, iconSize, maxWidth, fontSize }) {
  const labelSize = fit(result.category, fontSize, maxWidth - iconSize);
  const labelWidth = Math.min(maxWidth - iconSize, [...result.category].length * labelSize * .59);
  const start = center - (labelWidth + iconSize) / 2;
  const icon = image(categoryIcon(result.category), start - 8, y - iconSize * .72, iconSize, iconSize);
  return `<g filter="url(#category-ink)">${icon}</g>`
    + text(result.category, start + iconSize, y, labelSize, { anchor: 'start' });
}

const definitions = `<defs>
  <linearGradient id="gold" x2="0" y2="1">
    <stop stop-color="#fffab4"/><stop offset=".48" stop-color="#fff14b"/>
    <stop offset=".6" stop-color="#ffc400"/><stop offset=".93" stop-color="#fff06b"/>
  </linearGradient>
  <linearGradient id="red" x2="0" y2="1">
    <stop stop-color="#ba1905"/><stop offset=".55" stop-color="#660500"/><stop offset="1" stop-color="#b31d00"/>
  </linearGradient>
  <linearGradient id="green" x2="0" y2="1">
    <stop stop-color="#37aa0d"/><stop offset=".5" stop-color="#006b16"/><stop offset="1" stop-color="#06461b"/>
  </linearGradient>
  <linearGradient id="shade" x2=".85" y2="1">
    <stop stop-color="#062450" stop-opacity=".36"/><stop offset=".54" stop-color="#061c3f" stop-opacity=".74"/>
    <stop offset="1" stop-color="#071831" stop-opacity=".95"/>
  </linearGradient>
  <filter id="category-ink"><feColorMatrix values="0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .78  0 0 0 3 0"/></filter>
  <filter id="glow"><feGaussianBlur stdDeviation="7"/></filter>
</defs>`;

function panel(x, y, w, h, radius, fill, border) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="none" stroke="${border}" stroke-width="9" filter="url(#glow)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${border}" stroke-width="3"/>`;
}

function scoreText(score, x, y, size) {
  const properties = `x="${x}" text-anchor="middle" font-weight="700" font-size="${size}"`;
  return `<text ${properties} y="${y + 8}" fill="#9c2600" stroke="#572000" stroke-width="5">${score}</text>
    <text ${properties} y="${y}" fill="url(#gold)" stroke="#ffed87" stroke-width="2">${score}</text>`;
}

function square(result, score, duration) {
  return image(squareBackground, 0, 0, 1536, 1536)
    + playerName(result.first_name, { x: 768, y: 453, size: 123, maxWidth: 630, lineHeight: 49 })
    + scoreText(score, 768, 728, fit(score, 218, 650))
    + categoryBadge(result, { center: 768, y: 857, iconSize: 130, maxWidth: 650, fontSize: 77 })
    + text(score, 408, 994, 65, { anchor: 'start', italic: true })
    + text(duration, 988, 983, 59, { anchor: 'start', italic: true });
}

function landscape(result, score, duration) {
  return image(panorama, 0, 0, width, height, 'xMidYMid slice')
    + `<rect width="${width}" height="${height}" fill="url(#shade)"/>
      <path d="M0 591Q96 602 166 630H0Z M1200 575Q1104 602 1024 630H1200Z" fill="#00943c"/>
      <path d="M0 606Q88 613 134 630H0Z M1200 593Q1120 614 1060 630H1200Z" fill="#ffdf19"/>
      <path d="M0 620L72 630H0Z M1200 613L1115 630H1200Z" fill="#e41e26"/>
      <path d="M30 90Q144 23 392 18M860 603Q1035 607 1170 557" stroke="#ffd04a" stroke-width="3" fill="none" filter="url(#glow)"/>
      <path d="M30 90Q144 23 392 18M860 603Q1035 607 1170 557" stroke="#ffe075" stroke-width="1.5" fill="none"/>`
    + image(logo, 82, 36, 349, 349)
    + text('Feras-tu mieux ?', 255, 415, 42, { italic: true })
    + panel(69, 444, 373, 72, 36, 'url(#green)', '#ffe04f')
    + '<path d="M91 465v28l24-14z" fill="#fff"/>'
    + text('Relève le défi !', 277, 492, 36, { italic: true })
    + text('www.congobrazza-quiz.com', 256, 558, 25)
    + playerName(result.first_name, { x: 831, y: 112, size: 70, maxWidth: 559, lineHeight: 40 })
    + text('a obtenu', 831, 156, 37, { regular: true })
    + image(leftLaurel, 484, 180, 214, 230)
    + image(rightLaurel, 962, 180, 214, 230)
    + panel(620, 180, 422, 160, 79, 'url(#red)', '#ffd94d')
    + scoreText(score, 831, 299, fit(score, 127, 480))
    + panel(580, 364, 502, 69, 34, 'url(#red)', '#ffd94d')
    + categoryBadge(result, { center: 831, y: 413, iconSize: 76, maxWidth: 457, fontSize: 44 })
    + panel(519, 460, 292, 108, 24, '#082a56', '#54e3ff')
    + panel(849, 460, 307, 108, 24, '#082a56', '#ffe05c')
    + `<circle cx="566" cy="514" r="26" fill="#0b870d" stroke="#a2e945" stroke-width="3"/>
      <path d="m554 514 8 8 17-18" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="896" cy="514" r="22" fill="none" stroke="#ffdc28" stroke-width="4"/>
      <path d="M896 492v-10m-7 0h14m-7 32 10-10" stroke="#ffdc28" stroke-width="4" stroke-linecap="round"/>`
    + text(score, 609, 512, 38, { anchor: 'start', italic: true })
    + text('Bonnes réponses', 609, 543, 20, { anchor: 'start', regular: true })
    + text(duration, 941, 509, 36, { anchor: 'start', italic: true })
    + text('Temps moyen', 941, 535, 20, { anchor: 'start', regular: true })
    + text('par question', 941, 557, 20, { anchor: 'start', regular: true });
}

const numberFormat = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function scoreImage(result, { format = 'og' } = {}) {
  const score = `${result.correct}/${result.total}`;
  const duration = Number.isFinite(result.average_seconds) ? `${numberFormat.format(result.average_seconds)} s` : '—';
  const isSquare = format === 'square';
  const viewBox = isSquare ? '0 0 1536 1536' : `0 0 ${width} ${height}`;
  const artwork = isSquare ? square(result, score, duration) : landscape(result, score, duration);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${isSquare ? width : height}" viewBox="${viewBox}" font-family="DejaVu Sans">${definitions}${artwork}</svg>`;
  const rendered = new Resvg(svg, svgOptions).render();
  if (isSquare) return rendered.asPng();

  // The Open Graph artwork is opaque. Encode RGB without losing image data.
  return PNG.sync.write({
    width, height, data: Buffer.from(rendered.pixels),
  }, { colorType: 2 });
}
