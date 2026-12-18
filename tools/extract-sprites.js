// Knipt de kat-poses en loopframes uit de bronafbeeldingen en maakt de achtergrond transparant.
// Gebruik: npm run sprites
const path = require('path');
const fs = require('fs');
const Jimp = require('jimp');
const { withRose, eyesClosed } = require('./rose');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'sprites');

// Hoe ver (RGB-afstand) een pixel van de achtergrondkleur mag liggen om nog als achtergrond te tellen.
const BG_TOLERANCE = 38;
// Componenten kleiner dan dit (in pixels) zijn ruis of tekst ("Frame 1").
const MIN_COMPONENT = 4000;

// Bladen met losse poses: volgorde rij voor rij, links -> rechts.
const POSE_SHEET = {
  file: 'Gemini_Generated_Image_mchddgmchddgmchd.jpg',
  names: ['sit', 'sleep-curl', 'sleep-stretch', 'sit-bowtie', 'stand', 'loaf'],
};
// Loopanimaties uit PixelLab: raster van vakjes van 256x256 (al transparant), rij voor rij.
// Frame 9 is gelijk aan frame 1 (zelfde begin- en eindplaatje), dus alleen de eerste 8 gebruiken.
// Van de gewone loopframes komen ook de drag-frames (met papiertje).
const WALK_SHEETS = [
  { file: 'pixellab/loop-8-frames.png', cell: 256, frames: 8, prefix: 'walk' },
  { file: 'pixellab/wizard-loop-8-frames.png', cell: 256, frames: 8, prefix: 'wizard-walk' },
  { file: 'pixellab/santa-loop-8-frames.png', cell: 256, frames: 8, prefix: 'santa-walk' },
];

// Losse plaatjes uit PixelLab (al transparant): alleen de lege rand eraf.
const PIXELLAB_POSES = [
  'held', 'fall', 'hungry', 'angry', 'eat', 'bowl-empty', 'bowl-full',
  'hungry-wizard', 'box-empty', 'box-sit', 'box-sleep',
  'play', 'tangled', 'santa-sit',
];

// Het vak waar de zichtbare pixels in zitten.
function alphaBox(img) {
  const { width, height, data } = img.bitmap;
  let minX = width, maxX = 0, minY = height, maxY = 0;
  img.scan(0, 0, width, height, (x, y, idx) => {
    if (data[idx + 3] > 128) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  });
  return { minX, maxX, minY, maxY };
}

// Alleen het gele papiertje (met zwart randje) uit drag.png.
function cutPaper(img) {
  const X = 219, Y = 148, W = 37, H = 34;
  const out = img.clone().crop(X, Y, W, H);
  const d = out.bitmap.data;
  out.scan(0, 0, W, H, (x, y, i) => {
    const yellow = d[i] > 150 && d[i + 2] < 90;
    const black = d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60;
    if (!yellow && !black) d[i + 3] = 0;
  });
  return out;
}

// Alleen de ronde bol uit yarn.png: PixelLab tekent er altijd een los draadje aan, dat tekent de code zelf.
// Cirkel uit de linkerrand (daar zit geen draadje): de rij die het verst naar links steekt is het midden.
function roundBall(img) {
  const { width, height, data } = img.bitmap;
  let minX = width, cy = 0, minY = height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= 128) continue;
      if (y < minY) minY = y;
      if (x < minX) { minX = x; cy = y; }
      break;
    }
  }
  const r = cy - minY, cx = minX + r;
  img.scan(0, 0, width, height, (x, y, i) => { if (Math.hypot(x - cx, y - cy) > r + 0.5) data[i + 3] = 0; });
  return img.crop(cx - r, cy - r, 2 * r + 1, 2 * r + 1);
}

// Loopframe met het papiertje onder de bek. Links en rechts evenveel extra ruimte, zodat de kat gecentreerd blijft.
function withPaper(frame, paper) {
  const PAD = 16, CHIN_X = 232;
  const { width, height, data } = frame.bitmap;
  let chin = Math.floor(height * 0.45); // ter hoogte van de snuit; van daaruit omlaag tot onder de kin
  while (chin < height && data[(chin * width + CHIN_X) * 4 + 3] > 128) chin++;
  const out = new Jimp(width + 2 * PAD, height, 0x00000000);
  out.composite(frame, PAD, 0);
  out.composite(paper, PAD + CHIN_X - 14, chin - 4);
  return out;
}

// Zoekt alle figuren in een afbeelding. Geeft per figuur een bounding box + label-map terug.
async function findFigures(file) {
  const img = await Jimp.read(path.join(ROOT, file));
  const { width: W, height: H, data } = img.bitmap;

  // Achtergrondkleur = gemiddelde van de vier hoeken.
  const corners = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]];
  const bg = [0, 0, 0];
  for (const [x, y] of corners) {
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) bg[c] += data[i + c] / 4;
  }
  const isBgColor = (idx) => {
    const i = idx * 4;
    const dr = data[i] - bg[0], dg = data[i + 1] - bg[1], db = data[i + 2] - bg[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) < BG_TOLERANCE;
  };

  // 1) Flood fill vanaf de randen: alles wat bereikbaar is en op achtergrond lijkt = achtergrond.
  const background = new Uint8Array(W * H);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const idx = y * W + x;
    if (background[idx] || !isBgColor(idx)) return;
    background[idx] = 1;
    stack.push(idx);
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (stack.length) {
    const idx = stack.pop();
    const x = idx % W, y = (idx / W) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }

  // 2) Samenhangende voorgrond-componenten zoeken.
  const label = new Int32Array(W * H).fill(-1);
  const comps = [];
  for (let start = 0; start < W * H; start++) {
    if (background[start] || label[start] !== -1) continue;
    const id = comps.length;
    const box = { minX: W, minY: H, maxX: 0, maxY: 0, count: 0, id };
    label[start] = id;
    const q = [start];
    while (q.length) {
      const idx = q.pop();
      const x = idx % W, y = (idx / W) | 0;
      box.count++;
      if (x < box.minX) box.minX = x; if (x > box.maxX) box.maxX = x;
      if (y < box.minY) box.minY = y; if (y > box.maxY) box.maxY = y;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (!background[n] && label[n] === -1) { label[n] = id; q.push(n); }
      }
    }
    comps.push(box);
  }

  const figures = comps.filter((c) => c.count >= MIN_COMPONENT);

  // Sorteren in rijen (op middelpunt-y), daarna links -> rechts.
  figures.sort((a, b) => (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2);
  const rows = [];
  for (const c of figures) {
    const cy = (c.minY + c.maxY) / 2;
    const row = rows.find((r) => Math.abs(r.cy - cy) < 150);
    if (row) row.items.push(c); else rows.push({ cy, items: [c] });
  }
  const ordered = rows.flatMap((r) => r.items.sort((a, b) => a.minX - b.minX));
  return { W, data, label, figures: ordered };
}

