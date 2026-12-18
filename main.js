// Hoofdproces: een klein transparant venster dat met de kat meebeweegt (dus over alle schermen) + tray-icoon.
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');
const { Hunger } = require('./hunger');
const icons = require('./icons');
const { loadName, saveName } = require('./name');
const { loadToys, saveToys, boxOnFloor } = require('./toys');
const { wakeDetector, greetDetector } = require('./wake');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// Chromium stopt met tekenen als Windows denkt dat het venster niet zichtbaar is (scherm uit, vergrendeld)
// en begint soms niet opnieuw: de kat bevriest dan en is niet meer op te pakken. Daarom uit.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

// Grootte van het kat-venster (DIP). De kat staat onderaan in het midden; erboven is ruimte voor ballonnen.
const WIN_W = 320;
const WIN_H = 280;

let win = null;
let nameWin = null;
let tray = null;
let paused = false;
let updateStatus = null; // null | 'checking' | 'downloading' | 'ready' | 'available' (alleen macOS) | 'none' | 'error'
const IS_MAC = process.platform === 'darwin';

// "Starten met Windows": bij een portable .exe het echte .exe-pad gebruiken (niet de uitpakmap),
// en zonder packaging moet electron.exe het pad naar deze map meekrijgen.
function loginOptions() {
  if (process.env.PORTABLE_EXECUTABLE_FILE) return { path: process.env.PORTABLE_EXECUTABLE_FILE };
  if (!app.isPackaged) return { path: process.execPath, args: [app.getAppPath()] };
  return {};
}

// Sprites via fs lezen: dat werkt ook binnen het app.asar-archief van de .exe.
function loadSprite(name) {
  return nativeImage.createFromBuffer(fs.readFileSync(path.join(__dirname, 'sprites', `${name}.png`)));
}

function displaysInfo() {
  const primary = screen.getPrimaryDisplay();
  return {
    primaryId: primary.id,
    displays: screen.getAllDisplays().map((d) => ({ id: d.id, bounds: d.bounds, workArea: d.workArea })),
  };
}

function createWindow() {
  const p = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    x: Math.round(p.x + p.width / 2 - WIN_W / 2),
    y: p.y + p.height - WIN_H,
    width: WIN_W,
    height: WIN_H,
    transparent: true,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // 'screen-saver' niveau zorgt dat de kat ook boven de taakbalk zichtbaar is.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function sendDisplays() {
  const info = displaysInfo();
  if (!info.displays.length) return; // tijdens slaapstand kan er even geen scherm zijn
  if (win && !win.isDestroyed()) win.webContents.send('displays-changed', info);
  if (yarnWin && !yarnWin.isDestroyed()) yarnWin.webContents.send('displays-changed', info);
}

// Na slaapstand, ontgrendelen of een scherm dat uit was kan het venster of de renderer vastzitten (kat niet meer klikbaar).
// Daarom krijgt de kat een heel nieuw venster, op de plek waar hij stond.
let wakeTimer = null;
let catSpot = null; // { x: midden, y: pootjes } voor het nieuwe venster; null = midden op het hoofdscherm
function reviveAfterWake() {
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => {
    if (!screen.getAllDisplays().length) return reviveAfterWake();
    const old = win;
    if (!old.isDestroyed()) {
      const b = old.getBounds();
      catSpot = { x: b.x + WIN_W / 2, y: b.y + WIN_H - 20 }; // iets boven de vloer, zodat displayAt dit scherm kiest
    }
    createWindow(); // eerst het nieuwe: zonder vensters sluit de app af
    old.destroy();
  }, 2000); // schermen hebben na het ontwaken even nodig
}

// Elke 3 seconden: weer bovenop zetten, want Windows haalt de taakbalk soms naar voren.
// Meteen ook kijken of er net iemand terug is (zie wake.js).
const justBack = wakeDetector();
const greetBack = greetDetector();
let pendingGreet = false; // na lange afwezigheid: de kat begroet je (ook als hij net een nieuw venster krijgt)
function tick() {
  const now = Date.now(), idle = powerMonitor.getSystemIdleTime();
  if (justBack(now, idle)) reviveAfterWake();
  if (greetBack(now, idle)) {
    pendingGreet = true;
    setTimeout(() => { if (pendingGreet) { pendingGreet = false; send('greet'); } }, 5000); // na een eventueel nieuw venster
  }
  if (boxWin && !boxWin.isDestroyed()) boxWin.setAlwaysOnTop(true, 'screen-saver');
  if (yarnWin && !yarnWin.isDestroyed()) yarnWin.setAlwaysOnTop(true, 'screen-saver');
  catOnTop();
}

