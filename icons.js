// Bureaubladiconen verschuiven en terugzetten. Alleen posities, nooit de bestanden zelf.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// PowerShell kan niet in app.asar kijken; icons.ps1 wordt daarom uitgepakt (asarUnpack in package.json).
const SCRIPT = path.join(__dirname, 'icons.ps1').replace('app.asar', 'app.asar.unpacked');

function desktop(mode, icons) {
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, mode], { windowsHide: true, timeout: 30000 });
    let out = '', err = '';
    ps.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
    ps.stderr.on('data', (d) => { err += d; });
    ps.stdin.on('error', () => {}); // gestopt voor het lezen: 'close' meldt de fout
    ps.on('error', reject);
    ps.on('close', (code) => {
      if (code !== 0) return reject(new Error(err || `icons.ps1 stopte met code ${code}`));
      try { resolve(JSON.parse(out)); } catch (e) { reject(e); }
    });
    // base64: geen gedoe met tekensets bij bestandsnamen met accenten
    ps.stdin.end(icons ? Buffer.from(JSON.stringify(icons)).toString('base64') : '');
  });
}

// Kiest willekeurig een paar iconen die van plek wisselen; zo blijft alles op het scherm.
// Elke stap is één wandeling van de kat: icoon oppakken bij `from`, naar `to` brengen, en het icoon dat daar lag gaat naar `from`.
function planSteps(icons, count, random = Math.random) {
  const pool = [...icons];
  const chosen = [];
  while (chosen.length < count && pool.length) chosen.push(...pool.splice(Math.floor(random() * pool.length), 1));
  const steps = [];
  for (let i = 0; i + 1 < chosen.length; i++) {
    const from = { x: chosen[0].x, y: chosen[0].y }; // hier ligt na elke stap het volgende icoon
    const to = { x: chosen[i + 1].x, y: chosen[i + 1].y };
    steps.push({
      from, to,
      originals: [chosen[i], chosen[i + 1]],
      moves: [{ key: chosen[i].key, ...to }, { key: chosen[i + 1].key, ...from }],
    });
  }
  return steps;
}

// Een kapot bestand geeft een fout: dan liever geen grap dan de oude posities kwijt.
function loadSaved(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
}

// Bedenkt een grap, maar verschuift nog niets. origin = waar het bureaublad op het scherm begint.
async function plan(count = 3, run = desktop) {
  const { autoArrange, origin, icons } = await run('list');
  // Bij automatisch schikken zet Windows ze zelf terug in de rij.
  return { origin, steps: autoArrange ? [] : planSteps(icons, count) };
}

// Voert één stap uit.
async function doStep(file, step, run = desktop) {
  // Eerst de oude plek bewaren, dan pas verschuiven. Was een icoon al verschoven, dan telt de allereerste plek.
  const saved = loadSaved(file);
  const known = new Set(saved.map((i) => i.key));
  saved.push(...step.originals.filter((i) => !known.has(i.key)));
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(saved));
  fs.renameSync(`${file}.tmp`, file);
  await run('set', step.moves);
}

// Geeft terug hoeveel iconen er teruggezet zijn.
async function restore(file, run = desktop) {
  const saved = loadSaved(file);
  if (!saved.length) return 0;
  const { moved } = await run('set', saved);
  fs.rmSync(file);
  return moved;
}

module.exports = { plan, doStep, restore, planSteps };
