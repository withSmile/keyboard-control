const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { migrateToManualMode } = require('../src/main/interceptionMode');

test('legacy automatic mode migrates to manual mode with interception off', () => {
  const result = migrateToManualMode({ autoMode: true, globalMode: false });

  assert.equal(result.config.autoMode, false);
  assert.equal(result.config.globalMode, false);
  assert.equal(result.changed, true);
});

test('an explicitly enabled manual mode remains enabled', () => {
  const result = migrateToManualMode({ autoMode: false, globalMode: true });

  assert.equal(result.config.autoMode, false);
  assert.equal(result.config.globalMode, true);
  assert.equal(result.changed, false);
});

test('the application exposes only manual interception controls', () => {
  const root = path.join(__dirname, '..');
  const mainSource = fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8');
  const preloadSource = fs.readFileSync(path.join(root, 'src/main/preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
  const modes = [...html.matchAll(/data-mode="([^"]+)"/g)].map(match => match[1]);

  assert.doesNotMatch(mainSource, /processDetector|toggle-auto-mode|get-running-processes/);
  assert.doesNotMatch(preloadSource, /toggleAutoMode|getRunningProcesses|onGameDetected/);
  assert.deepEqual(modes, ['on', 'off']);
});
