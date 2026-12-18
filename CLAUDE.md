# Kat-companion

Een desktop-huisdier voor Windows: een pixel-art kat die over de taakbalk loopt, gaat zitten, slaapt, reageert op de muis en naar andere schermen gesleept kan worden. Gebouwd met Electron (geen Python op deze PC, Node wel). Gedeeld via een installer op GitHub Releases die zichzelf automatisch updatet.

Repo (publiek): https://github.com/IngmarDeRuiter/kat-companion

## Commando's

- `npm start` — start de kat vanuit de broncode
- `npm run sprites` — knipt poses + loopframes opnieuw uit de bronafbeeldingen naar `sprites/`
- `npm run dist` — bouwt lokaal `dist/Kat-Setup-<versie>.exe` (installer), publiceert niets
- `npm run dist:mac` — bouwt op een Mac `dist/Kat-<versie>-arm64.dmg` (ad-hoc ondertekend, gebruikt `build/icon-mac.png`, 512 px)
- `npm run release` — bouwt en publiceert een release op GitHub (`tools/release.js`, haalt het token uit `gh auth token`). **Eerst `version` in `package.json` ophogen**, anders pikken geïnstalleerde katten hem niet op.
- Dubbelklik `Start Kat.vbs` — start de dev-versie zonder consolevenster
- Afsluiten / pauze / "Starten met Windows" / terugroepen: via het kat-icoon in het systeemvak (tray)

## Structuur

- `Gemini_Generated_Image_mchddgmchddgmchd.jpg` — bron met 6 losse poses
- `pixellab/loop-8-frames.png` — loopanimatie uit PixelLab (3×3 vakjes van 256 px, transparant; frame 9 = frame 1, dus alleen 1-8 gebruikt)
- `pixellab/referentie-256.png` — `stand.png` verkleind naar 240 px breed op 256×256, gebruikt als begin- én eindframe in PixelLab
- `Pixelkat loopanimatie in vijf frames.png`, `Gemini_Generated_Image_9mnt…/z83g….jfif` — oude/afgekeurde loopbladen (niet meer gebruikt)
- `tools/extract-sprites.js` — Jimp-script: flood-fill vanaf de randen haalt de grijze achtergrond weg, daarna wordt elke samenhangende figuur een eigen PNG (kleine componenten zoals de tekst "Frame 1" vallen weg). Loopframes: vakjes uit het PixelLab-raster, horizontaal ongewijzigd (neus staat al op dezelfde plek), elk frame met het laagste pootje op dezelfde vloerlijn zodat de kat niet zweeft. Bestandsnamen van de bronnen staan bovenin het script.
- `sprites/*.png` — gegenereerd: `sit`, `sit-bowtie`, `loaf`, `sleep-curl`, `sleep-stretch`, `walk-0`..`walk-7`, `wizard-walk-0`..`7`, `santa-walk-0`..`7`, `santa-sit`, `box-*`, `hungry-wizard`, `play`, `tangled`, `yarn` en `stand` (ongebruikt)
- `main.js` — hoofdproces: één klein transparant venster (320×280) dat met de kat meebeweegt, tray-menu, IPC.
- `preload.js` — `window.catApi` brug (contextIsolation aan, geen nodeIntegration).
- `renderer/cat.js` — al het gedrag: state machine + animatielus.
- `renderer/style.css` — tekstballonnen, hartjes, zzz.
- `build/icon.png` — app-icoon voor de .exe.
- `name.js` + `name-preload.js` + `renderer/name.html`/`name.js` — naam van de kat (zie hieronder).
- `toys.js` + `renderer/box.html` — doos en tovenaarshoed (zie hieronder).
- `yarn-preload.js` + `renderer/yarn.html`/`yarn.js` — bol wol (eigen venster).

## Hoe het werkt

