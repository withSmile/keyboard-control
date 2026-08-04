const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { getBrokerInstallerPath } = require('../src/main/brokerInstaller');

test('portable Broker setup resolves only the bundled installer script', () => {
  assert.equal(
    getBrokerInstallerPath('C:\\Temp\\portable-resources'),
    path.join('C:\\Temp\\portable-resources', 'hook-broker', 'install-hook-broker.ps1')
  );
});
