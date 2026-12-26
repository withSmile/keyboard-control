const { execFile } = require('child_process');

let isDetecting = false;
let detectInterval = null;
let currentGameProcess = null;
let onGameDetectedCallback = null;
let onGameExitedCallback = null;
let targetProcesses = [];
let checkIntervalMs = 3000;
let detectionGeneration = 0;
let activeCheck = null;
let lastError = null;

function normalizeProcessName(value) {
  return String(value || '').trim().toLowerCase();
}

function setTargetProcesses(processNames) {
  targetProcesses = [...new Set((processNames || []).map(normalizeProcessName).filter(Boolean))];
  if (currentGameProcess && !targetProcesses.includes(currentGameProcess)) {
    const exitedProcess = currentGameProcess;
    currentGameProcess = null;
    notify(onGameExitedCallback, exitedProcess);
  }
}

function setCheckInterval(intervalMs) {
  checkIntervalMs = Math.max(1000, Number(intervalMs) || 3000);
}

function onGameDetected(callback) {
  onGameDetectedCallback = callback;
}

function onGameExited(callback) {
  onGameExitedCallback = callback;
}

function notify(callback, processName) {
  if (!callback) return;
  Promise.resolve(callback(processName)).catch(error => {
    console.error('处理游戏进程状态失败:', error);
  });
}

function queryTaskList() {
  return new Promise((resolve, reject) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        error.details = String(stderr || stdout || '').trim();
        reject(error);
        return;
      }
      resolve(String(stdout || ''));
    });
  });
}

function parseTaskList(output) {
  const processes = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const match = line.match(/^"((?:[^"]|"")+)"/);
    if (!match) continue;
    const name = match[1].replaceAll('""', '"');
    if (name.toLowerCase().endsWith('.exe')) processes.push(name);
  }
  return processes;
}

const SYSTEM_PROCESS_EXCLUSIONS = new Set([
  'svchost.exe',
  'csrss.exe',
  'smss.exe',
  'wininit.exe',
  'winlogon.exe',
  'services.exe',
  'lsass.exe',
  'dwm.exe',
  'conhost.exe',
  'fontdrvhost.exe',
  'taskhostw.exe',
  'tasklist.exe',
  'runtimebroker.exe',
  'searchhost.exe',
  'searchapp.exe',
  'searchindexer.exe',
  'sihost.exe',
  'ctfmon.exe',
  'shellexperiencehost.exe',
  'startmenuexperiencehost.exe',
  'applicationframehost.exe',
  'explorer.exe',
  'dllhost.exe',
  'wmiprvse.exe',
  'audiodg.exe',
  'spoolsv.exe',
  'systemsettings.exe',
  'textinputhost.exe',
  'widgetservice.exe',
  'widgets.exe',
  'smartscreen.exe',
  'securityhealthservice.exe',
  'securityhealthsystray.exe',
  'msmpeng.exe',
  'nissrv.exe',
  'aggregatorhost.exe',
  'memory compression',
  'keyboardhookhost.exe',
  'electron.exe',
  '哨兵.exe',
  '键控.exe'
]);

/**
 * 过滤掉常见 Windows 系统后台进程与自身进程，返回适合绑定为游戏目标的进程列表
 */
function filterSelectableProcesses(processes) {
  const unique = new Map();
  for (const item of processes || []) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const normalized = normalizeProcessName(clean);
    if (!normalized.endsWith('.exe')) continue;
    if (SYSTEM_PROCESS_EXCLUSIONS.has(normalized)) continue;
    if (!unique.has(normalized)) unique.set(normalized, clean);
  }
  return [...unique.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

async function getAllRunningProcesses() {
  const processes = parseTaskList(await queryTaskList());
  return [...new Set(processes)].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

function findMatchingProcess(runningProcesses, targets = targetProcesses) {
  const runningSet = new Set((runningProcesses || []).map(normalizeProcessName));
  return (targets || []).map(normalizeProcessName).find(target => runningSet.has(target)) || null;
}

async function performCheck(generation) {
  try {
    if (!isDetecting || generation !== detectionGeneration) return getCurrentStatus();
    if (targetProcesses.length === 0) {
      lastError = null;
      if (currentGameProcess) {
        const exitedProcess = currentGameProcess;
        currentGameProcess = null;
        notify(onGameExitedCallback, exitedProcess);
      }
      return { ...getCurrentStatus(), running: false, process: null };
    }
    const foundProcess = findMatchingProcess(parseTaskList(await queryTaskList()));
    if (!isDetecting || generation !== detectionGeneration) return getCurrentStatus();
    lastError = null;

    if (foundProcess !== currentGameProcess) {
      const exitedProcess = currentGameProcess;
      currentGameProcess = foundProcess;
      if (exitedProcess) notify(onGameExitedCallback, exitedProcess);
      if (foundProcess) notify(onGameDetectedCallback, foundProcess);
    }
    return { ...getCurrentStatus(), running: Boolean(foundProcess), process: foundProcess };
  } catch (error) {
    lastError = error.message;
    if (isDetecting && generation === detectionGeneration && currentGameProcess) {
      const exitedProcess = currentGameProcess;
      currentGameProcess = null;
      notify(onGameExitedCallback, exitedProcess);
    }
    console.error('检测游戏进程失败:', error);
    return { ...getCurrentStatus(), running: false, process: null, error: error.message };
  }
}

function checkOnce() {
  const generation = detectionGeneration;
  if (activeCheck?.generation === generation) return activeCheck.promise;

  const check = { generation };
  check.promise = performCheck(generation).finally(() => {
    if (activeCheck === check) activeCheck = null;
  });
  activeCheck = check;
  return check.promise;
}

async function startDetection() {
  if (!isDetecting) {
    isDetecting = true;
    detectionGeneration += 1;
    detectInterval = setInterval(() => void checkOnce(), checkIntervalMs);
  }
  return checkOnce();
}

function stopDetection() {
  isDetecting = false;
  detectionGeneration += 1;
  if (detectInterval) clearInterval(detectInterval);
  detectInterval = null;
  currentGameProcess = null;
  lastError = null;
}

function getCurrentStatus() {
  return {
    detecting: isDetecting,
    currentProcess: currentGameProcess,
    targetProcesses: [...targetProcesses],
    lastError
  };
}

function isGameRunning() {
  return isDetecting && Boolean(currentGameProcess);
}

module.exports = {
  setTargetProcesses,
  setCheckInterval,
  onGameDetected,
  onGameExited,
  checkOnce,
  startDetection,
  stopDetection,
  getCurrentStatus,
  isGameRunning,
  getAllRunningProcesses,
  filterSelectableProcesses,
  parseTaskList,
  findMatchingProcess
};