// De kat altijd vóór de doos (beide 'screen-saver'; wie als laatste naar voren komt staat bovenop).
function catOnTop() {
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
}

function buildTrayMenu() {
  const login = app.getLoginItemSettings(loginOptions()).openAtLogin;
  return Menu.buildFromTemplate([
    { label: `Kat-companion v${app.getVersion()}`, enabled: false },
    { type: 'separator' },
    {
      label: paused ? 'Wakker maken' : 'Laten slapen (pauze)',
      click: () => {
        paused = !paused;
        win.webContents.send('set-paused', paused);
        tray.setContextMenu(buildTrayMenu());
      },
    },
    { label: catName ? `Naam: ${catName} (wijzigen...)` : 'Naam geven...', click: openNameWindow },
    { label: 'Rondleiding', click: () => send('tour') },
    { label: 'Naar het hoofdscherm roepen', click: () => win.webContents.send('call-cat') },
    toys.box ? { label: 'Doos weghalen', click: removeBox } : { label: 'Doos neerzetten', click: putBoxNearCat },
    toys.yarn ? { label: 'Bol wol weghalen', click: removeYarn } : { label: 'Bol wol neerleggen', click: putYarnNearCat },
    {
      label: 'Tovenaarshoed op',
      type: 'checkbox',
      checked: toys.wizard,
      click: (item) => { toys.wizard = item.checked; saveToysSafe(); send('wizard', toys.wizard); },
    },
    {
      label: IS_MAC ? 'Starten bij inloggen' : 'Starten met Windows',
      type: 'checkbox',
      checked: login,
      click: (item) => app.setLoginItemSettings({ ...loginOptions(), openAtLogin: item.checked }),
    },
    ...(process.platform === 'win32' ? [
      {
        label: 'Iconen verschuiven bij honger',
        type: 'checkbox',
        checked: toys.prank,
        click: (item) => {
          toys.prank = item.checked;
          if (!toys.prank) prankSteps = []; // een grap die bezig is stopt
          saveToysSafe();
          send('prank-setting', toys.prank);
        },
      },
      { label: 'Iconen terugzetten', click: restoreIcons },
    ] : []),
    { type: 'separator' },
    updateStatus === 'ready'
      ? { label: 'Update installeren en herstarten', click: () => autoUpdater.quitAndInstall() }
      : updateStatus === 'available'
      ? { label: 'Download de nieuwste versie van GitHub', click: () => shell.openExternal('https://github.com/IngmarDeRuiter/kat-companion/releases/latest') }
      : {
        label: {
          checking: 'Zoeken naar updates...',
          downloading: 'Update wordt gedownload...',
          none: 'Zoek naar updates (je hebt de nieuwste)',
          error: 'Zoek naar updates (vorige keer mislukt)',
        }[updateStatus] || 'Zoek naar updates',
        enabled: app.isPackaged && updateStatus !== 'checking' && updateStatus !== 'downloading',
        click: () => checkForUpdates(),
      },
    { label: 'Afsluiten', click: () => app.quit() },
  ]);
}

function createTray() {
  tray = new Tray(loadSprite('sit').resize({ height: 16 }));
  tray.setToolTip(catName || 'Kat-companion');
  tray.setContextMenu(buildTrayMenu());
}