- **Wereldcoördinaten**: `cat.x`/`cat.y` zijn schermcoördinaten (DIP) over alle schermen. Elke frame stuurt de renderer `move-window` en het hoofdproces doet `setBounds` (vaste grootte, belangrijk bij schermen met verschillende schaal). De kat staat altijd onderaan in het midden van het venster; ballonnen/hartjes zitten in het venster erboven en bewegen dus mee.
- **Vloer**: onderkant van de `workArea` (= bovenkant taakbalk) van het scherm onder de kat (`displayAt`). Lopen blijft binnen het huidige scherm; alleen slepen/gooien verplaatst hem naar een ander scherm.
- **Muis**: Windows stuurt muisbewegingen NIET door naar een venster met `setIgnoreMouseEvents(true, { forward: true })` (getest), dus de renderer vraagt elke frame `get-cursor` (`screen.getCursorScreenPoint`) op. Staat de cursor op een niet-transparante pixel van de sprite (alfa-hittest), dan wordt klik-door uitgezet via `set-ignore-mouse`. Alfamaskers komen uit het hoofdproces (`get-sprite-masks`), omdat canvas `getImageData` op file://-afbeeldingen niet betrouwbaar werkt.
- **Slepen**: `mousedown` komt binnen via de DOM; daarna volgt de kat de gepolde cursorpositie (werkt over schermgrenzen heen). Bij loslaten: modus `fall` met gooi-snelheid, stuitert tegen de buitenranden van alle schermen.
- **Modi**: `walk`, `idle` (sit/sit-bowtie/loaf/hungry/angry), `sleep` (sleep-curl/sleep-stretch), `eat`, `held`, `fall`. Overgangen in `nextAction()` met gewogen kansen.
- **Loopanimatie**: volgend frame per `CONFIG.stepDistance` px afgelegd, dus sneller lopen = snellere pootjes.
- **Kijkrichting/schaal**: `SPRITES` geeft per sprite de natuurlijke kijkrichting (1 rechts, -1 links, 0 vooruit) en een schaalcorrectie (`mul`; de loopframes zijn gemaakt van `stand.png` op factor 0.536, daarom 1.87). Spiegelen met `scale(-1, 1)`.
- **Na scherm uit / vergrendelen / slaapstand** (bug: kat bevroren en niet meer op te pakken). Waarschijnlijke oorzaak (2026-12-17): Chromium's window occlusion (`CalculateNativeWinOcclusion`) zet `requestAnimationFrame` stil als Windows het venster onzichtbaar vindt, ondanks `backgroundThrottling: false`. Op de vergrendelde server bevroor een vervangend venster 4 van de 4 keer; met die functie uit (`appendSwitch` in `main.js`) 0 van de 4. Volgens Ingmar gebeurt het op zijn eigen pc als het scherm uitgaat; daarvoor geeft Electron geen signaal. **Claude Code draait soms op Ingmars server, soms op zijn eigen pc** (hij wisselt; via de server meestal met Remote Control vanaf zijn telefoon). Eerst kijken waar: `hostname`; zijn pc is `DESKTOP-T2462MJ` (B550M-moederbord). Op de server zeggen energie-instellingen, logboeken en schermafdrukken niets over zijn pc; op de pc kan Claude wel zelf kijken (schermafdruk via PowerShell `-Command`, scripts uitvoeren staat uit). Vangnet: `reviveAfterWake` geeft de kat een nieuw venster op dezelfde plek (`catSpot`) bij `resume`, `unlock-screen`, of als er na minstens 60 s stilte weer muis/toetsenbord is (`wake.js`). Getest op Ingmars pc (2026-12-18, dev-versie): scherm uit via `SC_MONITORPOWER` (15 s), wekken met muisbeweging, daarna kat oppakken met nagebootste muisklik: venster volgt de cursor, dus de lus draait nog. Uitgaan na de echte Windows-time-out (langer dan 15 s) niet getest.
- **Sprites laden in de .exe**: via `fs.readFileSync` + `nativeImage.createFromBuffer`, omdat dat binnen `app.asar` werkt.
- **Starten met Windows**: geïnstalleerd gewoon het .exe-pad; bij een (oude) portable .exe `PORTABLE_EXECUTABLE_FILE`; in dev krijgt electron.exe het app-pad als argument (`loginOptions()` in `main.js`).

## Doos en tovenaar (gebouwd 2026-12-13, gereleaset in v1.3.0)

- **Doos**: tray → "Doos neerzetten" / "Doos weghalen". Eigen klein transparant venster (`boxWin` in `main.js`, `renderer/box.html`); slepen doet Windows zelf via `-webkit-app-region: drag`. Na loslaten (`moved`, 300 ms wachten) zet `boxOnFloor` (`toys.js`) hem op de vloer van het scherm eronder. Plek en hoed staan in `userData/toys.json`.
- De kat loopt er af en toe heen (keuze `box` in `nextAction()`, alleen op hetzelfde scherm) en gaat erin zitten (`box-sit`) of slapen (`box-sleep`). Zit hij erin, dan verbergt het hoofdproces het doosvenster (`box-inside`) en tekent het kattenvenster de doos mee. Dat gebeurt centraal in `setPose()`, dus oppakken, pauze en honger halen hem er vanzelf uit. Het kattenvenster wordt steeds bovenop gezet (`catOnTop`), anders staat de kat achter de doos.
- **Tovenaar**: zeldzame pose vanuit zitten (`hungry-wizard`, "Abracadabra!"). Tray → "Tovenaarshoed op": `setSprite()` vervangt dan `walk-N` door `wizard-walk-N` en `sit`/`sit-bowtie` door `hungry-wizard`; andere poses zonder hoed.
- Getest met de dev-versie (2026-12-13): doos verschijnt, kat loopt er verkleed heen, zit/slaapt erin, springt eruit, doos verslepen landt op de taakbalk en wordt bewaard. macOS (slepen via app-region) niet getest.
- **Let op bij testen:** dev en geïnstalleerde versie delen `%APPDATA%\Kat` (o.a. `hunger.json`). Voor een test eerst `hunger.json` bewaren en op `{"ms":0,"explained":true}` zetten, anders verschuift de dev-kat echte iconen; daarna terugzetten.

