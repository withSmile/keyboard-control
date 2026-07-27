const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const START_TIMEOUT_MS = 3000;
const STOP_TIMEOUT_MS = 1000;
const CAPTURE_TIMEOUT_MS = 20000;

let blockedKeys = new Set();
let blockedCombos = [];
let helperProcess = null;
let captureProcess = null;
let finishCapture = null;
let active = false;
let lastHookError = null;
let configVersion = 0;
let appliedVersion = -1;
let operation = Promise.resolve();
const statusListeners = new Set();

function emitStatus() {
  const status = getHookStatus();
  statusListeners.forEach(listener => {
    try {
      listener(status);
    } catch (error) {
      console.error('Hook status listener failed:', error);
    }
  });
}

function onStatusChanged(listener) {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function setBlockedKeys(keys) {
  blockedKeys = new Set(keys || []);
  configVersion++;
}

function setBlockedCombos(combos) {
  blockedCombos = Array.isArray(combos) ? combos : [];
  configVersion++;
}

function addBlockedKey(vkCode) {
  blockedKeys.add(vkCode);
  configVersion++;
}

function removeBlockedKey(vkCode) {
  if (blockedKeys.delete(vkCode)) configVersion++;
}

function isKeyBlocked(vkCode) {
  return blockedKeys.has(vkCode);
}

function getHelperPath() {
  if (process.resourcesPath) {
    const packagedPath = path.join(process.resourcesPath, 'KeyboardHookHost.exe');
    if (fs.existsSync(packagedPath)) return packagedPath;
  }
  return path.join(__dirname, '../native/KeyboardHookHost.exe');
}

function captureKeyInput(kind) {
  if (process.platform !== 'win32') {
    return Promise.resolve({ success: false, error: '按键录入仅支持 Windows' });
  }
  if (kind !== 'single' && kind !== 'combo') {
    return Promise.resolve({ success: false, error: '无效的按键录入类型' });
  }

  cancelKeyCapture();
  const executable = getHelperPath();
  if (!fs.existsSync(executable)) {
    return Promise.resolve({ success: false, error: '找不到原生按键录入程序' });
  }

  return new Promise(resolve => {
    let settled = false;
    let stdoutBuffer = '';
    let stderrBuffer = '';
    const child = spawn(executable, ['--capture', kind, String(process.pid)], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    captureProcess = child;

    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (captureProcess === child) captureProcess = null;
      if (finishCapture === cancel) finishCapture = null;
      if (child.exitCode == null && !child.killed) child.kill();
      resolve(result);
    };
    const cancel = () => finish({ success: false, cancelled: true });
    finishCapture = cancel;
    const timeout = setTimeout(() => finish({ success: false, error: '按键录入超时，请重试' }), CAPTURE_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('CAPTURE ')) continue;
        const match = line.slice(8).match(/^(\d+):(\d+)$/);
        if (!match) continue;
        const modifiers = Number(match[1]);
        const key = Number(match[2]);
        finish({ success: true, modifiers, key });
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderrBuffer += chunk; });
    child.on('error', error => finish({ success: false, error: error.message }));
    child.on('exit', code => {
      if (!settled) finish({ success: false, error: stderrBuffer.trim() || `按键录入程序已退出 (${code})` });
    });
  });
}

function cancelKeyCapture() {
  if (finishCapture) {
    finishCapture();
    return true;
  }
  if (captureProcess && captureProcess.exitCode == null && !captureProcess.killed) captureProcess.kill();
  captureProcess = null;
  return true;
}

function encodeCombos() {
  return blockedCombos.map(combo => {
    const modifiers = combo.modifiers || {};
    let mask = 0;
    if (modifiers.ctrl) mask |= 1;
    if (modifiers.alt) mask |= 2;
    if (modifiers.shift) mask |= 4;
    if (modifiers.win) mask |= 8;
    return `${mask}:${Number(combo.key)}`;
  }).join(';') || '-';
}

function enqueue(task) {
  operation = operation.then(task, task);
  return operation;
}

function installHook() {
  return enqueue(startHelper);
}

async function startHelper() {
  if (process.platform !== 'win32') {
    lastHookError = 'Keyboard blocking is only supported on Windows';
    emitStatus();
    return false;
  }

  if (active && appliedVersion === configVersion && helperProcess) return true;
  await stopHelper();

  const executable = getHelperPath();
  if (!fs.existsSync(executable)) {
    lastHookError = `Native keyboard hook helper not found: ${executable}`;
    emitStatus();
    return false;
  }

  const version = configVersion;
  const keysArg = Array.from(blockedKeys).join(',') || '-';
  const combosArg = encodeCombos();

  return new Promise(resolve => {
    let settled = false;
    let stdoutBuffer = '';
    let stderrBuffer = '';

    const child = spawn(executable, [String(process.pid), keysArg, combosArg], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    helperProcess = child;

    const finish = success => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(success);
    };

    const timeout = setTimeout(() => {
      lastHookError = 'Native keyboard hook helper did not become ready in time';
      if (helperProcess === child) helperProcess = null;
      child.kill();
      active = false;
      emitStatus();
      finish(false);
    }, START_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop();
      for (const line of lines) {
        if (line.startsWith('READY ')) {
          active = true;
          appliedVersion = version;
          lastHookError = null;
          emitStatus();
          finish(true);
        }
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => {
      stderrBuffer += chunk;
    });

    child.on('error', error => {
      lastHookError = error.message;
      active = false;
      if (helperProcess === child) helperProcess = null;
      emitStatus();
      finish(false);
    });

    child.on('exit', (code, signal) => {
      const wasCurrent = helperProcess === child;
      if (wasCurrent) helperProcess = null;
      if (wasCurrent || active) {
        active = false;
        appliedVersion = -1;
        if (!settled || (code !== 0 && signal == null)) {
          lastHookError = stderrBuffer.trim() || `Native keyboard hook helper exited (${code ?? signal})`;
        }
        emitStatus();
      }
      finish(false);
    });
  });
}

function uninstallHook() {
  return enqueue(stopHelper);
}

async function stopHelper() {
  const child = helperProcess;
  helperProcess = null;
  active = false;
  appliedVersion = -1;

  if (!child || child.exitCode != null || child.killed) {
    emitStatus();
    return true;
  }

  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(true);
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish();
    }, STOP_TIMEOUT_MS);
    child.once('exit', finish);
    child.kill();
    emitStatus();
  });
}

function getHookStatus() {
  return {
    active,
    blockedKeys: Array.from(blockedKeys),
    blockedCombos: [...blockedCombos],
    lastHookError,
    helperPid: helperProcess?.pid || null,
    needsRestart: active && appliedVersion !== configVersion
  };
}

module.exports = {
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
  onStatusChanged
};
