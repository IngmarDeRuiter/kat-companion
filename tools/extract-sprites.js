// Knipt de kat-poses en loopframes uit de bronafbeeldingen en maakt de achtergrond transparant.
// Gebruik: npm run sprites
const path = require('path');
const fs = require('fs');
const Jimp = require('jimp');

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
// Loopanimatie uit PixelLab: raster van vakjes van 256x256 (al transparant), rij voor rij.
// Frame 9 is gelijk aan frame 1 (zelfde begin- en eindplaatje), dus alleen de eerste 8 gebruiken.
const WALK_SHEET = {
  file: 'pixellab/loop-8-frames.png',
  cell: 256,
  frames: 8,
  prefix: 'walk',
};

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

  // --- Loopframes: vakjes uitknippen, horizontaal laten staan (PixelLab houdt de neus op dezelfde plek),
  // maar elk frame met het laagste pootje op dezelfde vloerlijn zetten, zodat de kat niet zweeft.
  const sheet = await Jimp.read(path.join(ROOT, WALK_SHEET.file));
  const C = WALK_SHEET.cell;
  const cols = Math.floor(sheet.bitmap.width / C);
  const cells = [];
  for (let k = 0; k < WALK_SHEET.frames; k++) {
    const cell = sheet.clone().crop((k % cols) * C, Math.floor(k / cols) * C, C, C);
    let minX = C, maxX = 0, minY = C, maxY = 0;
    cell.scan(0, 0, C, C, (x, y, idx) => {
      if (cell.bitmap.data[idx + 3] > 128) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    });
    cells.push({ cell, minX, maxX, minY, maxY });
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
    await out.writeAsync(path.join(OUT_DIR, `${WALK_SHEET.prefix}-${k}.png`));
    console.log(`${WALK_SHEET.prefix}-${k}.png  ${cw}x${height}`);
  }
})();
