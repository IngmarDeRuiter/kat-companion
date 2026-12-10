# Kat-companion

Een desktop-huisdier voor Windows: een pixel-art kat die over de taakbalk loopt, gaat zitten, slaapt, reageert op de muis en naar andere schermen gesleept kan worden. Gebouwd met Electron (geen Python op deze PC, Node wel). Gedeeld via een installer op GitHub Releases die zichzelf automatisch updatet.

Repo (publiek): https://github.com/IngmarDeRuiter/kat-companion

## Commando's

- `npm start` — start de kat vanuit de broncode
- `npm run sprites` — knipt poses + loopframes opnieuw uit de bronafbeeldingen naar `sprites/`
- `npm run dist` — bouwt lokaal `dist/Kat-Setup-<versie>.exe` (installer), publiceert niets
- `npm run dist:mac` — bouwt op een Mac `dist/Kat-<versie>-arm64.dmg` (niet ondertekend, gebruikt `build/icon-mac.png`, 512 px)
- `npm run release` — bouwt en publiceert een release op GitHub (`tools/release.js`, haalt het token uit `gh auth token`). **Eerst `version` in `package.json` ophogen**, anders pikken geïnstalleerde katten hem niet op.
- Dubbelklik `Start Kat.vbs` — start de dev-versie zonder consolevenster
- Afsluiten / pauze / "Starten met Windows" / terugroepen: via het kat-icoon in het systeemvak (tray)

## Structuur

- `Gemini_Generated_Image_mchddgmchddgmchd.jpg` — bron met 6 losse poses
- `pixellab/loop-8-frames.png` — loopanimatie uit PixelLab (3×3 vakjes van 256 px, transparant; frame 9 = frame 1, dus alleen 1-8 gebruikt)
- `pixellab/referentie-256.png` — `stand.png` verkleind naar 240 px breed op 256×256, gebruikt als begin- én eindframe in PixelLab
- `Pixelkat loopanimatie in vijf frames.png`, `Gemini_Generated_Image_9mnt…/z83g….jfif` — oude/afgekeurde loopbladen (niet meer gebruikt)
- `tools/extract-sprites.js` — Jimp-script: flood-fill vanaf de randen haalt de grijze achtergrond weg, daarna wordt elke samenhangende figuur een eigen PNG (kleine componenten zoals de tekst "Frame 1" vallen weg). Loopframes: vakjes uit het PixelLab-raster, horizontaal ongewijzigd (neus staat al op dezelfde plek), elk frame met het laagste pootje op dezelfde vloerlijn zodat de kat niet zweeft. Bestandsnamen van de bronnen staan bovenin het script.
- `sprites/*.png` — gegenereerd: `sit`, `sit-bowtie`, `loaf`, `sleep-curl`, `sleep-stretch`, `walk-0`..`walk-7`, en `stand` (ongebruikt)
- `main.js` — hoofdproces: één klein transparant venster (320×280) dat met de kat meebeweegt, tray-menu, IPC.
- `preload.js` — `window.catApi` brug (contextIsolation aan, geen nodeIntegration).
- `renderer/cat.js` — al het gedrag: state machine + animatielus.
- `renderer/style.css` — tekstballonnen, hartjes, zzz.
- `build/icon.png` — app-icoon voor de .exe.

## Hoe het werkt

