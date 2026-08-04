const { execFile } = require('child_process');

const TASK_NAME = 'SentinelAssistant_AutoStart';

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
  isAutoStartEnabled,
  enableAutoStart,
  disableAutoStart
};
