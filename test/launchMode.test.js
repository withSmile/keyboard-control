const test = require('node:test');
const assert = require('node:assert/strict');
const { isStartupInvocation } = require('../src/main/launchMode');

test('recognizes the scheduled-task startup switch', () => {
  assert.equal(isStartupInvocation(['C:\\Program Files\\Sentinel\\哨兵.exe', '--startup']), true);
  assert.equal(isStartupInvocation(['electron.exe', '.', '--startup']), true);
  assert.equal(isStartupInvocation(['哨兵.exe', '"--startup"']), true);
});

test('does not treat a normal launch as startup', () => {
  assert.equal(isStartupInvocation(['C:\\Program Files\\Sentinel\\哨兵.exe']), false);
  assert.equal(isStartupInvocation(undefined), false);
});
