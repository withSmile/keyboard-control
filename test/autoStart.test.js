const test = require('node:test');
const assert = require('node:assert/strict');
const { enableAutoStart, disableAutoStart } = require('../src/main/autoStart');

test('auto start uses a standard-user login item with the startup argument', async () => {
  let current = false;
  let lastSettings = null;
  const app = {
    setLoginItemSettings(settings) {
      lastSettings = settings;
      current = settings.openAtLogin;
    },
    getLoginItemSettings() {
      return { openAtLogin: current };
    }
  };

  assert.equal(await enableAutoStart(app), true);
  assert.deepEqual(lastSettings.args, ['--startup']);
  assert.equal(await disableAutoStart(app), false);
});
