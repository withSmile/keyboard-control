const net = require('net');

const PIPE_PATH = process.env.SENTINEL_HOOK_PIPE || '\\\\.\\pipe\\SentinelAssistant.KeyboardHook';
const CONNECT_TIMEOUT_MS = 3000;
const COMMAND_TIMEOUT_MS = 3000;
const CAPTURE_TIMEOUT_MS = 20000;
const RECONNECT_DELAY_MS = 1000;

let blockedKeys = new Set();
let blockedCombos = [];
let pipeServer = null;
let serverPromise = null;
let socket = null;
let reconnectTimer = null;
let inputBuffer = '';
let desiredActive = false;
let active = false;
let brokerPid = null;
let lastHookError = null;
let captureRequest = null;
const pendingCommands = [];
const brokerWaiters = new Set();
const statusListeners = new Set();

function emitStatus() {
  const status = getHookStatus();
  for (const listener of statusListeners) {
    try {
      listener(status);
    } catch (error) {
      console.error('Hook status listener failed:', error);
    }
  }
}

function onStatusChanged(listener) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function setBlockedKeys(keys) {
  blockedKeys = new Set(keys || []);
  if (socket?.writable) void syncRules().catch(handleCommandError);
}

function setBlockedCombos(combos) {
  blockedCombos = Array.isArray(combos) ? combos : [];
  if (socket?.writable) void syncRules().catch(handleCommandError);
}

function addBlockedKey(vkCode) {
  blockedKeys.add(vkCode);
  if (socket?.writable) void syncRules().catch(handleCommandError);
}

function removeBlockedKey(vkCode) {
  if (!blockedKeys.delete(vkCode)) return;
  if (socket?.writable) void syncRules().catch(handleCommandError);
}

function isKeyBlocked(vkCode) {
  return blockedKeys.has(vkCode);
}

function encodeRules() {
  const keys = [...blockedKeys].join(',') || '-';
  const combos = blockedCombos.map(combo => {
    const modifiers = combo.modifiers || {};
    let mask = 0;
    if (modifiers.ctrl) mask |= 1;
    if (modifiers.alt) mask |= 2;
    if (modifiers.shift) mask |= 4;
    if (modifiers.win) mask |= 8;
    return `${mask}:${Number(combo.key)}`;
  }).join(';') || '-';
  return { keys, combos };
}

function handleLine(line) {
  if (line.startsWith('HELLO\t')) {
    brokerPid = Number(line.slice(6)) || null;
    return;
  }
  if (line.startsWith('CAPTURE\t')) {
    const match = line.slice(8).match(/^(\d+):(\d+)$/);
    if (!captureRequest || !match) return;
    const request = captureRequest;
    captureRequest = null;
    clearTimeout(request.timeout);
    request.resolve({ success: true, modifiers: Number(match[1]), key: Number(match[2]) });
    return;
  }

  const pending = pendingCommands.shift();
  if (!pending) return;
  clearTimeout(pending.timeout);
  if (line.startsWith('ERROR\t')) pending.reject(new Error(line.slice(6)));
  else pending.resolve(line);
}

function rejectPending(error) {
  while (pendingCommands.length) {
    const pending = pendingCommands.shift();
    clearTimeout(pending.timeout);
    pending.reject(error);
  }
  if (captureRequest) {
    clearTimeout(captureRequest.timeout);
    captureRequest.resolve({ success: false, error: error.message });
    captureRequest = null;
  }
}

function attachSocket(client) {
  client.setEncoding('utf8');
  client.on('data', chunk => {
    inputBuffer += chunk;
    const lines = inputBuffer.split(/\r?\n/);
    inputBuffer = lines.pop();
    lines.forEach(handleLine);
  });
  client.on('close', () => {
    if (socket !== client) return;
    socket = null;
    inputBuffer = '';
    active = false;
    brokerPid = null;
    lastHookError = '高权限键盘服务连接已断开';
    rejectPending(new Error(lastHookError));
    emitStatus();
    if (desiredActive) scheduleReconnect();
  });
  client.on('error', () => {});
}

function resolveBrokerWaiters(client) {
  for (const waiter of brokerWaiters) {
    clearTimeout(waiter.timeout);
    waiter.resolve(client);
  }
  brokerWaiters.clear();
}

