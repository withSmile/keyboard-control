const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { getBrokerInstallerPath, getBrokerTaskArgs } = require('../src/main/brokerInstaller');

test('portable Broker setup resolves only the bundled installer script', () => {
  assert.equal(
    getBrokerInstallerPath('C:\\Temp\\portable-resources'),
    path.join('C:\\Temp\\portable-resources', 'hook-broker', 'install-hook-broker.ps1')
  );
});

test('Broker startup invokes only the fixed elevated task', () => {
  assert.deepEqual(
    getBrokerTaskArgs(),
    ['/Run', '/TN', 'SentinelAssistant_HookBroker']
  );
});