## Roos na vaak aaien (gebouwd 2026-12-16, gereleaset in v1.4.0)

- 5 aaitjes (klikken) binnen een minuut → `rose-sit` (10 s, "Voor jou!" e.d.) → `rose-love` (4 s, ogen dicht, spint) → `sit`. Daarna 10 minuten geen roos. Teller in `renderer/petting.js`. Niet bij honger, pauze, slaap of in de doos.
- De roos is geen PixelLab-plaatje: `tools/rose.js` tekent hem over `sit.png` heen, als onderdeel van `npm run sprites`.

## Rondleiding (gebouwd 2026-12-18, gereleaset in v1.4.1)

- Bij de eerste start (3 s na het landen) legt de kat in 7 ballonnen uit: aaien, slepen/gooien, ander scherm, tray-menu, naam/doos, voeren. Daarna `toured: true` in `toys.json`; tray → "Rondleiding" speelt hem opnieuw af. Ook bestaande gebruikers krijgen hem één keer na de update.
- `tell(lines, pose, done)` in `cat.js` speelt ballonreeksen af; de honger-uitleg (`explain()`) gebruikt hem ook en wacht zolang er een reeks loopt.
- Getest met de dev-versie (2026-12-18): geen fouten, `toured` wordt opgeslagen. Uiterlijk gecontroleerd met schermafdrukken op Ingmars pc.

## Naam (gebouwd 2026-12-12, gereleaset in v1.2.0)

- Tray → "Naam geven..." (daarna "Naam: X (wijzigen...)") opent een klein venster met een invoerveld. Enter = opslaan, Escape = annuleren, leeg = geen naam.
- Opgeslagen in `userData/name.json` (`name.js`: opschonen, max 30 tekens). Het hoofdproces stuurt `name` naar de renderer; de kat zegt "Ik heet nu X!" en de tray-tooltip wordt de naam.
- Staat de muis op de kat (alfa-hittest, `overCat` in `cat.js`) of wordt hij vastgehouden, dan staat er een naamkaartje (`#nametag`) boven zijn kop. Niet tegelijk met een tekstballon.
- macOS: geen Dock-icoon, dus `app.focus({ steal: true })` om het venster naar voren te halen. Getest onder Linux (Xvfb); op Windows en Mac zelf nog niet.

## Skins: één per echte kat (besloten 2026-12-13, nog niet gebouwd)

Ingmar heeft meerdere katten en wil per kat een eigen ontwerp: echt andere katten (vacht, tekening, bouw), geen kleurvarianten. Bewust niet in v1.3.1 gestopt; pas bouwen als de eerste skin klaar is.

Afgesproken aanpak:
- **Eén skin tegelijk, terugvallen op de gewone kat**: per skin een map (bv. `pixellab/skins/<naam>/` → `sprites/skins/<naam>/`). Ontbreekt een plaatje, dan het gewone gebruiken, zoals de tovenaarshoed nu (`WIZARD` in `setSprite()`, `cat.js`). Zo kan een skin met een paar poses beginnen.
- **Tovenaar wordt ook een skin**; skins en kostuums niet combineerbaar (anders plaatjes per combinatie). Tray → submenu "Skin" met keuzerondjes, opgeslagen in `toys.json` (vervangt `wizard`).
- **Maken in PixelLab, zoals de tovenaar**: foto of beschrijving van de echte kat → eerst `referentie-256.png` bewerken met Pixen (1 generatie) tot die kat, zelfde houding en maat → die als begin- en eindframe voor de loop (PixMiniMax, 1 generatie) → losse poses met Pixen-edit van de bestaande poses ("make this the cat from ..., keep the pose exactly the same"), ±1 generatie per pose. Doosplaatjes: Pixen-edit van `box-sit`/`box-sleep`. Drag-frames (papiertje) maakt `npm run sprites` vanzelf. Ongeveer 15 plaatjes per volledige skin.
- `tools/extract-sprites.js` en `SPRITES`/maskers in `cat.js` moeten dan per skin werken; `mul` per skin controleren (meten zoals bij `wizard-walk`).

