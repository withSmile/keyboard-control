const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('test-build installers never import the signing certificate into Root', () => {
  const scripts = [
    'scripts/installer/install-gamebar-widget.ps1',
    'scripts/install-signed-gamebar-widget.ps1'
  ];
  for (const relativePath of scripts) {
    const source = fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
    assert.doesNotMatch(source, /Import-Certificate[^\r\n]+Cert:\\(?:CurrentUser|LocalMachine)\\Root/);
    assert.match(source, /TrustedPeople/);
  }
});
