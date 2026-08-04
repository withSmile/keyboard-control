const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Electron UI runs asInvoker and the elevated Broker is installed securely', () => {
  const root = path.join(__dirname, '..');
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const installScript = fs.readFileSync(path.join(root, 'scripts/installer/install-hook-broker.ps1'), 'utf8');
  const brokerSource = fs.readFileSync(path.join(root, 'src/native/KeyboardHookHost.cs'), 'utf8');

  assert.equal(packageJson.build.win.requestedExecutionLevel, 'asInvoker');
  assert.match(installScript, /\$env:ProgramFiles/);
  assert.match(installScript, /-RunLevel Highest/);
  assert.match(installScript, /-LogonType Interactive/);
  assert.match(installScript, /-AllowStartIfOnBatteries/);
  assert.match(installScript, /-DontStopIfGoingOnBatteries/);
  assert.match(installScript, /State -ne 'Running'/);
  assert.doesNotMatch(installScript, /destinationPath\s*=.*LOCALAPPDATA/i);
  assert.match(brokerSource, /NamedPipeServerStream/);
  assert.match(brokerSource, /WindowsIdentity\.GetCurrent\(\)\.User/);
  assert.match(brokerSource, /PipeAccessRights\.FullControl/);
  assert.match(brokerSource, /LABEL_SECURITY_INFORMATION/);
  assert.match(brokerSource, /S:\(ML;;NW;;;ME\)/);
  assert.match(brokerSource, /SetSecurityInfo/);
});