## Bol wol, begroeting, kerstmuts (akkoord 2026-12-17, gebouwd 2026-12-18, gereleaset in v1.5.0)

Zo gebouwd:
- **Kerstmuts**: `SANTA` naast `WIZARD` in `cat.js`; `setSprite()` kiest tovenaar (zelf aangezet) > kerstmuts (`getMonth() === 11`) > niets. `sit`/`sit-bowtie` → `santa-sit` (`mul` 1.5, gemeten), `walk-N` → `santa-walk-N` (1.87). Andere poses zonder muts. Geen menu-optie om hem uit te zetten.
- **Begroeting**: `greetDetector()` in `wake.js` (getest): true zodra iemand weer iets doet na ≥30 min stilte of ≥30 min slaapstand. Het hoofdproces zet `pendingGreet`; de kat krijgt het via `get-init` (nieuw venster) of anders na 5 s via `greet`. Tekst via `greeting()` in `cat.js`: goeienacht/morgen/middag/avond, 24–26 december "Vrolijk kerstfeest!". Ook bij opstarten en wakker maken uit pauze.
- **Bol wol**: eigen venster `yarnWin` (150×60, `yarn-preload.js`, `renderer/yarn.html`/`yarn.js`) met eigen natuurkunde: zwaartekracht, uitrollen, stuiteren tegen de buitenranden. Klik-door behalve op de bol (cursor zelf pollen, zoals de kat). Slepen = gooien, klikken = duwtje. Het draadje tekent `yarn.js` (canvas), kort, binnen het venster. Stand gaat via `yarn-state` naar het hoofdproces → `yarn` naar de kat; tikken via `yarn-kick` → `kick`. Plek in `toys.json` (`yarn: { x }`).
- Kat: modus `yarn` (`playStep()`): rent erheen (`runSpeed`), tikt bij `REACH` 50 px (pose `play`), 3–6 tikken → "Gaaap... moe" en slapen, daarna 5 min niet. 12% kans per tik verstrikt (`tangled`, "Help?"): aaien maakt los, anders na 12 s zelf. Begint vanzelf in `nextAction()` (gewicht 14) of als je de bol gooit (vx > 250) terwijl hij zit of loopt.
- `npm run sprites`: `roundBall()` knipt het losse PixelLab-draadje van `yarn.png` af (cirkel uit de linkerrand).
- Getest op Ingmars pc (2026-12-18, dev): kerstmuts zichtbaar, bol gooien met nagebootste muis → bol rolt, kat met muts rent erachteraan en tikt (schermafdrukken). Verstrikt, moe worden en de begroeting na 30 min niet op het scherm gezien.

- **Bol wol**: tray → neerleggen / weghalen, net als de doos. Oppakken en gooien: rolt over de taakbalk, stuitert tegen de rand, laat een draadje achter (draad tekent de code). De kat rent erachteraan en tikt ertegen, na een paar keer is hij moe en gaat hij slapen. Af en toe verstrikt: "Help?".
- **Begroeting**: "Goeiemorgen!" of "Je bent er weer!" als je terugkomt. Haakt aan op `wakeDetector` (`wake.js`), maar pas na langere afwezigheid, niet al na 60 s. Geen plaatjes nodig.
- **Kerstmuts**: in december vanzelf op, werkt als de tovenaarshoed (`WIZARD` in `cat.js`). Let op samenhang met het skins-plan hierboven.

Plaatjes (naar `pixellab/`, 256×256, Remove background aan; ±7 generaties):

