// Tekent een roos in de bek van de zittende kat (sit.png), en een versie met dichte, blije ogen.
const CELL = 4; // grootte van één "pixel", ongeveer gelijk aan die van de kat
const COLORS = {
  K: [20, 16, 18], R: [205, 32, 48], L: [240, 92, 100], D: [138, 16, 36], G: [62, 140, 62], g: [36, 94, 46],
};
const FLOWER = [
  '...KKKKKK...',
  '..KRRRRRRK..',
  '.KRLLRDDRRK.',
  'KRLRRDRRDRRK',
  'KRLRDRLRDRRK',
  'KRRRDRRDRDRK',
  'KRRRRDDDRRDK',
  '.KRRRRRRRDK.',
  '..KDDDDDDK..',
  '...KKKKKK...',
];
// In het midden leeg: daar zitten de lippen van de kat eromheen, zodat de steel ín zijn bek zit.
const STEM = [
  '.KKK......................',
  'KGGGK.....................',
  'KGGgKK....................',
  'KKgGKK............KKKKKKKK',
  'GGGGGGK..........KGGGGGGGG',
  'KKKKKK............KgGKKKKK',
  '..................KKGGgK..',
  '...................KGGGK..',
  '....................KKK...',
];

function draw(img, map, left, top) {
  const { width, data } = img.bitmap;
  map.forEach((row, r) => [...row].forEach((ch, c) => {
    if (!COLORS[ch]) return;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const i = ((top + r * CELL + y) * width + left + c * CELL + x) * 4;
        [data[i], data[i + 1], data[i + 2]] = COLORS[ch];
        data[i + 3] = 255;
      }
    }
  }));
}

function withRose(sit) {
  const out = sit.clone();
  draw(out, STEM, 72, 120);
  draw(out, FLOWER, 174, 118);
  return out;
}

// Ogen dicht: oogleden in de crème kleur van de oogrand, met een boogje erin.
function eyesClosed(img) {
  const out = img.clone();
  const { width, data } = out.bitmap;
  const ARC = ['..KKK..', '.K...K.', 'K.....K'];
  for (const cx of [90, 149]) {
    for (let y = 76; y < 104; y++) {
      for (let x = cx - 16; x < cx + 16; x++) {
        const i = (y * width + x) * 4;
        [data[i], data[i + 1], data[i + 2]] = [222, 208, 181];
      }
    }
    draw(out, ARC, cx - 14, 84);
  }
  return out;
}

module.exports = { withRose, eyesClosed };