// Kopieert één figuur naar een nieuw (transparant) canvas op positie (offX, offY).
function drawFigure(src, fig, canvasW, canvasH, offX, offY) {
  const out = new Jimp(canvasW, canvasH, 0x00000000);
  for (let y = fig.minY; y <= fig.maxY; y++) {
    for (let x = fig.minX; x <= fig.maxX; x++) {
      const sIdx = y * src.W + x;
      if (src.label[sIdx] !== fig.id) continue; // alleen pixels van deze figuur
      const si = sIdx * 4;
      const di = ((y - fig.minY + offY) * canvasW + (x - fig.minX + offX)) * 4;
      out.bitmap.data[di] = src.data[si];
      out.bitmap.data[di + 1] = src.data[si + 1];
      out.bitmap.data[di + 2] = src.data[si + 2];
      out.bitmap.data[di + 3] = 255;
    }
  }
  return out;
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // --- Losse poses ---
  const poses = await findFigures(POSE_SHEET.file);
  if (poses.figures.length !== POSE_SHEET.names.length) {
    console.warn(`Let op: ${poses.figures.length} poses gevonden, verwacht ${POSE_SHEET.names.length}.`);
  }
  for (let k = 0; k < poses.figures.length; k++) {
    const f = poses.figures[k];
    const name = POSE_SHEET.names[k] || `pose-${k}`;
    const w = f.maxX - f.minX + 1, h = f.maxY - f.minY + 1;
    await drawFigure(poses, f, w, h, 0, 0).writeAsync(path.join(OUT_DIR, `${name}.png`));
    console.log(`${name}.png  ${w}x${h}`);
  }

  // --- Zittende kat met een roos in de bek (getekend in rose.js) ---
  const rose = withRose(await Jimp.read(path.join(OUT_DIR, 'sit.png')));
  await rose.writeAsync(path.join(OUT_DIR, 'rose-sit.png'));
  await eyesClosed(rose).writeAsync(path.join(OUT_DIR, 'rose-love.png'));
  console.log('rose-sit.png, rose-love.png');

  // --- Losse PixelLab-poses ---
  for (const name of PIXELLAB_POSES) {
    const img = await Jimp.read(path.join(ROOT, 'pixellab', `${name}.png`));
    const b = alphaBox(img);
    await img.crop(b.minX, b.minY, b.maxX - b.minX + 1, b.maxY - b.minY + 1).writeAsync(path.join(OUT_DIR, `${name}.png`));
    console.log(`${name}.png`);
  }

  // --- Bol wol ---
  await roundBall(await Jimp.read(path.join(ROOT, 'pixellab', 'yarn.png'))).writeAsync(path.join(OUT_DIR, 'yarn.png'));
  console.log('yarn.png');

  // --- Loopframes: vakjes uitknippen, horizontaal laten staan (PixelLab houdt de neus op dezelfde plek),
  // maar elk frame met het laagste pootje op dezelfde vloerlijn zetten, zodat de kat niet zweeft.
  const paper = cutPaper(await Jimp.read(path.join(ROOT, 'pixellab', 'drag.png')));
  for (const sheetInfo of WALK_SHEETS) {
    const sheet = await Jimp.read(path.join(ROOT, sheetInfo.file));
    const C = sheetInfo.cell;
    const cols = Math.floor(sheet.bitmap.width / C);
    const cells = [];
    for (let k = 0; k < sheetInfo.frames; k++) {
      const cell = sheet.clone().crop((k % cols) * C, Math.floor(k / cols) * C, C, C);
      cells.push({ cell, ...alphaBox(cell) });
    }
    // Gezamenlijk canvas: breedte = alle frames samen, hoogte = hoogste frame, pootjes onderaan.
    const left = Math.min(...cells.map((c) => c.minX));
    const right = Math.max(...cells.map((c) => c.maxX));
    const height = Math.max(...cells.map((c) => c.maxY - c.minY + 1));
    const cw = right - left + 1;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k];
      const out = new Jimp(cw, height, 0x00000000);
      out.composite(c.cell, -left, height - 1 - c.maxY);
      await out.writeAsync(path.join(OUT_DIR, `${sheetInfo.prefix}-${k}.png`));
      if (sheetInfo.prefix === 'walk') await withPaper(out, paper).writeAsync(path.join(OUT_DIR, `drag-${k}.png`));
      console.log(`${sheetInfo.prefix}-${k}.png  ${cw}x${height}`);
    }
  }
})();