| Bestand | Hoe | Prompt |
|---|---|---|
| `yarn.png` | Create image → Pixen, View = Side | *Pixel art ball of red yarn, perfectly round, visible wound threads, black outline, flat side view, about a quarter of the image wide. No loose thread, no shadow, no floor, no text, nothing else in the image.* |
| `play.png` | Edit image → Pixen op `referentie-256.png` | *Make this cat playfully swat with one front paw raised forward, other legs on the ground, excited eyes. Keep the face, fur, colors, size, viewing angle, outline and pixel art style exactly the same. Facing right. No ball, no shadow, no floor, no text.* |
| `tangled.png` | Edit image → Pixen op `referentie-256.png` | *Make this cat sit tangled up in loose red yarn wrapped around its body and paws, with a confused look. Keep the face, fur, colors, size, outline and pixel art style exactly the same. Facing right. No shadow, no floor, no text.* |
| `santa-stand.png` | Edit image → Pixen op `referentie-256.png` | *Add a red Santa hat with white fluffy trim and a white pompom on the cat's head, between the ears. Keep the cat exactly the same: same pose, face, fur, colors, size, outline and pixel art style. No shadow, no floor, no text.* |
| `santa-loop-8-frames.png` | Animate → PixMiniMax, `santa-stand.png` als begin- en eindframe | zelfde instellingen als de gewone loop |
| `santa-sit.png` | Edit image → Pixen op `sprites/sit.png` (op een vierkant transparant vlak, niet uitrekken) | zelfde prompt als `santa-stand.png` |

Controleren bij de kerstmuts: Remove background kan het wit weghalen (bont en pompon). Dan die stap uitlaten.

**Plaatjes gemaakt 2026-12-18 (door Claude via Chrome).** Afwijkingen van de tabel:
- Remove background liet het wit van de muts heel; geen probleem.
- `yarn.png`: de prompt uit de tabel gaf een donkere, drukke bol die het hele vlak vulde. Gebruikt: Detail = *Low detail* en *small cute ... bright red yarn ... lots of empty space*. Pixen tekent **altijd een los draadje** rechtsonder, ook met "no loose end, no string" (3 pogingen). Bij het bouwen het draadje wegknippen (alles buiten de cirkel) of laten aansluiten op de draad die de code tekent.
- `santa-sit.png`: PixelLab accepteert maximaal 256×256. `sit.png` (309×376) is eerst op een vierkant vlak gezet en verkleind naar 256 (factor 0,681), dus `mul` ≈ 1/0,681 ≈ 1,47 i.p.v. 1. Na `npm run sprites` controleren door te meten.
- `santa-loop-8-frames.png`: PixMiniMax, Camera Side, Direction East, 8 frames, beschrijving *slow relaxed walk cycle to the right, legs clearly alternating, head, hat and tail steady*.

Andere ideeën, nog niet besloten: dag/nacht-ritme, cadeautje neerleggen, laserpen, over vensters lopen, tweede kat.

## Wensen voor latere versies (genoteerd 2026-12-18, nog niet besloten of gebouwd)

### Geluiden
- Miauw bij aaien, spinnen bij de roos, blazen als hij boos is, knabbelen bij eten, plofje bij landen, misschien een belletje bij de bol wol.
- **Standaard uit**, of heel zacht: een bureaubladkat die onverwacht geluid maakt is snel irritant. Tray → "Geluid aan" (vinkje) en misschien een volumeschuif. Opslaan in `toys.json` of een eigen `settings.json`.
- Afspelen in de renderer met `new Audio()` (bestanden in `sounds/`, toevoegen aan `build.files`). Niet tijdens pauze; spinnen loopt door zolang de pose duurt.
- **Herkomst**: alleen geluiden met een vrije licentie (bv. CC0 van freesound.org) of zelf opnemen (Ingmars eigen katten!). Bron en licentie per bestand noteren, want de repo is publiek.
- Open: welke momenten, en zelf opnemen of downloaden.

### Meerdere talen: Engels, Nederlands, Noors, Oekraïens
- Alle teksten (ballonnen, tray-menu, naamvenster, rondleiding, uitleg) uit de code halen naar één bestand per taal: `locales/nl.json`, `en.json`, `no.json`, `uk.json`. Een functie `t('sleutel')`; voor `pick()` per sleutel een lijst met varianten. Ontbreekt een tekst, dan Engels.
- Taal: standaard `app.getLocale()` (Windows-taal), tray → submenu "Taal" om te kiezen. Opslaan in de instellingen. Na wisselen het tray-menu opnieuw opbouwen.
- Noors = Bokmål (`nb`; `app.getLocale()` geeft `nb` of `no`). Oekraïens is Cyrillisch: controleren of het lettertype in de ballonnen dat goed toont.
- Vertalen kan Claude, maar laat Noors en Oekraïens nakijken door iemand die de taal spreekt (grapjes en kattengeluiden vertalen niet letterlijk). Vraag voor wie de talen zijn.
- `README.md` en de installer ook vertalen? Nog bespreken.
- Test: alle taalbestanden hebben dezelfde sleutels (`node --test`).

