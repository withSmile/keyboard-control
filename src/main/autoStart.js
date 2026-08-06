const { execFile } = require('child_process');

const TASK_NAME = 'SentinelAssistant_AutoStart';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const LEGACY_RUN_VALUES = ['electron.app.Electron', 'SentinelAssistant'];

function runSchtasks(args) {
  return new Promise((resolve, reject) => {
    execFile('schtasks.exe', args, { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        error.details = String(stderr || stdout || '').trim();
        reject(error);
        return;
      }
      resolve(String(stdout || '').trim());
    });
  });
}

function runReg(args) {
  return new Promise((resolve, reject) => {
    execFile('reg.exe', args, { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        error.details = String(stderr || stdout || '').trim();
        reject(error);
        return;
      }
      resolve(String(stdout || '').trim());
    });
  });
}

function shouldRemoveLegacyRunValue(name, command) {
  const normalized = String(command || '').toLowerCase();
  if (name === 'SentinelAssistant') {
    return normalized.includes('sentinelassistant') || normalized.includes('哨兵助手.exe');
  }
  if (name === 'electron.app.Electron') {
    return normalized.includes('\\keyboard-control\\') || normalized.includes('\\trae_key\\');
  }
  return false;
}

async function removeLegacyRunRegistrations() {
  const removed = [];
  for (const name of LEGACY_RUN_VALUES) {
    let command;
    try {
      command = await runReg(['query', RUN_KEY, '/v', name]);
    } catch {
      continue;
    }
    if (!shouldRemoveLegacyRunValue(name, command)) continue;
    await runReg(['delete', RUN_KEY, '/v', name, '/f']);
    removed.push(name);
  }
  return removed;
}

function getLaunchPath() {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

async function isAutoStartEnabled() {
  try {
    await runSchtasks(['/Query', '/TN', TASK_NAME]);
    return true;
  } catch {
    return false;
  }
}

async function enableAutoStart() {
  const launchPath = getLaunchPath();
  if (!launchPath || launchPath.includes('"')) {
    throw new Error('无法确定安全的程序启动路径');
  }

  const taskCommand = `"${launchPath}" --startup`;
  await runSchtasks([
    '/Create',
    '/TN', TASK_NAME,
    '/TR', taskCommand,
    '/SC', 'ONLOGON',
    '/RL', 'HIGHEST',
    '/IT',
    '/DELAY', '0000:10',
    '/F'
  ]);

  if (!await isAutoStartEnabled()) {
    throw new Error('任务计划创建后未能通过系统校验');
  }
  return true;
}

async function disableAutoStart() {
  if (!await isAutoStartEnabled()) return false;
  await runSchtasks(['/Delete', '/TN', TASK_NAME, '/F']);
  return false;
}

module.exports = {
  TASK_NAME,
  getLaunchPath,
  shouldRemoveLegacyRunValue,
  removeLegacyRunRegistrations,
  isAutoStartEnabled,
  enableAutoStart,
  disableAutoStart
};
