// Telt aaitjes: 5 keer binnen een minuut levert een roos op, daarna 10 minuten niet meer.
// Gewoon script in de pagina, module in de tests.
const PETS_NEEDED = 5;
const PET_WINDOW = 60 * 1000;
const ROSE_PAUSE = 10 * 60 * 1000;

// Geeft een functie terug die je bij elk aaitje aanroept met de tijd (ms); true = tijd voor een roos.
function petCounter() {
  let pets = [];
  let lastRose = -Infinity;
  return (now) => {
    if (now - lastRose < ROSE_PAUSE) return false;
    pets = pets.filter((t) => now - t < PET_WINDOW);
    pets.push(now);
    if (pets.length < PETS_NEEDED) return false;
    pets = [];
    lastRose = now;
    return true;
  };
}

if (typeof module !== 'undefined') module.exports = { petCounter };