function ensurePipeServer() {
  if (pipeServer?.listening) return Promise.resolve(pipeServer);
  if (serverPromise) return serverPromise;

  serverPromise = new Promise((resolve, reject) => {
    const server = net.createServer(client => {
      if (socket?.writable) {
        client.destroy();
        return;
      }
      socket = client;
      inputBuffer = '';
      attachSocket(client);
      resolveBrokerWaiters(client);
    });
    server.once('error', error => {
      serverPromise = null;
      lastHookError = `无法创建键盘服务管道: ${error.message}`;
      reject(error);
    });
    server.listen(PIPE_PATH, () => {
      pipeServer = server;
      serverPromise = null;
      resolve(server);
    });
  });
  return serverPromise;
}

async function connectBroker() {
  await ensurePipeServer();
  if (socket?.writable) return socket;
  return new Promise((resolve, reject) => {
    const waiter = {
      resolve,
      timeout: setTimeout(() => {
        brokerWaiters.delete(waiter);
        reject(new Error('高权限键盘服务未安装或尚未启动'));
      }, CONNECT_TIMEOUT_MS)
    };
    brokerWaiters.add(waiter);
  });
}

function sendCommand(command) {
  if (!socket?.writable) return Promise.reject(new Error('高权限键盘服务未连接'));
  if (command.includes('\n') || command.length > 4096) return Promise.reject(new Error('无效的键盘服务指令'));
  return new Promise((resolve, reject) => {
    const pending = {
      resolve,
      reject,
      timeout: setTimeout(() => {
        const index = pendingCommands.indexOf(pending);
        if (index >= 0) pendingCommands.splice(index, 1);
        reject(new Error('高权限键盘服务响应超时'));
      }, COMMAND_TIMEOUT_MS)
    };
    pendingCommands.push(pending);
    socket.write(`${command}\n`);
  });
}

async function syncRules() {
  const { keys, combos } = encodeRules();
  await sendCommand(`SET\t${keys}\t${combos}`);
}

function handleCommandError(error) {
  lastHookError = error.message;
  emitStatus();
}

async function installHook() {
  desiredActive = true;
  try {
    await connectBroker();
    await syncRules();
    await sendCommand('ENABLE');
    active = true;
    lastHookError = null;
    emitStatus();
    return true;
  } catch (error) {
    active = false;
    lastHookError = error.code === 'ENOENT'
      ? '高权限键盘服务未安装或尚未启动，请重新运行安装程序修复'
      : error.message;
    emitStatus();
    scheduleReconnect();
    return false;
  }
}

async function uninstallHook() {
  desiredActive = false;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  try {
    if (socket?.writable) await sendCommand('DISABLE');
  } catch (error) {
    lastHookError = error.message;
  }
  active = false;
  await closePipeTransport();
  emitStatus();
  return true;
}

async function closePipeTransport() {
  if (socket) socket.destroy();
  if (pipeServer) {
    const server = pipeServer;
    pipeServer = null;
    await new Promise(resolve => server.close(resolve));
  }
}

async function checkBrokerAvailable() {
  try {
    await connectBroker();
    await sendCommand('PING');
    return true;
  } catch {
    return false;
  } finally {
    await closePipeTransport();
  }
}

function scheduleReconnect() {
  if (!desiredActive || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void installHook();
  }, RECONNECT_DELAY_MS);
}

async function captureKeyInput(kind) {
  if (kind !== 'single' && kind !== 'combo') return { success: false, error: '无效的按键录入类型' };
  cancelKeyCapture();
  try {
    await connectBroker();
    await sendCommand(`CAPTURE\t${kind}`);
  } catch (error) {
    return { success: false, error: error.message };
  }

  return new Promise(resolve => {
    captureRequest = {
      resolve,
      timeout: setTimeout(() => {
        captureRequest = null;
        void sendCommand('CANCEL_CAPTURE').catch(() => {});
        resolve({ success: false, error: '按键录入超时，请重试' });
      }, CAPTURE_TIMEOUT_MS)
    };
  });
}

function cancelKeyCapture() {
  if (captureRequest) {
    clearTimeout(captureRequest.timeout);
    captureRequest.resolve({ success: false, cancelled: true });
    captureRequest = null;
  }
  if (socket?.writable) void sendCommand('CANCEL_CAPTURE').catch(() => {});
  return true;
}

function getHookStatus() {
  return {
    active,
    blockedKeys: [...blockedKeys],
    blockedCombos: [...blockedCombos],
    lastHookError,
    helperPid: brokerPid,
    brokerConnected: Boolean(socket?.writable),
    needsRestart: false
  };
}

module.exports = {
  PIPE_PATH,
  installHook,
  uninstallHook,
  setBlockedKeys,
  setBlockedCombos,
  addBlockedKey,
  removeBlockedKey,
  isKeyBlocked,
  captureKeyInput,
  cancelKeyCapture,
  getHookStatus,
  onStatusChanged,
  checkBrokerAvailable
};
