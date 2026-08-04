const test = require('node:test');
const assert = require('node:assert/strict');
const { escapeHtml } = require('../src/renderer/security');

test('HTML text and attribute metacharacters are escaped', () => {
  assert.equal(
    escapeHtml('<img src="x" onerror=\'alert(1)\'>&'),
    '&lt;img src=&quot;x&quot; onerror=&#039;alert(1)&#039;&gt;&amp;'
  );
});
