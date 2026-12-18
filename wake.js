// Merkt dat iemand terug is bij de pc. Gaat alleen het scherm uit, dan geeft Windows geen 'resume' of
// 'unlock-screen'; daarom kijken we hoelang muis en toetsenbord stil waren. Los van Electron, dus te testen.
const AWAY_SECONDS = 60;         // korter kan Windows het scherm niet vanzelf uitzetten
const SLEEP_GAP = 30 * 1000;     // stond de timer zo lang stil, dan heeft de pc geslapen

// Roep de teruggegeven functie elke paar seconden aan; true = net terug, dus de kat een nieuw venster geven.
function wakeDetector() {
  let last = null;
  let away = false;
  return (now, idleSeconds) => {
    const slept = last !== null && now - last > SLEEP_GAP;
    last = now;
    const wasAway = away;
    away = idleSeconds >= AWAY_SECONDS;
    return slept || (wasAway && !away);
  };
}

const LONG_AWAY = 30 * 60;      // seconden weg (of slaapstand) voordat de kat je begroet

// Begroeting: true (één keer) zodra iemand weer iets doet na een lange afwezigheid of lange slaapstand.
function greetDetector() {
  let last = null;
  let pending = false;
  return (now, idleSeconds) => {
    if (last !== null && now - last > LONG_AWAY * 1000) pending = true; // timer stond lang stil: pc sliep
    last = now;
    if (idleSeconds >= LONG_AWAY) pending = true;
    if (pending && idleSeconds < 10) { pending = false; return true; }
    return false;
  };
}

module.exports = { wakeDetector, greetDetector };
