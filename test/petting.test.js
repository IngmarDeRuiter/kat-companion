const test = require('node:test');
const assert = require('node:assert');
const { petCounter } = require('../renderer/petting');

const SEC = 1000, MIN = 60 * SEC;
const petFive = (pet, start) => [0, 1, 2, 3, 4].map((i) => pet(start + i * SEC));

test('roos bij het vijfde aaitje binnen een minuut', () => {
  assert.deepEqual(petFive(petCounter(), 0), [false, false, false, false, true]);
});

test('geen roos als de aaitjes te ver uit elkaar liggen', () => {
  const pet = petCounter();
  for (let i = 0; i < 20; i++) assert.equal(pet(i * 20 * SEC), false);
});

test('pas na 10 minuten weer een roos', () => {
  const pet = petCounter();
  petFive(pet, 0);
  assert.ok(!petFive(pet, MIN).includes(true));
  assert.equal(petFive(pet, 11 * MIN)[4], true);
});
