const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTasklistOutput, findMatchingProcess } = require('../src/main/processDetector');

test('tasklist CSV parsing keeps executable names only', () => {
  const output = '"Game.exe","123","Console","1","10,000 K"\r\n"note.txt","2","Console","1","1 K"\r\n';
  assert.deepEqual(parseTasklistOutput(output), ['Game.exe']);
});

test('process matching is case-insensitive and exact', () => {
  const running = ['DeltaForceClient-Win64-Shipping-evil.exe', 'LEAGUECLIENT.EXE'];
  assert.equal(findMatchingProcess(['deltaforceclient-win64-shipping.exe'], running), null);
  assert.equal(findMatchingProcess(['leagueclient.exe'], running), 'leagueclient.exe');
});
