const test = require('node:test');
const assert = require('node:assert');
const { wakeDetector, greetDetector } = require('../wake');

test('terug na scherm uit: precies één keer', () => {
  const back = wakeDetector();
  const idle = [0, 3, 59, 62, 180, 600, 1, 0, 2];
  assert.deepEqual(idle.map((s, i) => back(i * 3000, s)), [false, false, false, false, false, false, true, false, false]);
});

test('even niets doen is geen reden', () => {
  const back = wakeDetector();
  assert.ok(![0, 30, 55, 0, 40, 0].some((s, i) => back(i * 3000, s)));
});

test('timer stond stil: pc heeft geslapen', () => {
  const back = wakeDetector();
  back(0, 0);
  assert.equal(back(60 * 1000, 0), true);
});

test('begroeting: pas na een half uur weg, en één keer', () => {
  const greet = greetDetector();
  const idle = [0, 600, 1799, 1800, 2400, 3, 0, 5];
  assert.deepEqual(idle.map((s, i) => greet(i * 3000, s)), [false, false, false, false, false, true, false, false]);
});

test('begroeting: kort weg telt niet', () => {
  const greet = greetDetector();
  assert.ok(![0, 300, 1200, 0, 2].some((s, i) => greet(i * 3000, s)));
});

test('begroeting: na lange slaapstand, zodra er iemand is', () => {
  const greet = greetDetector();
  greet(0, 0);
  assert.equal(greet(2 * 3600 * 1000, 40), false); // wakker, maar nog niemand aan de muis
  assert.equal(greet(2 * 3600 * 1000 + 3000, 1), true);
});