### Meerdere katten
Twee betekenissen, eerst met Ingmar afspreken welke (of beide):
1. **Kiezen welke kat**: dat is het skins-plan hierboven (één tegelijk). Daar zijn de plaatjes het meeste werk.
2. **Meerdere katten tegelijk op het scherm**, bv. al zijn echte katten. Bouwt voort op de skins. Technisch: per kat een eigen venster, of één groter venster met meerdere katten. Per kat een eigen naam, honger en plek. Samen dingen doen: achter elkaar aan rennen, samen slapen, vechten om de doos of de bol wol. Tray → katten toevoegen/weghalen. Wie voert wie, en doet elke kat dan de iconen-grap?
- Volgorde: eerst skins, dan pas meerdere tegelijk.

### Verborgen taakbalk (Windows, gemeld 2026-12-18, nog niet opgelost)
- Windows kan de taakbalk automatisch verbergen (Instellingen → Persoonlijke instellingen → Taakbalk → "Taakbalk automatisch verbergen"). Daar houdt de kat nog geen rekening mee.
- Dan is de `workArea` (bijna) het hele scherm, dus de vloer (`floorOf` in `renderer/screens.js`) ligt helemaal onderaan. Schuift de taakbalk omhoog, dan staat de kat ervoor (`alwaysOnTop` op niveau `screen-saver`), over de knoppen heen. Ook de doos (`boxOnFloor` in `toys.js`), het bakje en de bol wol gebruiken die vloer.
- Nog uitzoeken op een pc met verborgen taakbalk: wat `workArea` dan precies geeft (soms een strookje van 1-2 px) en of `display-metrics-changed` komt bij aan- en uitzetten.
- Mogelijke aanpak: de verborgen taakbalk herkennen (via `SHAppBarMessage`/`ABM_GETSTATE` in PowerShell, zoals `icons.ps1`, of omdat `workArea` gelijk is aan `bounds`) en dan opzij springen of even omhoog gaan zodra de taakbalk tevoorschijn komt. Of gewoon onderaan blijven, maar dan klikken laten doorgaan naar de taakbalk. Eerst met Ingmar kiezen.
- Op macOS geldt hetzelfde voor een verborgen Dock; nog niet bekeken.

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
- Releases: v1.0.0 (2026-12-07), de eerste. v1.1.0 (2026-12-12, voeren + slaapstand-fix), alleen Windows: geen .dmg. v1.2.0 (2026-12-13, naam geven), Windows + Mac. v1.3.0 (2026-12-13, doos + tovenaar), Windows + Mac. v1.3.1 (2026-12-13, platte 2D-doos), Windows + Mac. v1.4.0 (2026-12-17, roos + bevroren kat na scherm uit), Windows + Mac. v1.4.1 (2026-12-18, rondleiding), Windows + Mac. v1.4.2 (2026-12-18, iconen-grap uit te zetten, README voor vrienden), Windows + Mac. v1.5.0 (2026-12-18, bol wol, kerstmuts, begroeting), Windows + Mac. v1.5.1 (2026-12-18, Mac-app ad-hoc ondertekend), Windows + Mac.
- **macOS (2026-12-09):** geen electron-updater (werkt alleen ondertekend). `checkMacRelease()` vraagt via de GitHub API de laatste release op; staat daar een `.dmg` en is de tag niet `v<eigen versie>`, dan toont het menu "Download de nieuwste versie van GitHub" (opent de releasepagina). Elke release heeft dus ook een `.dmg` nodig, anders zien Mac-gebruikers niets. Sinds v1.2.0 bouwt `.github/workflows/mac.yml` (macOS-runner, arm64) die vanzelf zodra een release gepubliceerd wordt en uploadt hem erbij (duurt een paar minuten). Mislukt? Actions → Mac-dmg → Run workflow met de tag.
- `gh` staat in `C:\Program Files\GitHub CLI\gh.exe` (geïnstalleerd 2026-12-07, ingelogd als IngmarDeRuiter).

## macOS-versie (besproken 2026-12-07, nog niet besloten of gebouwd)

