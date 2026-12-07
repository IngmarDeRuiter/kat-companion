# Kat-companion

Een pixel-art kat die over je Windows-taakbalk loopt. Hij gaat zitten, slaapt, laat zich aaien (klik) en je kunt hem oppakken en weggooien, ook naar een ander scherm.

## Installeren

1. Ga naar [Releases](https://github.com/IngmarDeRuiter/kat-companion/releases/latest) en download `Kat-Setup-x.x.x.exe`.
2. Dubbelklik het bestand. Geeft Windows de melding **"Windows heeft uw pc beschermd"**, klik dan op **Meer info** en daarna **Toch uitvoeren**. De app is niet ondertekend, daarom deze melding.
3. De kat start meteen. Je vindt hem ook in het startmenu als **Kat**.

Updates gaan vanzelf: de kat kijkt bij het opstarten en daarna elke 4 uur of er een nieuwe versie is, downloadt die op de achtergrond en installeert hem als je de kat afsluit of je pc opnieuw opstart.

## Gebruik

- **Klikken**: aaien.
- **Slepen**: oppakken. Loslaten laat hem vallen; met vaart gooi je hem weg.
- **Kat-icoon rechtsonder in het systeemvak**: laten slapen, terugroepen, starten met Windows, zoeken naar updates, afsluiten.

## Zelf bouwen

```
npm install
npm start          # starten vanuit de broncode
npm run dist       # installer bouwen in dist/
npm run release    # versie in package.json eerst ophogen; publiceert naar GitHub Releases
```
