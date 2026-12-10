// Gebruikt een nep-bureaublad; het echte bureaublad wordt nooit aangeraakt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { plan, doStep, restore, planSteps } = require('../icons');

function setup(t, autoArrange = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kat-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const icons = Array.from({ length: 8 }, (_, i) => ({ key: `icoon-${i}`, x: i * 100, y: 0 }));
  const state = { icons, fail: false };
  const run = async (mode, moves) => {
    if (mode === 'list') return { autoArrange, icons: structuredClone(icons) };
    if (state.fail) throw new Error('Explorer zegt nee');
    for (const m of moves) Object.assign(icons.find((i) => i.key === m.key), m);
    return { moved: moves.length };
  };
  return { file: path.join(dir, 'icons.json'), state, run, original: structuredClone(icons) };
}

async function prank(file, run) {
  const { steps } = await plan(3, run);
  for (const step of steps) await doStep(file, step, run);
  return steps.length;
}

test('planSteps: na alle stappen ligt elk gekozen icoon op de plek van een ander', () => {
  const icons = [{ key: 'a', x: 1, y: 1 }, { key: 'b', x: 2, y: 2 }, { key: 'c', x: 3, y: 3 }];
  const now = new Map(icons.map((i) => [i.key, i.x]));
  for (const step of planSteps(icons, 3)) {
    // De kat pakt op wat er echt ligt: het eerste icoon ligt op from, het tweede op to.
    assert.equal(now.get(step.moves[0].key), step.from.x);
    assert.equal(now.get(step.moves[1].key), step.to.x);
    for (const m of step.moves) now.set(m.key, m.x);
  }
  assert.deepEqual([...now.values()].sort(), [1, 2, 3]);
  for (const i of icons) assert.notEqual(now.get(i.key), i.x);
  assert.deepEqual(planSteps([icons[0]], 3), []);
});

test('halverwege gestopt: wat wel verschoven is kan terug', async (t) => {
  const { file, state, run, original } = setup(t);
  const { steps } = await plan(3, run);
  await doStep(file, steps[0], run);
  assert.notDeepEqual(state.icons, original);
  assert.equal(await restore(file, run), 2);
  assert.deepEqual(state.icons, original);
});

test('na een heleboel grappen zet restore alles precies terug', async (t) => {
  const { file, state, run, original } = setup(t);
  for (let i = 0; i < 20; i++) assert.equal(await prank(file, run), 2);
  assert.notDeepEqual(state.icons, original);
  assert.ok(await restore(file, run) > 0);
  assert.deepEqual(state.icons, original);
  assert.equal(fs.existsSync(file), false);
  assert.equal(await restore(file, run), 0);
});

test('mislukt terugzetten: de oude posities blijven bewaard', async (t) => {
  const { file, state, run, original } = setup(t);
  await prank(file, run);
  state.fail = true;
  await assert.rejects(restore(file, run));
  state.fail = false;
  await restore(file, run);
  assert.deepEqual(state.icons, original);
});

test('kapot bestand: geen grap', async (t) => {
  const { file, state, run, original } = setup(t);
  fs.writeFileSync(file, '{kapot');
  await assert.rejects(prank(file, run));
  assert.deepEqual(state.icons, original);
});

test('automatisch schikken aan: niets doen', async (t) => {
  const { file, state, run, original } = setup(t, true);
  assert.equal(await prank(file, run), 0);
  assert.deepEqual(state.icons, original);
});