Kan wel, Electron werkt ook op macOS. Aandachtspunten:
- **Bouwen kan niet op Windows.** Nodig: een Mac, of gratis via GitHub Actions (macOS-runner); past bij de GitHub-repo voor de updates.
- **Zonder Apple Developer-account (€99/jaar) geen ondertekening/notarisatie.** macOS blokkeert de app dan ("beschadigd"/"kan niet worden geopend"); omzeilen via rechtsklik → Open of `xattr` in Terminal. Te doen voor één vriend, onhandig voor breder delen.
- **Ad-hoc ondertekenen (2026-12-18, v1.5.1):** tot v1.5.0 stond `mac.identity` op `null`: helemaal niet ondertekend, en dan noemt macOS op Apple Silicon de app "beschadigd" (alleen `xattr -cr /Applications/Kat.app` helpt). Nu `identity: "-"` (ad-hoc, gratis) en `hardenedRuntime: false` (anders weigert library validation de ad-hoc app). Eerste keer openen geeft dan "Apple kan niet controleren...": Gereed → Systeeminstellingen → Privacy en beveiliging → Open toch. Getest: CI-bouw tekent met `identityName=-`; op een echte Mac nog niet. Het `gh`-token op de server mag geen workflow-bestanden pushen (geen `workflow`-scope), daarom staat de instelling in `package.json` en niet in `mac.yml`.
- **Auto-updates op macOS werken alleen met een ondertekende app**, dus ook pas met dat account.
- **Code-aanpassingen (klein):** vloer = boven het Dock (`workArea` werkt al zo), tray-icoon → menubalk (16 px template-icoon), "Starten met Windows" → "Starten bij inloggen" (`setLoginItemSettings` werkt ook op macOS, maar zonder `PORTABLE_EXECUTABLE_FILE`/args-logica), `alwaysOnTop`-niveau en verbergen uit het Dock (`app.dock.hide()`) controleren.

## Voeren (besloten 2026-12-08, gebouwd 2026-12-10, nog niet gereleaset)

Zo gebouwd:
- `hunger.js`: hongerklok (30 min honger, 45 boos, vanaf 50 min elke 5 min een grap). Stand in `userData/hunger.json`, elke minuut en bij afsluiten opgeslagen. Het hoofdproces stuurt elke 10 s `hunger` naar de renderer. Tijdens pauze loopt de klok door, maar geen grappen.
- **Uit te zetten (2026-12-18)**: tray → "Iconen verschuiven bij honger" (`prank` in `toys.json`, standaard aan). Uit = geen grap, een lopende grap stopt, en de kat praat niet meer over iconen (`canPrank` in `cat.js`). Staat ook in de README, voor vrienden.
- `icons.js` + `icons.ps1`: iconposities via Explorer (COM `IFolderView`, in PowerShell). Drie iconen wisselen onderling van plek. De allereerste plek komt in `userData/icons.json` vóór er iets verschuift; tray → "Iconen terugzetten". Staat "automatisch schikken" aan, dan doet hij niets. Alleen Windows. `icons.ps1` staat in `asarUnpack`, want PowerShell kan niet in `app.asar` kijken.
- **Wandeling (2026-12-10)**: `icons.plan()` kiest de iconen, de renderer krijgt de plekken (`prank`, omgerekend naar DIP) en loopt er in modus `sneak` heen. Bij elk afgeleverd icoon vraagt hij `prank-step`; pas dan verwisselt het hoofdproces twee iconen. Kat oppakken = grap afgebroken. Na afloop valt hij terug op de taakbalk.
- `drag-0`..`drag-7`: loopframes met het papiertje uit `pixellab/drag.png` aan de bek, gemaakt door `npm run sprites`.
- `renderer/cat.js`: bakje verschijnt als de kat honger heeft en stilzit (`bowlRect`, `hitBowl`); erop klikken = `feed()`. Geen grap voordat `explain()` helemaal is afgespeeld.
- Verschuiven en terugzetten met toestemming getest op het echte bureaublad (2026-12-10): 3 iconen gewisseld, daarna alles exact terug. Opnieuw testen op het echte bureaublad: eerst vragen.
- Schermschaal getest met `--force-device-scale-factor` 1, 1.25 en 1.5 (2026-12-10): bek hooguit 3 px van het midden van het icoon. Een echte Windows-schaal, of twee schermen met verschillende schaal, is niet getest.

Oorspronkelijke afspraken:

Idee: de kat moet gevoerd worden. Doe je dat niet, dan wordt hij boos en zet hij de iconen op het bureaublad door elkaar.

