const test = require('node:test');
const assert = require('node:assert/strict');
const { getAllPresets, getPreset } = require('../src/shared/gamePresets');
const { getAllKeys } = require('../src/shared/keyCodes');

test('all built-in presets include valid structure and known VK codes', () => {
  const validVkCodes = new Set(getAllKeys().map(item => item.vkCode));
  const presets = getAllPresets();

  assert.ok(presets.length >= 9);
  for (const preset of presets) {
    assert.ok(preset.id);
    assert.ok(preset.name);
    assert.ok(Array.isArray(preset.processNames));
    assert.ok(Array.isArray(preset.blockedKeys));
    assert.ok(Array.isArray(preset.blockedCombos));
    assert.ok(['general', 'game'].includes(preset.category));
    for (const vk of preset.blockedKeys) {
      assert.ok(validVkCodes.has(vk), `Preset ${preset.id} has unknown VK code: ${vk}`);
    }
    for (const combo of preset.blockedCombos) {
      assert.ok(combo.modifiers && typeof combo.modifiers === 'object');
      assert.ok(validVkCodes.has(combo.key), `Preset ${preset.id} combo has unknown VK code: ${combo.key}`);
    }
  }
});

test('new popular game presets target real game executables', () => {
  assert.deepEqual(getPreset('cs2').processNames, ['cs2.exe']);
  assert.deepEqual(getPreset('valorant').processNames, ['VALORANT-Win64-Shipping.exe']);
  assert.deepEqual(getPreset('apex').processNames, ['r5apex.exe', 'r5apex_dx12.exe']);
  assert.deepEqual(getPreset('naraka').processNames, ['NarakaBladepoint.exe']);
});
