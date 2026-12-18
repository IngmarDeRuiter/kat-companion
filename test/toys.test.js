const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadToys, saveToys, boxOnFloor } = require('../toys');
const { floorOf } = require('../renderer/screens');

function tmpFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kat-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return path.join(dir, 'toys.json');
}

const make = (id, x, y, w, h) => ({ id, bounds: { x, y, width: w, height: h }, workArea: { x, y, width: w, height: h - 40 } });
const left = make('links', -1920, 0, 1920, 1080);
const main = make('hoofd', 0, 0, 1920, 1080);
const above = make('boven', 0, -1080, 1920, 1080);
const all = [left, main, above];

test('opslaan en weer inlezen', (t) => {
  const file = tmpFile(t);
  assert.deepEqual(loadToys(file), { box: null, wizard: false, toured: false, prank: true, yarn: null }); // nog geen bestand
  saveToys(file, { box: { x: 500, y: 1043 }, wizard: true, toured: true, prank: false, yarn: { x: -300 } });
  assert.deepEqual(loadToys(file), { box: { x: 500, y: 1043 }, wizard: true, toured: true, prank: false, yarn: { x: -300 } });
});

test('kapot of vreemd bestand: standaard', (t) => {
  const file = tmpFile(t);
  fs.writeFileSync(file, '{kapot');
  assert.deepEqual(loadToys(file), { box: null, wizard: false, toured: false, prank: true, yarn: null });
  fs.writeFileSync(file, JSON.stringify({ box: { x: 'a' }, wizard: 'ja', yarn: { x: 'b' } }));
  assert.deepEqual(loadToys(file), { box: null, wizard: false, toured: false, prank: true, yarn: null });
});

test('doos landt op de vloer van het scherm eronder', () => {
  assert.deepEqual(boxOnFloor(all, 500, 300, 80), { x: 500, y: floorOf(main) });
  assert.deepEqual(boxOnFloor(all, -500, 300, 80), { x: -500, y: floorOf(left) });
  assert.deepEqual(boxOnFloor(all, 500, -600, 80), { x: 500, y: floorOf(above) });
});

test('doos blijft binnen het scherm', () => {
  assert.equal(boxOnFloor(all, 1915, 300, 80).x, 1920 - 40);
  assert.equal(boxOnFloor(all, 5, 300, 80).x, 40); // rand met het linkerscherm: blijft op het hoofdscherm
});
