const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Hunger, stageOf, MIN } = require('../hunger');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kat-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const clock = { t: 1e12 };
  const file = path.join(dir, 'hunger.json');
  return { clock, file, make: () => new Hunger(file, () => clock.t) };
}

test('stadia: 30 min honger, 45 min boos', () => {
  assert.equal(stageOf(30 * MIN - 1), 'full');
  assert.equal(stageOf(30 * MIN), 'hungry');
  assert.equal(stageOf(45 * MIN - 1), 'hungry');
  assert.equal(stageOf(45 * MIN), 'angry');
});

test('slaapstand telt mee, voeren zet terug op nul', (t) => {
  const { clock, make } = setup(t);
  const h = make();
  clock.t += 8 * 60 * MIN;
  assert.equal(h.stage, 'angry');
  h.feed();
  assert.equal(h.stage, 'full');
});

test('tijd dat de pc uit staat telt niet mee', (t) => {
  const { clock, make } = setup(t);
  const h = make();
  clock.t += 20 * MIN;
  h.save();
  clock.t += 600 * MIN;
  const again = make();
  assert.equal(again.ms, 20 * MIN);
  clock.t += 10 * MIN;
  assert.equal(again.stage, 'hungry');
});

test('klok teruggezet of kapot bestand: gewoon niet hongerig', (t) => {
  const { clock, file, make } = setup(t);
  const h = make();
  clock.t -= 60 * MIN;
  assert.equal(h.ms, 0);
  for (const bad of ['{kapot', 'null', '{"ms":"x"}']) {
    fs.writeFileSync(file, bad);
    assert.equal(make().stage, 'full');
  }
});

test('grap pas na uitleg, na 50 min, en hooguit elke 5 min', (t) => {
  const { clock, make } = setup(t);
  const h = make();
  clock.t += 50 * MIN;
  assert.equal(h.prankDue(), false);
  h.markExplained();
  assert.equal(h.prankDue(), true);
  h.lastPrank = clock.t;
  assert.equal(h.prankDue(), false);
  clock.t += 5 * MIN;
  assert.equal(h.prankDue(), true);
  h.feed();
  assert.equal(h.prankDue(), false);
  assert.equal(make().explained, true);
});
