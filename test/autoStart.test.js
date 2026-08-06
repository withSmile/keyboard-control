const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldRemoveLegacyRunValue } = require('../src/main/autoStart');

test('recognizes this project legacy Run-key entries', () => {
  assert.equal(shouldRemoveLegacyRunValue(
    'electron.app.Electron',
    'D:\\App\\trae_key\\keyboard-control\\node_modules\\electron\\dist\\electron.exe'
  ), true);
  assert.equal(shouldRemoveLegacyRunValue(
    'SentinelAssistant',
    'C:\\Users\\user\\AppData\\Local\\Programs\\SentinelAssistant-1.6.0-latest\\哨兵助手.exe --startup'
  ), true);
});

test('does not remove unrelated Electron startup entries', () => {
  assert.equal(shouldRemoveLegacyRunValue(
    'electron.app.Electron',
    'C:\\Tools\\another-electron-app\\electron.exe'
  ), false);
  assert.equal(shouldRemoveLegacyRunValue('UnrelatedApp', 'D:\\App\\trae_key\\keyboard-control\\app.exe'), false);
});
