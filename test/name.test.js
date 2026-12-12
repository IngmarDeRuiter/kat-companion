const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanName, loadName, saveName, MAX_LEN } = require('../name');

function tmpFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kat-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return path.join(dir, 'name.json');
}

test('naam opschonen: spaties weg, niet te lang', () => {
  assert.equal(cleanName('  Pip  '), 'Pip');
  assert.equal(cleanName('Meneer\n  Snorrebaard'), 'Meneer Snorrebaard');
  assert.equal(cleanName('x'.repeat(50)).length, MAX_LEN);
  assert.equal(cleanName(undefined), '');
});

test('opslaan en weer inlezen', (t) => {
  const file = tmpFile(t);
  assert.equal(loadName(file), ''); // nog geen bestand
  assert.equal(saveName(file, ' Minoes '), 'Minoes');
  assert.equal(loadName(file), 'Minoes');
  saveName(file, '   ');
  assert.equal(loadName(file), '');
});

test('kapot bestand: geen naam', (t) => {
  const file = tmpFile(t);
  fs.writeFileSync(file, '{kapot');
  assert.equal(loadName(file), '');
});
