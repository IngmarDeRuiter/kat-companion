const test = require('node:test');
const assert = require('node:assert');
const { displayAt, floorOf, bowlSide } = require('../renderer/screens');

const make = (id, x, y, w, h) => ({ id, bounds: { x, y, width: w, height: h }, workArea: { x, y, width: w, height: h - 40 } });
const left = make('links', -1920, 0, 1920, 1080);
const main = make('hoofd', 0, 0, 1920, 1080);
const above = make('boven', 0, -1080, 1920, 1080);
const all = [left, main, above];

test('scherm onder de kat', () => {
  assert.equal(displayAt(all, -5, 500).id, 'links');
  assert.equal(displayAt(all, 0, 500).id, 'hoofd');
  assert.equal(displayAt(all, 100, -500).id, 'boven');
  assert.equal(displayAt(all, 100, floorOf(above)).id, 'boven'); // staat op de vloer van het bovenste scherm
});

test('buiten alle schermen: het dichtstbijzijnde', () => {
  assert.equal(displayAt(all, -3000, 500).id, 'links');
  assert.equal(displayAt([left, main], 5000, 500).id, 'hoofd');
});

test('onder alle vloeren: de laagste vloer', () => {
  assert.equal(displayAt(all, 100, 5000).id, 'hoofd');
});

test('bakje blijft op het scherm', () => {
  assert.equal(bowlSide(main, 960, 1, 130), 1);
  assert.equal(bowlSide(main, 960, -1, 130), -1);
  assert.equal(bowlSide(main, 1850, 1, 130), -1);
  assert.equal(bowlSide(main, 70, -1, 130), 1);
});
