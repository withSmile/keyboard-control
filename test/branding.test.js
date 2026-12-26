const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the public product name is KeyControl (键控) without legacy brand names', () => {
  const root = path.join(__dirname, '..');
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const mainSource = fs.readFileSync(path.join(root, 'src/main/main.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');

  assert.equal(packageJson.build.productName, '键控');
  assert.match(packageJson.description, /^键控 -/);
  assert.doesNotMatch(mainSource, /哨兵|哨兵助手/);
  assert.doesNotMatch(html, /哨兵|哨兵助手/);
});
