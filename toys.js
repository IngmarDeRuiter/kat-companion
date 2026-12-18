// Speelgoed: de doos op de taakbalk en de tovenaarshoed. Opslaan en inlezen zonder Electron, dus los te testen.
const fs = require('fs');
const { displayAt, floorOf } = require('./renderer/screens');

// box: { x: midden, y: vloer } of null; wizard: verkleed of niet; toured: rondleiding gezien;
// prank: iconen verschuiven bij honger (standaard aan); yarn: { x } van de bol wol of null.
function loadToys(file) {
  try {
    const t = JSON.parse(fs.readFileSync(file, 'utf8'));
    const box = t.box && Number.isFinite(t.box.x) && Number.isFinite(t.box.y) ? { x: t.box.x, y: t.box.y } : null;
    const yarn = t.yarn && Number.isFinite(t.yarn.x) ? { x: t.yarn.x } : null;
    return { box, wizard: t.wizard === true, toured: t.toured === true, prank: t.prank !== false, yarn };
  } catch {
    return { box: null, wizard: false, toured: false, prank: true, yarn: null };
  }
}

function saveToys(file, toys) {
  fs.writeFileSync(file, JSON.stringify(toys));
}

// Doos (breedte w) losgelaten met het midden van de onderkant op (x, y): op de vloer van het scherm
// eronder zetten, en helemaal binnen dat scherm.
function boxOnFloor(displays, x, y, w) {
  const d = displayAt(displays, x, y);
  const min = d.bounds.x + w / 2, max = d.bounds.x + d.bounds.width - w / 2;
  return { x: Math.max(min, Math.min(max, x)), y: floorOf(d) };
}

module.exports = { loadToys, saveToys, boxOnFloor };
