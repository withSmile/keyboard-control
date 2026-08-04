const test = require('node:test');
const assert = require('node:assert/strict');
const { isStartupCommand, shouldShowWindowForSecondInstance } = require('../src/main/startup');

test('startup launches remain in the background', () => {
  assert.equal(isStartupCommand(['app.exe', '--startup']), true);
  assert.equal(shouldShowWindowForSecondInstance(['app.exe', '--startup']), false);
});

test('interactive second launches focus the existing window', () => {
  assert.equal(shouldShowWindowForSecondInstance(['app.exe']), true);
});