// ---------- Automatische updates (GitHub Releases, zie CLAUDE.md) ----------
function setUpdateStatus(status) {
  updateStatus = status;
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function checkForUpdates() {
  if (!app.isPackaged) return; // in dev (npm start) bestaat er geen release om mee te vergelijken
  if (IS_MAC) return checkMacRelease();
  autoUpdater.checkForUpdates().catch(() => setUpdateStatus('error'));
}

// macOS: zichzelf updaten kan alleen met een ondertekende app, dus alleen kijken of er een nieuwere .dmg is.
async function checkMacRelease() {
  setUpdateStatus('checking');
  try {
    const res = await net.fetch('https://api.github.com/repos/IngmarDeRuiter/kat-companion/releases/latest');
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const rel = await res.json();
    const hasDmg = (rel.assets || []).some((a) => a.name.endsWith('.dmg'));
    // shortcut: elke andere tag dan de eigen versie telt als nieuwer; klopt zolang releases alleen omhoog gaan
    setUpdateStatus(hasDmg && rel.tag_name !== `v${app.getVersion()}` ? 'available' : 'none');
  } catch {
    setUpdateStatus('error');
  }
}

function setupAutoUpdates() {
  if (!app.isPackaged) return;
  if (IS_MAC) {
    setTimeout(checkForUpdates, 10 * 1000);
    setInterval(checkForUpdates, 4 * 60 * 60 * 1000);
    return;
  }
  autoUpdater.autoDownload = true;          // op de achtergrond downloaden
  autoUpdater.autoInstallOnAppQuit = true;  // installeren zodra de kat afgesloten wordt (of de pc uitgaat)
  autoUpdater.on('checking-for-update', () => setUpdateStatus('checking'));
  autoUpdater.on('update-available', () => setUpdateStatus('downloading'));
  autoUpdater.on('update-not-available', () => setUpdateStatus('none'));
  autoUpdater.on('error', () => setUpdateStatus('error')); // geen internet e.d.: gewoon later opnieuw
  autoUpdater.on('update-downloaded', (info) => {
    setUpdateStatus('ready');
    if (win && !win.isDestroyed()) win.webContents.send('update-ready', info.version);
  });
  setTimeout(checkForUpdates, 10 * 1000);                // kort na het opstarten
  setInterval(checkForUpdates, 4 * 60 * 60 * 1000);       // en daarna elke 4 uur
}

// ---------- Voeren (zie hunger.js en icons.js) ----------
const ICONS_FILE = path.join(app.getPath('userData'), 'icons.json');
let hunger = null;
let prankSteps = [];
let iconJob = Promise.resolve(); // grap en terugzetten nooit tegelijk

function send(channel, ...args) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

function pushHunger() {
  send('hunger', { stage: hunger.stage, explained: hunger.explained });
}

function setupHunger() {
  hunger = new Hunger(path.join(app.getPath('userData'), 'hunger.json'));
  setInterval(() => {
    pushHunger();
    if (process.platform === 'win32' && toys.prank && !paused && hunger.prankDue()) prankIcons();
  }, 10 * 1000);
  setInterval(() => hunger.save(), 60 * 1000); // Windows sluit af zonder before-quit
  app.on('before-quit', () => hunger.save());
}

// De kat loopt zelf naar de iconen; pas als hij aankomt vraagt de renderer om de stap uit te voeren ('prank-step').
function prankIcons() {
  hunger.lastPrank = Date.now();
  iconJob = iconJob.then(() => icons.plan()).then(
    ({ origin, steps }) => {
      prankSteps = steps;
      const toScreen = (p) => screen.screenToDipPoint({ x: p.x + origin.x, y: p.y + origin.y });
      if (steps.length) send('prank', steps.map(({ from, to }) => ({ from: toScreen(from), to: toScreen(to) })));
    },
    (err) => console.error('Iconen opvragen mislukt:', err.message),
  );
}

function restoreIcons() {
  prankSteps = []; // een grap die nog bezig is niet afmaken
  iconJob = iconJob.then(() => icons.restore(ICONS_FILE)).then(
    (moved) => send('say', moved ? 'Alles staat weer op zijn plek' : 'Ik heb niks verschoven!'),
    (err) => { console.error('Iconen terugzetten mislukt:', err.message); send('say', 'Terugzetten lukte niet...'); },
  );
}

// ---------- Naam (zie name.js) ----------
const NAME_FILE = path.join(app.getPath('userData'), 'name.json');
let catName = loadName(NAME_FILE);

// Klein venstertje om de naam in te typen (Electron heeft geen prompt()).
function openNameWindow() {
  if (nameWin && !nameWin.isDestroyed()) { nameWin.show(); nameWin.focus(); return; }
  nameWin = new BrowserWindow({
    width: 340,
    height: 160,
    useContentSize: true, // maat van de inhoud, zonder titelbalk (verschilt per systeem)
    title: 'Naam van de kat',
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'name-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  nameWin.setMenuBarVisibility(false);
  nameWin.loadFile(path.join(__dirname, 'renderer', 'name.html'));
  nameWin.once('ready-to-show', () => {
    if (IS_MAC) app.focus({ steal: true }); // zonder Dock-icoon komt het venster anders niet naar voren
    nameWin.show();
    nameWin.focus();
  });
  nameWin.on('closed', () => { nameWin = null; });
}

ipcMain.handle('get-name', () => catName);
ipcMain.on('set-name', (_e, text) => {
  const before = catName;
  try { catName = saveName(NAME_FILE, text); } catch (err) { console.error('Naam opslaan mislukt:', err.message); }
  send('name', catName);
  if (catName && catName !== before) send('say', `Ik heet nu ${catName}!`);
  if (tray) { tray.setToolTip(catName || 'Kat-companion'); tray.setContextMenu(buildTrayMenu()); }
  if (nameWin && !nameWin.isDestroyed()) nameWin.close();
});
ipcMain.on('close-name-window', () => { if (nameWin && !nameWin.isDestroyed()) nameWin.close(); });

// ---------- Speelgoed: doos en tovenaarshoed (zie toys.js) ----------
const TOYS_FILE = path.join(app.getPath('userData'), 'toys.json');
const toys = loadToys(TOYS_FILE);
const BOX_SCALE = 0.3 * 1.87; // zelfde maat als box-sit/box-sleep in cat.js (CONFIG.scale * mul)
let boxWin = null;
let boxInside = false; // zit de kat erin, dan tekent het kattenvenster de doos en is dit venster weg

function saveToysSafe() {
  try { saveToys(TOYS_FILE, toys); } catch (err) { console.error('Speelgoed opslaan mislukt:', err.message); }
}

function boxSize() {
  const s = loadSprite('box-empty').getSize();
  return { w: Math.round(s.width * BOX_SCALE), h: Math.round(s.height * BOX_SCALE) };
}

// Wat de kat van de doos weet: midden, vloer en breedte (null = geen doos).
function boxInfo() {
  return toys.box && { x: toys.box.x, floor: toys.box.y, w: boxSize().w };
}

// Doos neerzetten met het midden van de onderkant bij (x, y); hij valt op de vloer van dat scherm.
function placeBox(x, y) {
  const { displays } = displaysInfo();
  if (!displays.length) return; // tijdens slaapstand kan er even geen scherm zijn
  toys.box = boxOnFloor(displays, x, y, boxSize().w);
  saveToysSafe();
  showBoxWindow();
  send('box', boxInfo());
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function putBoxNearCat() {
  const b = win.getBounds();
  placeBox(b.x + WIN_W / 2 + 150, b.y + WIN_H); // naast de kat; boxOnFloor houdt hem op het scherm
}

function removeBox() {
  toys.box = null;
  saveToysSafe();
  if (boxWin && !boxWin.isDestroyed()) boxWin.destroy();
  send('box', null);
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function showBoxWindow() {
  const { w, h } = boxSize();
  const bounds = { x: Math.round(toys.box.x - w / 2), y: Math.round(toys.box.y - h), width: w, height: h };
  if (boxWin && !boxWin.isDestroyed()) { boxWin.setBounds(bounds); return; }
  boxWin = new BrowserWindow({
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
  });
  boxWin.setAlwaysOnTop(true, 'screen-saver');
  boxWin.loadFile(path.join(__dirname, 'renderer', 'box.html'));
  boxWin.once('ready-to-show', () => { if (!boxInside) boxWin.showInactive(); catOnTop(); });
  // Na slepen op de vloer zetten. Even wachten: op macOS komt dit event ook tijdens het slepen.
  let snapTimer = null;
  boxWin.on('moved', () => {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      if (!boxWin || boxWin.isDestroyed() || !toys.box) return;
      const b = boxWin.getBounds();
      const x = b.x + b.width / 2, y = b.y + b.height;
      if (Math.abs(x - toys.box.x) <= 1 && Math.abs(y - toys.box.y) <= 1) return; // staat er al
      placeBox(x, y);
    }, 300);
  });
  boxWin.on('closed', () => { boxWin = null; });
}

function setBoxInside(inside) {
  boxInside = inside;
  if (!boxWin || boxWin.isDestroyed()) return;
  if (inside) boxWin.hide();
  else { boxWin.showInactive(); catOnTop(); }
}

ipcMain.on('box-inside', (_e, inside) => setBoxInside(inside));

// ---------- Bol wol: eigen venster met eigen natuurkunde (renderer/yarn.js) ----------
const YARN_W = 150, YARN_H = 60;
let yarnWin = null;
let yarnState = null; // laatste stand van de bol: { x, y (onderkant), vx, onFloor, held, rest }

function showYarn() {
  if (yarnWin && !yarnWin.isDestroyed()) return;
  yarnWin = new BrowserWindow({
    width: YARN_W,
    height: YARN_H,
    transparent: true,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'yarn-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  yarnWin.setAlwaysOnTop(true, 'screen-saver');
  yarnWin.setIgnoreMouseEvents(true, { forward: true });
  yarnWin.loadFile(path.join(__dirname, 'renderer', 'yarn.html'));
  yarnWin.once('ready-to-show', () => { yarnWin.showInactive(); catOnTop(); });
  yarnWin.on('closed', () => { yarnWin = null; });
}

function putYarnNearCat() {
  const b = win.getBounds();
  toys.yarn = { x: b.x + WIN_W / 2 - 160 }; // naast de kat; yarn.js zet hem op een scherm als dit erbuiten valt
  saveToysSafe();
  showYarn();
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function removeYarn() {
  toys.yarn = null;
  saveToysSafe();
  if (yarnWin && !yarnWin.isDestroyed()) yarnWin.destroy();
  yarnState = null;
  send('yarn', null);
  if (tray) tray.setContextMenu(buildTrayMenu());
}

const yarnAlive = () => yarnWin && !yarnWin.isDestroyed();
ipcMain.handle('yarn-init', () => ({ ...displaysInfo(), x: toys.yarn ? toys.yarn.x : null, winW: YARN_W, winH: YARN_H }));
ipcMain.on('move-yarn', (_e, x, y) => {
  if (yarnAlive()) yarnWin.setBounds({ x: Math.round(x), y: Math.round(y), width: YARN_W, height: YARN_H });
});
ipcMain.on('yarn-ignore', (_e, ignore) => {
  if (!yarnAlive()) return;
  if (ignore) yarnWin.setIgnoreMouseEvents(true, { forward: true });
  else yarnWin.setIgnoreMouseEvents(false);
});
ipcMain.on('yarn-state', (_e, s) => {
  if (!toys.yarn) return; // net weggehaald
  yarnState = s;
  send('yarn', s);
  if (s.rest && Math.abs(toys.yarn.x - s.x) > 2) { toys.yarn = { x: Math.round(s.x) }; saveToysSafe(); }
});
ipcMain.on('yarn-kick', (_e, vx, vy) => { if (yarnAlive()) yarnWin.webContents.send('kick', vx, vy); });

// ---------- IPC ----------
ipcMain.on('fed', () => { hunger.feed(); pushHunger(); });
ipcMain.handle('prank-step', (_e, i) => {
  const step = prankSteps[i];
  if (!step) return false;
  const job = iconJob.then(() => icons.doStep(ICONS_FILE, step)).then(
    () => true,
    (err) => { console.error('Iconen verschuiven mislukt:', err.message); return false; },
  );
  iconJob = job;
  return job;
});
ipcMain.on('explained', () => hunger.markExplained());
ipcMain.on('toured', () => { toys.toured = true; saveToysSafe(); });

ipcMain.on('set-ignore-mouse', (_e, ignore) => {
  if (!win || win.isDestroyed()) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
});

// Renderer geeft de linkerbovenhoek van het venster in schermcoördinaten (DIP).
ipcMain.on('move-window', (_e, x, y) => {
  if (!win || win.isDestroyed()) return;
  // setBounds i.p.v. setPosition: houdt de grootte vast bij schermen met verschillende schaal.
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: WIN_W, height: WIN_H });
});

function takeGreet() { const g = pendingGreet; pendingGreet = false; return g; }

ipcMain.handle('get-init', () => {
  setBoxInside(false); // nieuw kattenvenster (ook na slaapstand): de kat begint buiten de doos
  return { ...displaysInfo(), paused, name: catName, box: boxInfo(), wizard: toys.wizard, prank: toys.prank, tour: !toys.toured, yarn: yarnState, greet: takeGreet(), spot: catSpot, winW: WIN_W, winH: WIN_H };
});

ipcMain.handle('get-cursor', () => screen.getCursorScreenPoint());

// Alfa-maskers van de sprites, zodat de renderer alleen op de kat zelf klikbaar is
// (canvas.getImageData werkt niet betrouwbaar met file://-afbeeldingen).
ipcMain.handle('get-sprite-masks', (_e, names) => {
  const masks = {};
  for (const name of names) {
    const img = loadSprite(name);
    const { width, height } = img.getSize();
    const bgra = img.toBitmap();
    const alpha = new Uint8Array(width * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = bgra[i * 4 + 3];
    masks[name] = { width, height, alpha };
  }
  return masks;
});

app.whenReady().then(() => {
  if (IS_MAC) app.dock.hide(); // alleen de kat en het menubalk-icoon, geen Dock-icoon
  createWindow();
  setInterval(tick, 3000);
  createTray();
  if (toys.box) placeBox(toys.box.x, toys.box.y); // doos van de vorige keer terugzetten
  if (toys.yarn) showYarn();
  setupHunger();
  setupAutoUpdates();
  screen.on('display-metrics-changed', sendDisplays);
  screen.on('display-added', sendDisplays);
  screen.on('display-removed', sendDisplays);
  powerMonitor.on('resume', reviveAfterWake);
  powerMonitor.on('unlock-screen', reviveAfterWake);
});

app.on('window-all-closed', () => app.quit());
