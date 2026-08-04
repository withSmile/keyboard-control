const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { once } = require('node:events');

const isWindows = process.platform === 'win32';

function createLineClient(socket) {
  let buffer = '';
  const lines = [];
  const waiters = [];
  socket.setEncoding('utf8');
  socket.on('data', chunk => {
    buffer += chunk;
    const parsed = buffer.split(/\r?\n/);
    buffer = parsed.pop();
    for (const line of parsed) {
      if (waiters.length) waiters.shift()(line);
      else lines.push(line);
    }
  });
  return {
    nextLine() {
      if (lines.length) return Promise.resolve(lines.shift());
      return new Promise(resolve => waiters.push(resolve));
    },
    async command(value) {
      socket.write(`${value}\n`);
      return this.nextLine();
    }
  };
}

test('Broker accepts constrained commands and disables on disconnect', { skip: !isWindows }, async t => {
  const suffix = `${process.pid}.${Date.now()}`;
  const pipeName = `SentinelAssistant.KeyboardHook.${suffix}`;
  const pipePath = `\\\\.\\pipe\\${pipeName}`;
  const executable = path.join(__dirname, '..', 'src', 'native', 'KeyboardHookHost.exe');
  const server = net.createServer();
  server.listen(pipePath);
  await once(server, 'listening');
  t.after(() => server.close());
  const firstConnection = once(server, 'connection');
  const broker = spawn(executable, ['--server', pipeName], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => broker.kill());

  const [firstSocket] = await firstConnection;
  const first = createLineClient(firstSocket);
  assert.match(await first.nextLine(), /^HELLO\t\d+$/);
  assert.equal(await first.command('SET\t91,92\t1:65'), 'OK\tSET');
  assert.equal(await first.command('ENABLE'), 'OK\tENABLE');
  assert.match(await first.command('STATUS'), /^STATUS\t1\t\d+$/);
  assert.equal(await first.command('SET\t999\t-'), 'ERROR\tinvalid-rules');
  const secondConnection = once(server, 'connection');
  firstSocket.destroy();
  const [secondSocket] = await secondConnection;
  t.after(() => secondSocket.destroy());
  const second = createLineClient(secondSocket);
  assert.match(await second.nextLine(), /^HELLO\t\d+$/);
  assert.match(await second.command('STATUS'), /^STATUS\t0\t\d+$/);
});
