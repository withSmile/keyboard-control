const test = require('node:test');
const assert = require('node:assert/strict');
const { findMatchingProcess } = require('../src/main/processDetector');

test('automatic mode matches only an exact game executable', () => {
  const targets = ['deltaforceclient-win64-shipping.exe'];

  assert.equal(
    findMatchingProcess(['DeltaForceClient-Win64-Shipping.exe'], targets),
    'deltaforceclient-win64-shipping.exe'
  );
  assert.equal(findMatchingProcess(['delta_force_launcher.exe'], targets), null);
  assert.equal(findMatchingProcess(['DeltaForceClient-Win64-Shipping-helper.exe'], targets), null);
});