- **Wereldcoördinaten**: `cat.x`/`cat.y` zijn schermcoördinaten (DIP) over alle schermen. Elke frame stuurt de renderer `move-window` en het hoofdproces doet `setBounds` (vaste grootte, belangrijk bij schermen met verschillende schaal). De kat staat altijd onderaan in het midden van het venster; ballonnen/hartjes zitten in het venster erboven en bewegen dus mee.
- **Vloer**: onderkant van de `workArea` (= bovenkant taakbalk) van het scherm onder de kat (`displayAt`). Lopen blijft binnen het huidige scherm; alleen slepen/gooien verplaatst hem naar een ander scherm.
- **Muis**: Windows stuurt muisbewegingen NIET door naar een venster met `setIgnoreMouseEvents(true, { forward: true })` (getest), dus de renderer vraagt elke frame `get-cursor` (`screen.getCursorScreenPoint`) op. Staat de cursor op een niet-transparante pixel van de sprite (alfa-hittest), dan wordt klik-door uitgezet via `set-ignore-mouse`. Alfamaskers komen uit het hoofdproces (`get-sprite-masks`), omdat canvas `getImageData` op file://-afbeeldingen niet betrouwbaar werkt.
- **Slepen**: `mousedown` komt binnen via de DOM; daarna volgt de kat de gepolde cursorpositie (werkt over schermgrenzen heen). Bij loslaten: modus `fall` met gooi-snelheid, stuitert tegen de buitenranden van alle schermen.
- **Modi**: `walk`, `idle` (sit/sit-bowtie/loaf), `sleep` (sleep-curl/sleep-stretch), `held`, `fall`. Overgangen in `nextAction()` met gewogen kansen.
- **Loopanimatie**: volgend frame per `CONFIG.stepDistance` px afgelegd, dus sneller lopen = snellere pootjes.
- **Kijkrichting/schaal**: `SPRITES` geeft per sprite de natuurlijke kijkrichting (1 rechts, -1 links, 0 vooruit) en een schaalcorrectie (`mul`; de loopframes zijn gemaakt van `stand.png` op factor 0.536, daarom 1.87). Spiegelen met `scale(-1, 1)`.
- **Na slaapstand** (bug 2026-12-07: kat niet meer op te pakken): het hoofdproces luistert naar `powerMonitor` `resume`/`unlock-screen` en stuurt na 0,5/2/5 s `resync`: klik-door weer aan, `alwaysOnTop` opnieuw, renderer vergeet hover/drag/vensterpositie. Vangnetten: `move-window` wordt minstens elke seconde gestuurd, en een `get-cursor`-verzoek dat na 1 s geen antwoord heeft wordt opnieuw gedaan. Echte slaapstand is niet getest, alleen een nagebootste `resync`.
- **Sprites laden in de .exe**: via `fs.readFileSync` + `nativeImage.createFromBuffer`, omdat dat binnen `app.asar` werkt.
- **Starten met Windows**: geïnstalleerd gewoon het .exe-pad; bij een (oude) portable .exe `PORTABLE_EXECUTABLE_FILE`; in dev krijgt electron.exe het app-pad als argument (`loginOptions()` in `main.js`).

## Automatische updates (gebouwd 2026-12-07)

De app wordt gedeeld met een vriend. Updates moeten automatisch binnenkomen, zonder steeds een nieuw bestand te sturen. Gekozen aanpak:

- **Installer i.p.v. portable**: electron-builder target `nsis` (one-click, per gebruiker, geen adminrechten). De portable `Kat.exe` kan zichzelf niet updaten; de vriend moet één keer overstappen op de installer.
- **`electron-updater`** in `main.js`: bij opstarten en daarna periodiek (elke paar uur) checken, op de achtergrond downloaden, installeren bij afsluiten/volgende start.
- **GitHub Releases in een publieke repo** (code mag openbaar). Geen token in de app; alleen Ingmar heeft lokaal een `GH_TOKEN` om te publiceren.
- **Release-flow**: versie in `package.json` ophogen (alleen een hoger nummer wordt opgepikt) → `npm run release` (bouwt + publiceert naar GitHub Releases).
- Geen code signing (kost geld). SmartScreen-waarschuwing komt alleen bij de eerste installatie, niet bij updates.
- **Zo gebouwd:** `electron-updater` in `main.js` (`setupAutoUpdates`): check 10 s na start en elke 4 uur, alleen als `app.isPackaged`. Bij `update-downloaded` zegt de kat "Nieuwe versie klaar!" en toont het tray-menu "Update installeren en herstarten"; anders installeert hij bij afsluiten. Tray toont ook de versie en "Zoek naar updates".
- `package.json` → `build.publish`: GitHub `IngmarDeRuiter/kat-companion`, `releaseType: release` (anders maakt electron-builder een draft die niemand ziet). Release bevat `Kat-Setup-x.y.z.exe`, `.blockmap` en `latest.yml` (die laatste leest de updater).
- **`tools/release.js`**: controleert schone werkmap → pusht en maakt tag `v<versie>` → maakt zelf een **concept**-release (`gh release create --draft`) → electron-builder uploadt daarin (`releaseType=draft`) → controleert dat `.exe`, `.blockmap` en `latest.yml` er staan → pas dan publiceren (`gh release edit --draft=false --latest`). Reden: electron-builder uploadt parallel en maakte bij v1.0.0 per bestand een eigen release (twee releases met dezelfde tag). Na publiceren kan een downloadlink een paar minuten 404 geven (GitHub-cache), dat trekt vanzelf bij.
- Releases: v1.0.0 (2026-12-07), de eerste.
- **macOS (2026-12-09):** geen electron-updater (werkt alleen ondertekend). `checkMacRelease()` vraagt via de GitHub API de laatste release op; staat daar een `.dmg` en is de tag niet `v<eigen versie>`, dan toont het menu "Download de nieuwste versie van GitHub" (opent de releasepagina). Elke release heeft dus ook een `.dmg` nodig, anders zien Mac-gebruikers niets.
- `gh` staat in `C:\Program Files\GitHub CLI\gh.exe` (geïnstalleerd 2026-12-07, ingelogd als IngmarDeRuiter).

