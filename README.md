# Kat-companion

Een pixel-art kat die over je taakbalk loopt. Hij gaat zitten, slaapt, laat zich aaien en oppakken, kruipt in een doos, speelt met een bol wol en wil op tijd eten. In december draagt hij een kerstmuts. Werkt op Windows en op Macs met een Apple-chip (M1 of nieuwer).

## Installeren op Windows

1. Ga naar [Releases](https://github.com/IngmarDeRuiter/kat-companion/releases/latest) en download `Kat-Setup-x.x.x.exe`.
2. Dubbelklik het bestand. Geeft Windows de melding **"Windows heeft uw pc beschermd"**, klik dan op **Meer info** en daarna **Toch uitvoeren**. De app is niet ondertekend, daarom deze melding.
3. De kat start meteen en legt zelf uit hoe hij werkt. Je vindt hem ook in het startmenu als **Kat**.

Updates gaan vanzelf: de kat kijkt bij het opstarten en daarna elke 4 uur of er een nieuwe versie is, downloadt die op de achtergrond en installeert hem als je de kat afsluit of je pc opnieuw opstart.

## Installeren op een Mac

1. Download `Kat-x.x.x-arm64.dmg` van [Releases](https://github.com/IngmarDeRuiter/kat-companion/releases/latest), open hem en sleep **Kat** naar **Programma's**.
2. De app is niet ondertekend, dus macOS houdt hem de eerste keer tegen. Klik met de rechtermuisknop op **Kat** in Programma's en kies **Open**, en daarna nog eens **Open**.
3. Zegt macOS dat de app **"beschadigd"** is? Open dan **Terminal** en typ:
   ```
   xattr -cr /Applications/Kat.app
   ```
   Daarna start hij gewoon.

Op de Mac gaan updates niet vanzelf. Is er een nieuwe versie, dan staat er in het menu van de kat **"Download de nieuwste versie van GitHub"**.

## Gebruik

- **Klikken**: aaien. Aai hem een paar keer achter elkaar en kijk wat er gebeurt.
- **Slepen**: oppakken. Loslaten laat hem vallen; met vaart gooi je hem weg, ook naar een ander scherm.
- **Het menu**: klik op het kat-icoon rechtsonder bij de klok (Windows) of in de menubalk (Mac). Daar kun je hem een naam geven, een doos neerzetten, een bol wol neerleggen, een tovenaarshoed opzetten, laten slapen, terugroepen, de rondleiding opnieuw bekijken en hem afsluiten.

## Bol wol

Leg via het menu een bol wol neer. Gooi hem weg (slepen en loslaten) of klik erop voor een duwtje: de kat rent erachteraan. Na een paar keer is hij moe. Raakt hij verstrikt, aai hem dan om hem los te maken.

## Voeren (lees dit even)

Na een half uur krijgt de kat honger. Er verschijnt dan een etensbakje naast hem: klik erop om hem te voeren. Doe je dat niet, dan wordt hij boos.

**Op Windows verschuift een boze kat na een tijdje een paar iconen op je bureaublad.** Hij verwisselt alleen hun plek: je bestanden worden niet verplaatst, gewijzigd of verwijderd. Via het menu zet je alles met **Iconen terugzetten** weer precies terug.

Vind je dat niks, bijvoorbeeld op een werk- of school-pc? Haal dan in het menu het vinkje weg bij **Iconen verschuiven bij honger**. Dan moppert hij alleen nog.

## Zelf bouwen

```
npm install
npm start          # starten vanuit de broncode
npm test           # tests
npm run dist       # installer bouwen in dist/
npm run release    # versie in package.json eerst ophogen; publiceert naar GitHub Releases
```