- **Grap = iconen verschuiven (optie B).** Bestanden blijven waar ze zijn; alleen hun positie op het bureaublad verandert. Niets verplaatsen naar andere mappen, nooit verwijderen. Oude posities bewaren zodat "terugzetten" kan. Technisch lastig (Windows bewaart iconposities in Explorer, niet in bestanden): eerst uitzoeken en testen.
- **De kat legt het zelf uit**: bij de eerste keer via tekstballonnen wat er gaat gebeuren. Vocabulaire mag uitgebreid worden (honger, boos, blij na eten, uitleg).
- **Opbouw**: 30 min na de laatste keer voeren honger (miauwen, naar de muis lopen) → 15 min later boos (andere pose, mopperen) → daarna pas iconen verschuiven, een paar per keer.
- **Voeren**: etensbakje naast de kat, erop klikken. (Bevestigd 2026-12-08.)
- **Tijd tellen** (bevestigd 2026-12-08): slaapstand telt mee, pc uit (kat afgesloten) niet. Uitvoering: tijdens het draaien met de echte klok rekenen (dan telt slaapstand vanzelf mee); bij afsluiten de verstreken hongertijd opslaan (bv. in `app.getPath("userData")`) en bij opstarten daar verder tellen, zonder de tijd dat de pc uit stond.
- **Sprites** (maakt Ingmar in PixelLab, Claude levert de prompts): hongerig, eten (animatie), boos, etensbakje, kat die iets meesleept.
- **Tests**: Ingmar wil tests voor het geheel. `node --test` (ingebouwd, geen extra dependencies). Logica die het kan hebben afsplitsen in losse modules (honger-timer/stadia, schermlogica, iconposities opslaan/terugzetten); bestandsacties alleen in tijdelijke testmappen, nooit op het echte bureaublad.

## Gewenste sprites (notulen 2026-12-07)

1. ~~8 natuurlijke loopframes~~ → **klaar** (2026-12-07, via PixelLab).
2. Frame voor oppakken → **klaar** (`held`, 2026-12-10).
3. Frame voor weggooien/vallen → **klaar** (`fall`, 2026-12-10).

### Plaatjes voor voeren en slepen (2026-12-09)

Gemaakt in PixelLab, staan in `pixellab/` (256×256, transparant, kijken naar rechts). `npm run sprites` snijdt de lege rand eraf en zet ze in `sprites/`.

- Klaar: `eat.png`, `angry.png`, `held.png`, `fall.png`, `drag.png` (geel papiertje), `hungry.png` (lopend, miauwend), `bowl-full.png` en `bowl-empty.png` (128×128), plus extraatje `hungry-wizard.png` (zittende kat met tovenaarshoed en cape).
- **Goedkoop (2026-12-10): Pixen kost 1 generatie** i.p.v. 10. Nieuwe losse voorwerpen: Create image → Pixen. Nieuwe katpose: Edit image → Pixen, met een bestaande kat uit de galerij ("Pick from gallery") en "Keep ... exactly the same" in de instructie. Alleen Pro gebruiken als dat niet lukt.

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

### Doos en tovenaar (2026-12-13, door Claude via Chrome gemaakt)

- `box-empty.png`: Create image → Pixen, 256×256, View = Side, *flat 2D side view ... flat straight bottom edge ... about half the image wide*. Eerste versie (driekwart-aanzicht, puntige onderkant) leek te zweven en was te groot; Ingmar wil een platte 2D-doos. De doos wordt getekend op `mul: 1.87` (`BOX_SCALE` in `main.js`, zelfde als de kat). Met 1.5 was de kat ín de doos te klein (2026-12-13).
- `box-sit.png`: Edit image → **Pro** met *Image to edit* = de lege doos en *Reference image* = `referentie-256.png`. Pro-edit kan dus twee plaatjes aan (doos blijft, kat komt van de referentie); Pixen maar één, en zonder plaatje verzint PixelLab een andere kat.
- `box-sleep.png`: Edit image → Pixen op `box-sit.png` ("laat de kat slapen, houd de rest gelijk"). Goedkoop en de doos blijft identiek.
- `wizard-stand.png`: Edit image → Pixen op `referentie-256.png` met hoed en cape erbij. Zelfde houding en maat als de gewone kat, dus direct bruikbaar als begin- en eindframe voor `wizard-loop-8-frames.png` (PixMiniMax, zelfde instellingen als de gewone loop).
- PixelLab waarschuwt "Upscaled pixel art detected" bij 2× vergrote plaatjes: "Use anyway" werkt prima.
- In de browser-automatisering valt de eerste upload na het wisselen van model soms weg; gewoon nog eens uploaden.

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

`npm test` (`node --test`, map `test/`): hongerklok, terug-bij-de-pc (`wake.js`), aaien, naam, speelgoed (`toys.js`), iconen (nep-bureaublad) en schermlogica (`renderer/screens.js`). De rest handmatig: `npm start` en kijken. **Pas op: na 50 min zonder voeren verschuift ook de dev-versie echte iconen.** Let op: `timeout npx electron .` stopt alleen npx; Electron blijft draaien. Opruimen met `taskkill /IM electron.exe /F`.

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