// Schermlogica: op welk scherm staat de kat en waar is de vloer? Gewoon script in de pagina, module in de tests.
const GROUND_OFFSET = 3; // pootjes een paar px over de taakbalkrand

const inX = (d, x) => x >= d.bounds.x && x < d.bounds.x + d.bounds.width;
const floorOf = (d) => d.workArea.y + d.workArea.height + GROUND_OFFSET;

// Het scherm waar de kat "boven" staat: eerst schermen die x bevatten en waarvan de vloer
// onder de kat ligt; anders het dichtstbijzijnde scherm.
function displayAt(displays, x, y) {
  const candidates = displays.filter((d) => inX(d, x));
  if (candidates.length) {
    const below = candidates.filter((d) => floorOf(d) >= y - 2).sort((a, b) => floorOf(a) - floorOf(b));
    return below[0] || candidates.sort((a, b) => floorOf(b) - floorOf(a))[0];
  }
  let best = displays[0], bestDist = Infinity;
  for (const d of displays) {
    const dist = Math.min(Math.abs(x - d.bounds.x), Math.abs(x - (d.bounds.x + d.bounds.width)));
    if (dist < bestDist) { bestDist = dist; best = d; }
  }
  return best;
}

// Aan welke kant van de kat past het bakje (reach px) nog op het scherm? Liefst de kant waar hij heen kijkt.
function bowlSide(d, x, dir, reach) {
  const fits = inX(d, x + dir * reach);
  return fits ? dir : -dir;
}

if (typeof module !== 'undefined') module.exports = { inX, floorOf, displayAt, bowlSide };
