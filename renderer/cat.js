// Gedrag van de kat: lopen, zitten, slapen, aaien, oppakken en laten vallen.
// Alle posities (cat.x, cat.y) zijn schermcoördinaten (DIP) over alle schermen heen;
// het kleine venster wordt elke frame naar de kat verplaatst.
(async () => {
  const CONFIG = {
    scale: 0.3,          // grootte van de kat t.o.v. de bron-sprites
    walkSpeed: 55,       // pixels per seconde
    runSpeed: 140,       // als hij achter de muis aan rent
    sneakSpeed: 200,     // over het bureaublad naar een icoon
    stepDistance: 8,    // zoveel px lopen = volgend loopframe
    gravity: 2200,       // px/s² bij vallen
    bottomPad: 8,        // ruimte onder de kat in het venster
  };

  // Richting waarin elke sprite van nature kijkt (1 = rechts, -1 = links, 0 = recht vooruit)
  // en een schaalcorrectie (de loopframes zijn op een kleinere schaal getekend).
  const SPRITES = {
    // Loopframes uit PixelLab: gemaakt van stand.png verkleind naar 240 px breed (factor 0.536),
    // dus 1 / 0.536 = 1.87 om even groot te zijn als de andere poses.
    'walk-0': { dir: 1, mul: 1.87 },
    'walk-1': { dir: 1, mul: 1.87 },
    'walk-2': { dir: 1, mul: 1.87 },
    'walk-3': { dir: 1, mul: 1.87 },
    'walk-4': { dir: 1, mul: 1.87 },
    'walk-5': { dir: 1, mul: 1.87 },
    'walk-6': { dir: 1, mul: 1.87 },
    'walk-7': { dir: 1, mul: 1.87 },
    'sit': { dir: 0, mul: 1 },
    'sit-bowtie': { dir: 0, mul: 1 },
    'rose-sit': { dir: 0, mul: 1 },  // roos in de bek, na vaak aaien
    'rose-love': { dir: 0, mul: 1 }, // idem, ogen dicht
    'loaf': { dir: 0, mul: 1 },
    'sleep-curl': { dir: 1, mul: 1 },
    'sleep-stretch': { dir: -1, mul: 1 },
    // Losse poses uit PixelLab, zelfde verkleining als de loopframes.
    'held': { dir: 1, mul: 1.87 },
    'fall': { dir: 1, mul: 1.87 },
    'hungry': { dir: 1, mul: 1.87 },
    'angry': { dir: 1, mul: 1.87 },
    'eat': { dir: 1, mul: 1.87 },
    'bowl-empty': { dir: 0, mul: 1.87 },
    'bowl-full': { dir: 0, mul: 1.87 },
    'box-sit': { dir: 1, mul: 1.87 }, // zelfde maat als BOX_SCALE in main.js
    'box-sleep': { dir: 1, mul: 1.87 },
    'hungry-wizard': { dir: 1, mul: 1.87 },
    'play': { dir: 1, mul: 1.87 },    // tik tegen de bol wol
    'tangled': { dir: 1, mul: 1.87 }, // verstrikt in de wol
    // Kerstmuts: sit.png eerst verkleind naar 256 px voor PixelLab (factor 0.68); gemeten aan de breedte van het lijf.
    'santa-sit': { dir: 0, mul: 1.5 },
  };
  const BOWL_X = 100; // afstand van het midden van de kat tot het midden van het bakje
  const WALK_FRAMES = ['walk-0', 'walk-1', 'walk-2', 'walk-3', 'walk-4', 'walk-5', 'walk-6', 'walk-7'];
  const DRAG_FRAMES = WALK_FRAMES.map((name) => name.replace('walk', 'drag')); // lopen met een papiertje in de bek
  for (const name of DRAG_FRAMES) SPRITES[name] = { dir: 1, mul: 1.87 };
  const FRAMES = { walk: WALK_FRAMES, drag: DRAG_FRAMES };
  // Verkleed als tovenaar: deze plaatjes worden vervangen; voor de rest gaat de hoed even af.
  const WIZARD = { sit: 'hungry-wizard', 'sit-bowtie': 'hungry-wizard' };
  // In december vanzelf een kerstmuts op; de tovenaarshoed (zelf gekozen) gaat voor.
  const SANTA = { sit: 'santa-sit', 'sit-bowtie': 'santa-sit' };
  for (const name of WALK_FRAMES) {
    WIZARD[name] = `wizard-${name}`;
    SPRITES[`wizard-${name}`] = { dir: 1, mul: 1.87 };
    SANTA[name] = `santa-${name}`;
    SPRITES[`santa-${name}`] = { dir: 1, mul: 1.87 };
  }
  const december = () => new Date().getMonth() === 11;

  const api = window.catApi;
  const catEl = document.getElementById('cat');
  const bowlEl = document.getElementById('bowl');
  const fxEl = document.getElementById('fx');
  const nameEl = document.getElementById('nametag');

  const init = await api.getInit();
  let screens = init;
  let catName = init.name || '';
  let box = init.box;        // doos op de taakbalk: { x: midden, floor, w } of null
  let dressed = init.wizard; // tovenaarshoed op (via het tray-menu)
  const WIN_W = init.winW, WIN_H = init.winH;
  const masks = await api.getSpriteMasks(Object.keys(SPRITES));

  // Afbeeldingen vooraf laden zodat het wisselen van frames niet knippert.
  await Promise.all(Object.keys(SPRITES).map((name) => new Promise((res) => {
    const img = new Image();
    img.onload = res;
    img.onerror = res;
    img.src = `../sprites/${name}.png`;
  })));

  // ---------- Schermen ----------
  const primary = () => screens.displays.find((d) => d.id === screens.primaryId) || screens.displays[0];
  const displayAt = (x, y) => window.displayAt(screens.displays, x, y); // zie screens.js

  const start = primary();
  const cat = {
    pose: '',            // logische pose: walk, sit, sit-bowtie, loaf, sleep-curl, sleep-stretch
    sprite: '',          // daadwerkelijke afbeelding
    x: start.bounds.x + start.bounds.width / 2,
    y: floorOf(start),   // y = onderkant van de kat
    dir: 1,
    mode: 'idle',
    timer: 6,
    targetX: 0,
    speed: CONFIG.walkSpeed,
    walkDist: 0,
    vx: 0,
    vy: 0,
    pulse: 0,
    zTimer: 0,
  };
  // Nieuw venster na scherm uit of slaapstand: verder op dezelfde plek, als dat scherm er nog is.
  const spot = init.spot && screens.displays.some((d) => inX(d, init.spot.x)) ? init.spot : null;
  if (spot) { cat.x = spot.x; cat.y = spot.y; }
  let paused = init.paused;
  let canPrank = api.canPrank && init.prank; // iconen-grap staat aan (tray-menu)
  let stage = 'full';        // 'full' | 'hungry' | 'angry', komt uit het hoofdproces (hunger.js)
  let explaining = null;     // lopende timers als de kat iets uitlegt (rondleiding of voeren)
  let sneak = null;          // lopende icoon-grap: { steps, i, carrying, busy, x, y }
  let yarn = init.yarn || null; // bol wol: { x, y (onderkant), vx, onFloor, held, rest } of null
  let play = null;           // spelen met de bol: { kicks, max, time, wait }
  let tiredUntil = 0;        // na het spelen even niet opnieuw
  let bowlRect = null;       // plek van het etensbakje in het venster (null = geen bakje)
  let lastRect = { left: 0, top: 0, w: 0, h: 0, flip: false };
  let winPos = { x: NaN, y: NaN };
  let lastMoveSent = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (weights) => {
    const total = Object.values(weights).reduce((s, w) => s + w, 0);
    let r = Math.random() * total;
    for (const [k, w] of Object.entries(weights)) { if ((r -= w) <= 0) return k; }
    return Object.keys(weights)[0];
  };
  const sizeOf = (sprite) => {
    const s = CONFIG.scale * SPRITES[sprite].mul;
    return { w: masks[sprite].width * s, h: masks[sprite].height * s };
  };
  const currentFloor = () => floorOf(displayAt(cat.x, cat.y));

  function setSprite(sprite) {
    cat.base = sprite; // zonder verkleding, zodat de hoed aan/uit meteen het plaatje wisselt
    const costume = dressed ? WIZARD : december() ? SANTA : null;
    const shown = (costume && costume[sprite]) || sprite;
    if (cat.sprite !== shown) {
      cat.sprite = shown;
      catEl.src = `../sprites/${shown}.png`;
    }
  }

  function stepLegs(dist) {
    const frames = FRAMES[cat.pose];
    cat.walkDist += dist;
    setSprite(frames[Math.floor(cat.walkDist / CONFIG.stepDistance) % frames.length]);
  }

  function setPose(pose) {
    if (cat.pose === pose) return;
    // In of uit de doos: het hoofdproces verbergt of toont de lege doos.
    const wasInBox = cat.pose.startsWith('box-'), inBox = pose.startsWith('box-');
    if (wasInBox !== inBox) api.boxInside(inBox);
    cat.pose = pose;
    cat.pulse = 1;
    setSprite(FRAMES[pose] ? FRAMES[pose][0] : pose);
  }

  // ---------- Effecten (in venster-coördinaten, bewegen mee met de kat) ----------
  const catTopLocal = () => WIN_H - CONFIG.bottomPad - sizeOf(cat.sprite).h;

  function floatText(text, cls = '') {
    const el = document.createElement('div');
    el.className = `float ${cls}`;
    el.textContent = text;
    el.style.left = `${WIN_W / 2 + rand(-15, 15)}px`;
    el.style.top = `${Math.max(0, catTopLocal() - 10)}px`;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 2300);
  }

  function bubble(text, seconds = 1.6) {
    fxEl.querySelectorAll('.bubble').forEach((b) => b.remove());
    const el = document.createElement('div');
    el.className = 'bubble';
    el.textContent = text;
    el.style.left = `${WIN_W / 2}px`;
    el.style.top = `${Math.max(0, catTopLocal() - 34)}px`;
    fxEl.appendChild(el);
    el.style.animationDuration = `${seconds}s`;
    setTimeout(() => el.remove(), seconds * 1000 + 100);
  }

  // ---------- Toestanden ----------
  function startWalk(targetX, speed = CONFIG.walkSpeed) {
    const d = displayAt(cat.x, cat.y);
    const half = sizeOf(WALK_FRAMES[0]).w / 2;
    cat.targetX = Math.max(d.bounds.x + half, Math.min(d.bounds.x + d.bounds.width - half, targetX));
    cat.speed = speed;
    cat.dir = cat.targetX >= cat.x ? 1 : -1;
    cat.mode = 'walk';
    setPose('walk');
  }

  function startIdle(pose, seconds) {
    cat.mode = pose.includes('sleep') ? 'sleep' : 'idle';
    cat.timer = seconds;
    setPose(pose);
  }

  function randomWalk() {
    const d = displayAt(cat.x, cat.y);
    const dist = rand(150, Math.min(700, d.bounds.width * 0.5));
    let dir = Math.random() < 0.5 ? -1 : 1;
    const nx = cat.x + dir * dist;
    if (nx < d.bounds.x + 80 || nx > d.bounds.x + d.bounds.width - 80) dir = -dir;
    startWalk(cat.x + dir * dist);
  }

  async function chaseCursor() {
    const p = await api.getCursor();
    const d = displayAt(cat.x, cat.y);
    if (!inX(d, p.x)) { randomWalk(); return; } // muis staat op een ander scherm
    startWalk(p.x, Math.abs(p.x - cat.x) > 400 ? CONFIG.runSpeed : CONFIG.walkSpeed * 1.4);
  }

  // Honger: om en om mopperen (met het lege bakje naast zich) en naar de muis lopen.
  const GRUMBLES = {
    hungry: { 'Miauw...': 3, 'Ik heb honger!': 3, 'Mijn bakje is leeg...': 2, 'Brokjes?': 2 },
    angry: { 'MIAUW!': 3, 'Grrr...': 3, 'Ik wil NU eten!': 2, 'Hssss!': 2, 'Pas op je iconen...': canPrank ? 1 : 0 },
  };
  function beHungry() {
    if (cat.pose === stage) { chaseCursor(); return; }
    startIdle(stage, rand(10, 18));
    if (!explaining) bubble(pick(GRUMBLES[stage]));
  }

  function feed() {
    api.fed();
    if (explaining) { explaining.forEach(clearTimeout); explaining = null; } // volgende keer opnieuw uitleggen
    stage = 'full';
    cat.mode = 'eat';
    cat.timer = 5;
    setPose('eat');
    bubble('Nom nom nom');
  }

  // De eerste keer: uitleggen wat er gaat gebeuren. Pas daarna mag hij aan de iconen zitten.
  function explain() {
    const lines = ['Ik heb honger!', 'Klik op mijn bakje om me te voeren', 'Doe je dat niet, dan word ik boos...'];
    if (canPrank) lines.push('...en dan verschuif ik je iconen!', 'Je bestanden blijven veilig, hoor', 'Terugzetten kan via het kat-icoon');
    tell(lines, stage, api.explained);
  }

  // Zittend een reeks ballonnen afspelen; daarna done(). Honger-uitleg wacht zolang dit loopt.
  function tell(lines, pose, done) {
    if (explaining) explaining.forEach(clearTimeout);
    const SECONDS = 3.5;
    startIdle(pose, lines.length * SECONDS);
    explaining = lines.map((line, i) => setTimeout(() => bubble(line, SECONDS), i * SECONDS * 1000));
    explaining.push(setTimeout(() => { explaining = null; done(); }, lines.length * SECONDS * 1000));
  }

  // Rondleiding: bij de eerste start vanzelf, daarna via het tray-menu.
  function tour() {
    const where = navigator.platform.startsWith('Mac') ? 'in de menubalk' : 'rechtsonder bij de klok';
    tell([
      catName ? `Hoi! Ik ben ${catName}` : 'Hoi! Ik ben je nieuwe kat',
      'Klik op me om me te aaien',
      'Sleep me om me op te pakken, of gooi me!',
      'Zo kan ik ook naar een ander scherm',
      `Mijn menu zit in het kat-icoon ${where}`,
      'Daar geef je me een naam of zet je een doos neer',
      'En vergeet me niet te voeren...',
    ], 'sit', api.toured);
  }

  // Begroeting die bij het tijdstip past.
  function greeting() {
    const now = new Date(), h = now.getHours();
    if (december() && now.getDate() >= 24 && now.getDate() <= 26) return 'Vrolijk kerstfeest!';
    return h < 6 ? 'Goeienacht!' : h < 12 ? 'Goeiemorgen!' : h < 18 ? 'Goeiemiddag!' : 'Goeienavond!';
  }

  // ---------- Bol wol: erachteraan rennen en ertegen tikken, tot hij moe is ----------
  const REACH = 50; // van het midden van de kat tot het midden van de bol bij een tik
  const yarnNearby = () => yarn !== null && !yarn.held && displayAt(yarn.x, yarn.y - 2) === displayAt(cat.x, cat.y);
  const canPlay = () => stage === 'full' && !paused && !explaining && performance.now() > tiredUntil;

  function startPlay(thrown) {
    play = { kicks: 0, max: Math.round(rand(3, 6)), time: 0, wait: 0 };
    goingToBox = false;
    cat.mode = 'yarn';
    setPose('walk');
    if (thrown) bubble(pick({ '!': 2, 'Wol!': 2, 'Hebbes!': 1 }));
  }

  function swat(dir) {
    cat.dir = dir;
    setPose('play');
    play.kicks++;
    play.wait = 0.6;
    if (Math.random() < 0.12) { // af en toe verstrikt
      play = null;
      startIdle('tangled', 12);
      bubble('Help?', 2.5);
      return;
    }
    api.kickYarn(dir * rand(280, 560), -rand(120, 380));
    if (Math.random() < 0.3) bubble(pick({ 'Pats!': 2, 'Hihi!': 1, 'Mrrp!': 2 }));
  }

  function playStep(dt) {
    play.time += dt;
    if (play.wait > 0) { play.wait -= dt; return; } // even na de tik
    if (play.kicks >= play.max) { // moe: even slapen
      play = null;
      tiredUntil = performance.now() + 5 * 60 * 1000;
      startIdle('sleep-curl', rand(30, 60));
      bubble(pick({ 'Gaaap... moe': 1, 'Even uitrusten...': 1 }), 2.5);
      return;
    }
    if (!yarnNearby() || play.time > 30 || stage !== 'full' || paused) { play = null; startIdle('sit', rand(3, 6)); return; }
    const d = yarn.x - cat.x;
    if (Math.abs(d) <= REACH && yarn.onFloor) { swat(d >= 0 ? 1 : -1); return; }
    cat.dir = d >= 0 ? 1 : -1;
    const move = Math.max(0, Math.min(CONFIG.runSpeed * dt, Math.abs(d) - REACH + 2));
    setPose('walk');
    if (move > 0) {
      const scr = displayAt(cat.x, cat.y), half = sizeOf(WALK_FRAMES[0]).w / 2;
      cat.x = Math.max(scr.bounds.x + half, Math.min(scr.bounds.x + scr.bounds.width - half, cat.x + cat.dir * move));
      stepLegs(move);
    }
  }

  // ---------- Iconen verslepen: over het bureaublad naar een icoon en ermee naar de plek van een ander ----------
  const ICON_MID = 24;                  // van de iconpositie (linksboven) naar het midden van het plaatje
  const MOUTH = { x: 60, y: 55 };       // van de pootjes van de kat naar zijn bek

  function sneakLeg() {
    const step = sneak.steps[sneak.i];
    const p = sneak.carrying ? step.to : step.from;
    const x = p.x + ICON_MID, y = p.y + ICON_MID;
    cat.dir = x >= cat.x ? 1 : -1;
    sneak.x = x - cat.dir * MOUTH.x; // met zijn bek bij het icoon
    sneak.y = y + MOUTH.y;
    cat.mode = 'sneak';
    setPose(sneak.carrying ? 'drag' : 'walk');
  }

  async function sneakArrived() {
    const mine = sneak;
    if (!mine.carrying) {
      mine.carrying = true;
      bubble(pick({ 'Hebbes!': 2, 'Hihi...': 2, 'Van mij!': 1 }));
      sneakLeg();
      return;
    }
    mine.busy = true;
    const ok = await api.prankStep(mine.i);
    if (cat.mode !== 'sneak' || sneak !== mine) return; // intussen opgepakt of op pauze gezet
    mine.busy = false;
    mine.carrying = false;
    mine.i++;
    if (ok && mine.i < mine.steps.length) { sneakLeg(); return; }
    cat.vx = 0; cat.vy = 0;
    cat.mode = 'fall'; // klaar: naar beneden springen
    setPose('fall');
    if (ok) bubble(pick({ 'Oeps!': 1, 'Had je maar moeten voeren!': 1 }), 2.5);
  }

  // ---------- Doos ----------
  let goingToBox = false;
  // Alleen naar een doos op hetzelfde scherm (lopen blijft binnen het scherm).
  const boxNearby = () => box !== null && displayAt(box.x, box.floor) === displayAt(cat.x, cat.y);

  function enterBox() {
    cat.x = box.x;
    if (Math.random() < 0.4) startIdle('box-sleep', rand(25, 50));
    else startIdle('box-sit', rand(8, 15));
    bubble(pick({ 'Mijn doos!': 2, 'Past precies!': 2, '*spint*': 1 }));
  }

  function leaveBox() {
    cat.mode = 'fall'; // eruit springen; bij de landing gaat hij zitten
    cat.vx = cat.dir * 120;
    cat.vy = -450;
    setPose('fall');
  }

  function sparkle() {
    for (let i = 0; i < 3; i++) setTimeout(() => floatText('✨'), i * 180);
  }

  function nextAction() {
    if (cat.pose.startsWith('box-')) { leaveBox(); return; }
    if (goingToBox) {
      goingToBox = false;
      if (box && Math.abs(cat.x - box.x) < 60) { enterBox(); return; }
    }
    if (paused) { startIdle('sleep-curl', 9999); return; }
    if (stage !== 'full') { beHungry(); return; }
    const toBox = boxNearby() ? 15 : 0;
    const toYarn = yarnNearby() && canPlay() ? 14 : 0;
    let choice;
    switch (cat.pose) {
      case 'tangled':
        startIdle('sit', rand(3, 6));
        bubble('Pfff, los!');
        return;
      case 'rose-sit':
        startIdle('rose-love', 4);
        bubble(pick({ 'Prrrrr...': 1, '*spint*': 1 }), 2.5);
        return;
      case 'walk':
        choice = pick({ sit: 35, loaf: 20, 'sit-bowtie': 8, walk: 27, sleep: 10, box: toBox, yarn: toYarn }); break;
      case 'sit':
      case 'sit-bowtie':
        choice = pick({ walk: 50, loaf: 18, sleep: 14, chase: 18, box: toBox, yarn: toYarn, wizard: dressed ? 0 : 4 }); break;
      case 'loaf':
        choice = pick({ sleep: 50, walk: 30, sit: 20 }); break;
      default: // na het slapen eerst even rechtop
        choice = 'sit';
    }
    switch (choice) {
      case 'walk': randomWalk(); break;
      case 'chase': chaseCursor(); break;
      case 'sit': startIdle('sit', rand(4, 10)); break;
      case 'sit-bowtie': startIdle('sit-bowtie', rand(5, 9)); bubble('*deftig*'); break;
      case 'loaf': startIdle('loaf', rand(8, 18)); break;
      case 'box': goingToBox = true; startWalk(box.x); break;
      case 'yarn': startPlay(false); break;
      case 'wizard':
        startIdle('hungry-wizard', rand(6, 9));
        bubble(pick({ 'Abracadabra!': 1, 'Hocus pocus!': 1, '*poef*': 1 }));
        sparkle();
        break;
      case 'sleep':
        startIdle(Math.random() < 0.5 ? 'sleep-curl' : 'sleep-stretch', rand(25, 60)); break;
    }
  }

  // ---------- Interactie ----------
  function hitTest(lx, ly) {
    const r = lastRect;
    if (lx < r.left || lx > r.left + r.w || ly < r.top || ly > r.top + r.h) return false;
    const m = masks[cat.sprite];
    let px = Math.floor(((lx - r.left) / r.w) * m.width);
    const py = Math.floor(((ly - r.top) / r.h) * m.height);
    if (r.flip) px = m.width - 1 - px;
    // Een klein beetje marge: kijk ook naar buurpixels.
    for (let dy = -3; dy <= 3; dy += 3) {
      for (let dx = -3; dx <= 3; dx += 3) {
        const x = px + dx, y = py + dy;
        if (x >= 0 && y >= 0 && x < m.width && y < m.height && m.alpha[y * m.width + x] > 40) return true;
      }
    }
    return false;
  }

  function hitBowl(lx, ly) {
    const r = bowlRect;
    return r !== null && cat.mode === 'idle' && lx >= r.left && lx <= r.left + r.w && ly >= r.top && ly <= r.top + r.h;
  }

  // De muispositie wordt zelf opgevraagd (elke frame) i.p.v. via mousemove: Windows stuurt
  // muisbewegingen niet betrouwbaar door naar een doorklikbaar venster.
  let mouseOver = false;
  let overCat = false;       // muis op de kat zelf (niet het bakje): dan het naamkaartje tonen
  let press = null;          // { sx, sy, dragging } in schermcoördinaten
  let cursor = null;         // laatste cursorpositie op het scherm { x, y, t }
  let prevCursor = null;
  let cursorPending = 0;     // tijdstip van het openstaande verzoek (0 = geen)

  function setMouseOver(over) {
    if (over === mouseOver) return;
    mouseOver = over;
    api.setIgnoreMouse(!over);
    catEl.classList.toggle('hover', over);
  }

  function pollCursor() {
    // Vangnet: een verzoek dat na slaapstand nooit antwoord krijgt mag de muis niet voorgoed blokkeren.
    if (cursorPending && performance.now() - cursorPending < 1000) return;
    const id = cursorPending = performance.now();
    api.getCursor().then((p) => {
      if (id !== cursorPending) return; // verouderd antwoord
      cursorPending = 0;
      prevCursor = cursor;
      cursor = { x: p.x, y: p.y, t: performance.now() };
      handleCursor();
    });
  }

  function handleCursor() {
    if (!press) {
      // Klikbaar maken als de muis op de kat of het bakje staat, anders klikken er doorheen.
      const lx = cursor.x - winPos.x, ly = cursor.y - winPos.y;
      overCat = hitTest(lx, ly);
      setMouseOver(hitBowl(lx, ly) || overCat);
      return;
    }
    if (!press.dragging && Math.hypot(cursor.x - press.sx, cursor.y - press.sy) > 6) {
      press.dragging = true;
      cat.mode = 'held';
      cat.vx = 0; cat.vy = 0;
      setPose('held');
      catEl.classList.add('grab');
      bubble(pick({ 'Hé!': 1, 'Mrrp?': 1, 'Zet me neer!': 1 }));
    }
    if (press.dragging && cat.mode === 'held') {
      if (prevCursor) {
        const dt = Math.max(8, cursor.t - prevCursor.t) / 1000;
        // Snelheid licht uitmiddelen zodat gooien natuurlijk voelt.
        cat.vx = cat.vx * 0.5 + ((cursor.x - prevCursor.x) / dt) * 0.5;
        cat.vy = cat.vy * 0.5 + ((cursor.y - prevCursor.y) / dt) * 0.5;
      }
      cat.x = cursor.x;
      cat.y = cursor.y + sizeOf('held').h * 0.9; // bij het nekvel vast
    }
  }

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (hitBowl(e.clientX, e.clientY)) { feed(); return; }
    if (!hitTest(e.clientX, e.clientY)) return;
    press = { sx: winPos.x + e.clientX, sy: winPos.y + e.clientY, dragging: false };
  });

  window.addEventListener('mouseup', () => {
    if (!press) return;
    if (press.dragging) {
      catEl.classList.remove('grab');
      cat.mode = 'fall';
      setPose('fall');
      cat.vx = Math.max(-900, Math.min(900, cat.vx));
      cat.vy = Math.max(-900, Math.min(900, cat.vy));
    } else {
      pet();
    }
    press = null;
  });

  const roseEarned = petCounter(); // zie petting.js

  function pet() {
    if (cat.pose === 'tangled') { // losmaken
      startIdle('sit', rand(4, 6));
      bubble('Dankjewel!');
      for (let i = 0; i < 3; i++) setTimeout(() => floatText('♥', 'heart'), i * 180);
      return;
    }
    if (cat.mode === 'sleep') {
      bubble(pick({ '?!': 1, 'Mrrhh...': 1 }));
      startIdle(cat.pose === 'box-sleep' ? 'box-sit' : 'sit', rand(3, 6));
      return;
    }
    if (cat.mode === 'walk') startIdle('sit', rand(4, 8));
    // Vaak geaaid: een roos als dank. Niet met honger, in de doos of midden in iets anders.
    const calm = cat.mode === 'idle' && stage === 'full' && !paused && !cat.pose.startsWith('box-');
    if (calm && roseEarned(Date.now())) {
      goingToBox = false;
      startIdle('rose-sit', 10);
      bubble(pick({ 'Voor jou!': 2, 'Jij bent lief!': 1, 'Deze is voor jou ♥': 1, 'Speciaal geplukt!': 1 }), 2.5);
    } else bubble(pick({ 'Miauw!': 3, 'Prrrr': 3, 'Mrrp!': 2, 'Nog een keer!': 1 }));
    for (let i = 0; i < 3; i++) setTimeout(() => floatText('♥', 'heart'), i * 180);
    cat.pulse = 1;
  }

  // ---------- Berichten van het hoofdproces ----------
  function dropOnPrimary() {
    const p = primary();
    cat.x = p.bounds.x + p.bounds.width / 2;
    cat.y = p.bounds.y + 150;
    cat.vx = 0; cat.vy = 0;
    cat.mode = 'fall';
    setPose('fall');
  }

  api.onDisplaysChanged((info) => {
    screens = info;
    const onScreen = screens.displays.some((d) => inX(d, cat.x));
    if (!onScreen) dropOnPrimary();
    else if (cat.mode !== 'held') { cat.mode = 'fall'; cat.vx = 0; cat.vy = 0; }
  });
  api.onHunger((h) => {
    stage = h.stage;
    const calm = !paused && ['idle', 'walk', 'sleep'].includes(cat.mode);
    if (calm && stage !== 'full' && !h.explained && !explaining) explain();
  });
  api.onPrank((steps) => {
    if (paused || stage === 'full' || !['idle', 'walk', 'sleep'].includes(cat.mode)) return;
    sneak = { steps, i: 0, carrying: false, busy: false };
    sneakLeg();
  });
  api.onSay((text) => bubble(text, 2.5));
  api.onUpdateReady(() => {
    bubble('Nieuwe versie klaar!');
  });
  api.onPaused((p) => {
    paused = p;
    if (p) { bubble('Welterusten'); startIdle('sleep-curl', 9999); }
    else { bubble(greeting()); startIdle('sit', 3); }
  });
  api.onName((name) => { catName = name; });
  api.onBox((b) => {
    const isNew = !box; // ook bij verslepen komt er een bericht; alleen een nieuwe doos is spannend
    box = b;
    if (b && isNew && !paused && stage === 'full' && ['idle', 'walk'].includes(cat.mode)) { // nieuwe doos: meteen gaan kijken
      bubble('Een doos!');
      if (boxNearby()) { goingToBox = true; startWalk(b.x, CONFIG.walkSpeed * 1.4); }
    }
    if (!b && cat.pose.startsWith('box-')) leaveBox(); // doos weggehaald terwijl hij erin zat
  });
  api.onWizard((on) => {
    dressed = on;
    setSprite(cat.base);
    if (on) { bubble('Tadaa!'); sparkle(); } else bubble('Hoed af');
  });
  api.onTour(tour);
  api.onGreet(() => { if (!paused) bubble(pick({ [greeting()]: 2, 'Je bent er weer!': 2 }), 2.5); });
  api.onYarn((s) => {
    yarn = s;
    if (!s && cat.mode === 'yarn') { play = null; startIdle('sit', rand(3, 6)); return; }
    // Weggegooid of weggeduwd: erachteraan.
    const calm = ['idle', 'walk'].includes(cat.mode) && !cat.pose.startsWith('box-') && cat.pose !== 'tangled';
    if (s && !s.held && Math.abs(s.vx) > 250 && calm && canPlay() && yarnNearby()) startPlay(true);
  });
  api.onPrankSetting((on) => {
    canPrank = api.canPrank && on;
    GRUMBLES.angry['Pas op je iconen...'] = canPrank ? 1 : 0;
  });
  if (init.tour && !paused) setTimeout(tour, 3000); // eerst landen op de taakbalk
  api.onCallCat(() => {
    dropOnPrimary();
    bubble('Ik kom!');
  });

  // ---------- Hoofdlus ----------
  let prev = performance.now();
  let t = 0;
  function frame(now) {
    requestAnimationFrame(frame); // bovenaan: een fout in één frame mag de kat niet voorgoed stilzetten
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    t += dt;

    let rot = 0;

    switch (cat.mode) {
      case 'walk': {
        const step = cat.speed * dt;
        const diff = cat.targetX - cat.x;
        if (Math.abs(diff) <= step) { cat.x = cat.targetX; nextAction(); }
        else {
          cat.x += Math.sign(diff) * step;
          stepLegs(step);
        }
        break;
      }
      case 'sneak': {
        if (sneak.busy) break;
        const step = CONFIG.sneakSpeed * dt;
        const dx = sneak.x - cat.x, dy = sneak.y - cat.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= step) { cat.x = sneak.x; cat.y = sneak.y; sneakArrived(); }
        else {
          cat.x += (dx / dist) * step;
          cat.y += (dy / dist) * step;
          stepLegs(step);
        }
        break;
      }
      case 'yarn':
        playStep(dt);
        break;
      case 'idle':
        cat.timer -= dt;
        if (cat.timer <= 0) nextAction();
        break;
      case 'sleep':
        cat.timer -= dt;
        cat.zTimer -= dt;
        if (cat.zTimer <= 0) { floatText('z'); cat.zTimer = rand(1.5, 2.6); }
        if (cat.timer <= 0) nextAction();
        break;
      case 'eat':
        rot = Math.sin(t * 9) * 1.5; // happen
        cat.timer -= dt;
        if (cat.timer <= 0) {
          startIdle('sit', rand(4, 8));
          bubble(pick({ 'Lekker!': 2, 'Dankjewel!': 2, 'Prrrrr...': 1 }));
          for (let i = 0; i < 3; i++) setTimeout(() => floatText('♥', 'heart'), i * 180);
        }
        break;
      case 'held':
        rot = Math.max(-25, Math.min(25, cat.vx / 40));
        break;
      case 'fall': {
        cat.vy += CONFIG.gravity * dt;
        cat.x += cat.vx * dt;
        cat.y += cat.vy * dt;
        cat.vx *= 0.98;
        // Niet buiten alle schermen vliegen: tegen de buitenranden stuiteren.
        const left = Math.min(...screens.displays.map((d) => d.bounds.x));
        const right = Math.max(...screens.displays.map((d) => d.bounds.x + d.bounds.width));
        const half = sizeOf(cat.sprite).w / 2;
        if (cat.x < left + half) { cat.x = left + half; cat.vx = Math.abs(cat.vx) * 0.5; }
        if (cat.x > right - half) { cat.x = right - half; cat.vx = -Math.abs(cat.vx) * 0.5; }
        rot = Math.max(-20, Math.min(20, cat.vx / 50));
        const floor = currentFloor();
        if (cat.y >= floor) {
          const hard = cat.vy > 900;
          cat.y = floor;
          cat.vy = 0; cat.vx = 0;
          cat.pulse = 1.6;
          startIdle('sit', rand(2, 5));
          if (hard) bubble('Oef!');
        }
        break;
      }
    }

    if (!['held', 'fall', 'sneak'].includes(cat.mode)) cat.y = currentFloor();

    // Kleine "plof" bij een pose-wissel.
    cat.pulse = Math.max(0, cat.pulse - dt * 5);
    const squash = 1 - 0.06 * Math.sin(cat.pulse * Math.PI);
    // Ademhalen in rust/slaap.
    const breathe = (cat.mode === 'idle' || cat.mode === 'sleep')
      ? 1 + Math.sin(t * (cat.mode === 'sleep' ? 1.6 : 2.4)) * 0.012 : 1;

    // Venster naar de kat verplaatsen als het verandert, en elke seconde sowieso
    // (vangnet voor als Windows het venster stiekem verplaatst heeft).
    const wx = Math.round(cat.x - WIN_W / 2);
    const wy = Math.round(cat.y - (WIN_H - CONFIG.bottomPad));
    const moved = wx !== winPos.x || wy !== winPos.y;
    if (moved || now - lastMoveSent > 1000) {
      winPos = { x: wx, y: wy };
      lastMoveSent = now;
      api.moveWindow(wx, wy);
    }

    // Etensbakje: naast de kat als hij honger heeft en stilzit, of als hij eet.
    const bowl = cat.mode === 'eat' ? 'bowl-full' : cat.mode === 'idle' && stage !== 'full' ? 'bowl-empty' : null;
    bowlEl.hidden = !bowl;
    bowlRect = null;
    if (bowl) {
      const b = sizeOf(bowl);
      cat.dir = bowlSide(displayAt(cat.x, cat.y), cat.x, cat.dir, BOWL_X + b.w / 2);
      bowlRect = { left: WIN_W / 2 + cat.dir * BOWL_X - b.w / 2, top: WIN_H - CONFIG.bottomPad - b.h, ...b };
      const src = `../sprites/${bowl}.png`;
      if (bowlEl.getAttribute('src') !== src) bowlEl.src = src;
      bowlEl.style.width = `${b.w}px`;
      bowlEl.style.height = `${b.h}px`;
      bowlEl.style.left = `${bowlRect.left}px`;
      bowlEl.style.top = `${bowlRect.top}px`;
    }

    // Kat tekenen: onderaan in het midden van het venster.
    const { w, h } = sizeOf(cat.sprite);
    const natural = SPRITES[cat.sprite].dir;
    const flip = natural !== 0 && natural !== cat.dir;
    const left = WIN_W / 2 - w / 2;
    const top = WIN_H - CONFIG.bottomPad - h;
    lastRect = { left, top, w, h, flip };

    catEl.style.width = `${w}px`;
    catEl.style.height = `${h}px`;
    catEl.style.transform =
      `translate(${left}px, ${top}px) rotate(${rot}deg) ` +
      `scale(${flip ? -1 : 1}, ${squash * breathe})`;

    // Naamkaartje boven de kat als de muis erop staat (of hij vastgehouden wordt); niet tegelijk met een tekstballon.
    const showName = catName !== '' && (overCat || press !== null) && !fxEl.querySelector('.bubble');
    nameEl.hidden = !showName;
    if (showName) {
      if (nameEl.textContent !== catName) nameEl.textContent = catName;
      nameEl.style.left = `${WIN_W / 2}px`;
      nameEl.style.top = `${Math.max(0, top - 26)}px`;
    }

    pollCursor();
  }

  if (paused) startIdle('sleep-curl', 9999);
  else {
    setPose('sit');
    if (!spot) bubble(greeting());
    else if (init.greet) setTimeout(() => bubble(pick({ [greeting()]: 2, 'Je bent er weer!': 2 }), 2.5), 1500);
  }
  requestAnimationFrame(frame);
})();
