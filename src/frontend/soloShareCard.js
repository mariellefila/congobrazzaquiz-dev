const width = 1200;
const height = 630;
const asset = (filename) => new URL(`../../images/brand/${filename}`, import.meta.url);

async function loadImage(url) {
  const image = new Image();
  image.src = url.href;
  await image.decode();
  return image;
}

export async function renderSoloShareCard({ displayName, category, emoji, correctAnswers, total, averageTimeSeconds }) {
  const [background, logo] = await Promise.all([
    loadImage(asset('brazzaville-pont.jpg')),
    loadImage(asset('logo-cbq.svg')),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const scale = Math.max(width / background.width, height / background.height);
  ctx.drawImage(background, (width - background.width * scale) / 2,
    (height - background.height * scale) / 2, background.width * scale, background.height * scale);

  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(9, 28, 20, .30)');
  shade.addColorStop(1, 'rgba(9, 28, 20, .94)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  function pill(x, y, w, h, color, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  function text(value, x, y, font, color = '#fff', maxWidth = 1020) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y, maxWidth);
  }

  const center = width / 2;
  const name = displayName?.trim();
  const safeName = name && !name.includes('@') ? Array.from(name).slice(0, 40).join('') : 'Un joueur';
  const time = Number.isFinite(averageTimeSeconds)
    ? `${averageTimeSeconds.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
    : '—';

  pill(center - 59, 24, 118, 118, '#fff');
  ctx.drawImage(logo, center - 52, 31, 104, 104);
  text(`${safeName} a obtenu`, center, 174, 'bold 36px sans-serif');
  pill(center - 167, 202, 334, 132, '#a71928', '#ffd359');
  text(`${correctAnswers}/${total}`, center, 273, 'bold 104px sans-serif', '#ffecb3', 290);
  text(`${emoji ? `${emoji}  ` : ''}${category}`, center, 367, 'bold 31px sans-serif', '#ffe184');
  text(`${correctAnswers}/${total} bonnes réponses   ·   Temps moyen ${time}`,
    center, 417, '26px sans-serif');
  text('Feras-tu mieux ?', center, 478, 'bold 40px sans-serif');
  pill(center - 180, 516, 360, 55, '#08783c');
  text('Relève le défi !', center, 546, 'bold 30px sans-serif');
  text('www.congobrazza-quiz.com', center, 599, '23px sans-serif', '#ffe184');

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('La carte de score ne peut pas être exportée.'));
    }, 'image/png');
  });
}