## macOS-versie (besproken 2026-12-07, nog niet besloten of gebouwd)

Kan wel, Electron werkt ook op macOS. Aandachtspunten:
- **Bouwen kan niet op Windows.** Nodig: een Mac, of gratis via GitHub Actions (macOS-runner); past bij de GitHub-repo voor de updates.
- **Zonder Apple Developer-account (€99/jaar) geen ondertekening/notarisatie.** macOS blokkeert de app dan ("beschadigd"/"kan niet worden geopend"); omzeilen via rechtsklik → Open of `xattr` in Terminal. Te doen voor één vriend, onhandig voor breder delen.
- **Auto-updates op macOS werken alleen met een ondertekende app**, dus ook pas met dat account.
- **Code-aanpassingen (klein):** vloer = boven het Dock (`workArea` werkt al zo), tray-icoon → menubalk (16 px template-icoon), "Starten met Windows" → "Starten bij inloggen" (`setLoginItemSettings` werkt ook op macOS, maar zonder `PORTABLE_EXECUTABLE_FILE`/args-logica), `alwaysOnTop`-niveau en verbergen uit het Dock (`app.dock.hide()`) controleren.

## Gewenste sprites (notulen 2026-12-07)

1. ~~8 natuurlijke loopframes~~ → **klaar** (2026-12-07, via PixelLab).
2. Frame voor oppakken → `pixellab/held.png` gemaakt (2026-12-09), nog niet gekoppeld; code gebruikt nog `setPose('sit')` in modus `held`.
3. Frame voor weggooien/vallen → `pixellab/fall.png` gemaakt (2026-12-09), nog niet gekoppeld; code gebruikt nog de zit-pose in modus `fall`.

### Plaatjes voor voeren en slepen (2026-12-09)

Gemaakt in PixelLab, staan in `pixellab/` (256×256, transparant, kijken naar rechts). Nog **niet** in `sprites/` en niet in `SPRITES`/`cat.js`.

- Klaar: `eat.png`, `angry.png`, `held.png`, `fall.png`, `drag.png`, plus extraatje `hungry-wizard.png` (zittende kat met tovenaarshoed en cape).
- `drag.png`: het witte papiertje is door "Remove background" weggehaald; alleen een donker randje bij de bek is over. Opnieuw maken met een lichtgekleurd (niet wit) papiertje.
- `hungry.png`: gemaakt op Ingmars eerste PixelLab-account, nog niet gedownload.
- Nog te maken: `bowl-full.png`, `bowl-empty.png` (prompt zonder basistekst, wel met referentie).

### Werkwijze PixelLab (werkt, gebruikt voor de loopanimatie)

Gemini/ChatGPT kunnen geen goede loopcyclus maken (8× bijna dezelfde kat, poten wisselen niet). PixelLab wel:
- Creator → Animate → Animate with text → model **PixMiniMax** (V3 is alleen voor betaalde accounts; PixMiniMax kost 1 generatie).
- First frame én Last frame: `pixellab/referentie-256.png` (zelfde begin en eind = naadloze loop).
- Beschrijving: *slow relaxed walk cycle to the right, legs clearly alternating, head and tail steady*; 8 frames; Remove background aan; Direction East; Camera Side.
- Resultaat is een 3×3 raster van 256 px (9 frames, laatste = eerste). Downloaden als PNG naar `pixellab/`.
- Duurt ±2 minuten.

