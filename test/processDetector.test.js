const test = require('node:test');
const assert = require('node:assert/strict');
const { findMatchingProcess, parseTaskList, filterSelectableProcesses } = require('../src/main/processDetector');
const { getPreset } = require('../src/shared/gamePresets');

test('game detection matches only an exact executable name', () => {
  const targets = ['deltaforceclient-win64-shipping.exe'];

  assert.equal(
    findMatchingProcess(['DeltaForceClient-Win64-Shipping.exe'], targets),
    'deltaforceclient-win64-shipping.exe'
  );
  assert.equal(findMatchingProcess(['delta_force_launcher.exe'], targets), null);
  assert.equal(findMatchingProcess(['DeltaForceClient-Win64-Shipping-helper.exe'], targets), null);
});

test('tasklist CSV parsing reads only executable names', () => {
  const output = '"game.exe","123","Console","1","10,000 K"\r\nINFO: no tasks\r\n"helper.exe","456"';
  assert.deepEqual(parseTaskList(output), ['game.exe', 'helper.exe']);
});

test('built-in automatic presets target game executables instead of launchers', () => {
  assert.deepEqual(getPreset('delta_force').processNames, ['DeltaForceClient-Win64-Shipping.exe']);
  assert.deepEqual(getPreset('moba_general').processNames, ['League of Legends.exe']);
});

test('filterSelectableProcesses hides common system processes and keeps games', () => {
  const input = [
    'svchost.exe',
    'Explorer.exe',
    'cs2.exe',
    'CS2.exe',
    'VALORANT-Win64-Shipping.exe',
    'KeyboardHookHost.exe',
    '哨兵.exe',
    '键控.exe',
    'dwm.exe'
  ];
  assert.deepEqual(
    filterSelectableProcesses(input),
    ['cs2.exe', 'VALORANT-Win64-Shipping.exe']
  );
});
