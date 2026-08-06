const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeInterceptionMode, shouldActivateHook } = require('../src/main/interceptionMode');

test('legacy automatic mode migrates with interception off', () => {
  const result = normalizeInterceptionMode({ autoMode: true, globalMode: false });

  assert.equal(result.config.interceptionMode, 'off');
  assert.equal(result.config.autoMode, false);
  assert.equal(result.config.globalMode, false);
  assert.equal(result.changed, true);
});

test('an explicitly enabled manual mode remains enabled', () => {
  const result = normalizeInterceptionMode({ interceptionMode: 'on', autoMode: false, globalMode: true });

  assert.equal(result.config.interceptionMode, 'on');
  assert.equal(result.config.autoMode, false);
  assert.equal(result.config.globalMode, true);
  assert.equal(result.changed, false);
});

test('an explicitly enabled game detection mode remains enabled', () => {
  const result = normalizeInterceptionMode({ interceptionMode: 'auto', autoMode: true, globalMode: false });

  assert.equal(result.config.interceptionMode, 'auto');
  assert.equal(result.config.autoMode, true);
  assert.equal(result.config.globalMode, false);
  assert.equal(result.changed, false);
});

test('game detection mode activates the hook only while the game is running', () => {
  const base = { mode: 'auto', inputDialogActive: false, hasBlocking: true };

  assert.equal(shouldActivateHook({ ...base, gameRunning: false }), false);
  assert.equal(shouldActivateHook({ ...base, gameRunning: true }), true);
  assert.equal(shouldActivateHook({ ...base, mode: 'off', gameRunning: true }), false);
  assert.equal(shouldActivateHook({ ...base, mode: 'on', gameRunning: false }), true);
  assert.equal(shouldActivateHook({ ...base, mode: 'on', inputDialogActive: true }), false);
});

test('the application exposes off, always-on and game-detection controls', () => {
  const root = path.join(__dirname, '..');
  const mainSource = fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8');
  const preloadSource = fs.readFileSync(path.join(root, 'src/main/preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
  const modes = [...html.matchAll(/data-mode="([^"]+)"/g)].map(match => match[1]);

  assert.match(mainSource, /processDetector|toggle-auto-mode/);
  assert.match(preloadSource, /toggleAutoMode|onGameDetected/);
  assert.deepEqual(modes, ['on', 'auto', 'off']);
});