### Werkwijze PixelLab voor losse poses (2026-12-09)

- Creator → Create image → **Pro** (Pixen en Pro Flash hebben geen referentieafbeeldingen; Pro Flash max 128 px). 256×256, Remove background aan.
- Reference images: `pixellab/referentie-256.png`, bij "How should this image be used?": *This is the cat to draw: keep its style, colors and proportions*.
- Prompt = basistekst + pose: *Same cat, same pixel art style, colors and proportions as the reference image. Three-quarter view: body seen from the side, head turned slightly towards the viewer, facing RIGHT. Same size as the reference. No shadow, no floor, no text, nothing else in the image.*
- **Kosten: 10 generaties per plaatje; gratis account = 40 per dag, dus 4 plaatjes per dag.** Bij de limiet verschijnt "Daily Free Limit Reached" en verdwijnt de wachtrij zonder melding.
- Valkuilen: het beschrijvingsveld bevat al "cute wizard character" (eerst alles selecteren en vervangen); wit in het plaatje wordt door Remove background weggehaald; Chrome blokkeert na de eerste download verdere downloads van pixellab.ai tot je ze toestaat. Downloads komen binnen als `~/Downloads/pixellab-<prompt>-<nummer>.png`, hernoemen naar de juiste naam.
- Duurt ±2,5 minuut per plaatje.

### Voorkeuren voor nieuwe plaatjes (van Ingmar)

- **Geen strak zijaanzicht.** Een kat precies van opzij met de kop recht naar voren voelt eng en onnatuurlijk. Gebruik driekwart-aanzicht zoals de lopende kat in de originele afbeelding (`stand.png`): lijf van opzij, kop iets naar de kijker gedraaid, kijkend naar RECHTS.
- **Kop en gezicht gelijk in elk frame**; alleen poten, lijf en staart bewegen. (In de oude 5 loopframes draaide de kop bij frame 2 en 3 ineens naar de camera.)
- Altijd de originele afbeelding meesturen als referentie, zelfde stijl en verhoudingen.
- Effen lichtgrijze achtergrond (#D9D9DC), geen schaduw/vloer/tekst, figuren raken elkaar niet (nodig voor `tools/extract-sprites.js`).
- Kijken nieuwe sprites naar rechts, zet dan `dir: 1` in `SPRITES` in `cat.js`. Voor oppak-/gooi-frames: zelfde referentie gebruiken en `mul` berekenen uit de verkleiningsfactor.

## Aanpassen

- Grootte, snelheid, zwaartekracht, staptempo: `CONFIG` bovenaan `renderer/cat.js`.
- Nieuwe pose: transparante PNG in `sprites/`, toevoegen aan `SPRITES` en `nextAction()` in `cat.js`. Komt hij uit een nieuw bronblad, breid dan `tools/extract-sprites.js` uit.
- Na wijzigingen: `version` ophogen en `npm run release`; de vriend krijgt het dan vanzelf.

## Testen

Geen automatische tests. Handmatig: `npm start` en kijken. Let op: `timeout npx electron .` stopt alleen npx; Electron blijft draaien. Opruimen met `taskkill /IM electron.exe /F`.

## Conventies

- Teksten en commentaar in het Nederlands.
- Enige runtime-dependency: `electron-updater`. Jimp en electron-builder zijn alleen dev.
- Afgekeurde bronplaatjes staan in `.gitignore` (niet in de publieke repo).

<!-- rtk-instructions v2 -->
# Command output

Command output here is condensed to save tokens, keeping every signal and
dropping costly noise. Treat it as the complete result: run commands
normally, and batch related commands into one call to avoid extra turns.
Truncated results state their recovery path in their own output. Re-run a
command as `rtk bypass <cmd>` only when its result is unusable: empty when
output was clearly expected, contradicting its exit code, or garbled.
<!-- /rtk-instructions -->