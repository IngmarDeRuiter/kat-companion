const test = require('node:test');
const assert = require('node:assert');
const { wakeDetector } = require('../wake');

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
