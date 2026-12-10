// Hongerklok: hoe lang geleden is de kat gevoerd, en wat betekent dat? (zonder Electron, dus los te testen)
const fs = require('fs');

const MIN = 60 * 1000;
const HUNGRY_AFTER = 30 * MIN;
const ANGRY_AFTER = 45 * MIN;
const PRANK_AFTER = 50 * MIN; // pas na even mopperen aan de iconen zitten
const PRANK_EVERY = 5 * MIN;

// De namen zijn ook de namen van de sprites.
function stageOf(ms) {
  if (ms >= ANGRY_AFTER) return 'angry';
  return ms >= HUNGRY_AFTER ? 'hungry' : 'full';
}

class Hunger {
  // Alleen de verstreken tijd wordt bewaard, zodat de tijd dat de pc uit stond niet meetelt.
  constructor(file, now = Date.now) {
    this.file = file;
    this.now = now;
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* eerste keer of kapot: opnieuw beginnen */ }
    this.fedAt = now() - (saved.ms > 0 ? saved.ms : 0);
    this.explained = saved.explained === true;
    this.lastPrank = -Infinity;
  }

  // Echte klok, dus slaapstand telt mee.
  get ms() { return Math.max(0, this.now() - this.fedAt); }
  get stage() { return stageOf(this.ms); }

  save() { fs.writeFileSync(this.file, JSON.stringify({ ms: this.ms, explained: this.explained })); }
  feed() { this.fedAt = this.now(); this.save(); }
  markExplained() { this.explained = true; this.save(); }

  // Nooit een grap voordat de kat heeft uitgelegd wat er gaat gebeuren.
  prankDue() {
    return this.explained && this.ms >= PRANK_AFTER && this.now() - this.lastPrank >= PRANK_EVERY;
  }
}

module.exports = { Hunger, stageOf, MIN };
