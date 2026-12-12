// Naam van de kat: opslaan en inlezen (zonder Electron, dus los te testen).
const fs = require('fs');

const MAX_LEN = 30;

// Spaties aan de randen weg, witruimte binnenin samenvoegen, niet te lang.
function cleanName(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN).trim();
}

function loadName(file) {
  try { return cleanName(JSON.parse(fs.readFileSync(file, 'utf8')).name); } catch { return ''; }
}

// Lege naam = geen naam (er verschijnt dan ook niets bij de muis).
function saveName(file, text) {
  const name = cleanName(text);
  fs.writeFileSync(file, JSON.stringify({ name }));
  return name;
}

module.exports = { cleanName, loadName, saveName, MAX_LEN };
