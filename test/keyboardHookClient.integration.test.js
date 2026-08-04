const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const isWindows = process.platform === 'win32';

test('main-process client synchronizes rules with the Broker', { skip: !isWindows }, async t => {
  const suffix = `${process.pid}.${Date.now()}`;
  const pipeName = `SentinelAssistant.KeyboardHook.${suffix}`;
  process.env.SENTINEL_HOOK_PIPE = `\\\\.\\pipe\\${pipeName}`;
  const executable = path.join(__dirname, '..', 'src', 'native', 'KeyboardHookHost.exe');
  const broker = spawn(executable, ['--server', pipeName], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => broker.kill());

  const hook = require('../src/main/keyboardHook');
  t.after(() => hook.uninstallHook());
  hook.setBlockedKeys([91, 92]);
  hook.setBlockedCombos([{ key: 65, modifiers: { ctrl: true } }]);
  assert.equal(await hook.installHook(), true);
  assert.equal(hook.getHookStatus().active, true);
  assert.equal(hook.getHookStatus().brokerConnected, true);
  assert.equal(await hook.uninstallHook(), true);
  assert.equal(hook.getHookStatus().active, false);
});
