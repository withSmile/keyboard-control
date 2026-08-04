const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cleanProcessNames,
  normalizeConfig,
  normalizeImportedConfig
} = require('../src/main/configValidation');

test('process names accept only bounded executable basenames', () => {
  assert.deepEqual(
    cleanProcessNames(['C:\\Games\\Game.exe', 'GAME.EXE', 'game.exe.bak', '<img>.exe', 'helper']),
    ['game.exe']
  );
});

test('stored config is normalized to safe bounds and known settings', () => {
  const config = normalizeConfig({
    blockedKeys: [91, 91, 0, 256, '65'],
    blockedCombos: [
      { key: 65, modifiers: { ctrl: true }, name: '<img src=x>' },
      { key: 999, modifiers: { ctrl: true } }
    ],
    overlayAppearance: { lightness: 999, opacity: -1 },
    overlayContentMode: '<script>'
  });

  assert.deepEqual(config.blockedKeys, [91, 65]);
  assert.equal(config.blockedCombos.length, 1);
  assert.equal(config.blockedCombos[0].name, 'Ctrl + A');
  assert.deepEqual(config.overlayAppearance, { lightness: 80, opacity: 20 });
  assert.equal(config.overlayContentMode, 'auto');
});

test('imported presets replace unsafe ids and reject executable lookalikes', () => {
  const imported = normalizeImportedConfig({
    userPresets: [{
      id: 'user_x\" onclick=\"alert(1)',
      name: '<img src=x onerror=alert(1)>',
      processNames: ['real.exe', 'real.exe.evil'],
      blockedKeys: [65]
    }]
  }, () => 'user_test_safe');

  assert.equal(imported.userPresets[0].id, 'user_test_safe');
  assert.equal(imported.userPresets[0].name, '<img src=x onerror=alert(1)>');
  assert.deepEqual(imported.userPresets[0].processNames, ['real.exe']);
});

test('non-object imports are rejected', () => {
  assert.throws(() => normalizeImportedConfig([]), /配置文件格式无效/);
});
