const { execFile } = require('child_process');

let isDetecting = false;
let detectInterval = null;
let currentGameProcess = null;
let onGameDetectedCallback = null;
let onGameExitedCallback = null;
let targetProcesses = [];
let checkIntervalMs = 3000;

function setTargetProcesses(processNames) {
  targetProcesses = [...new Set(processNames.map(name => String(name).toLowerCase()))];
  if (currentGameProcess && !targetProcesses.includes(currentGameProcess)) {
    const exitedProcess = currentGameProcess;
    currentGameProcess = null;
    if (onGameExitedCallback) onGameExitedCallback(exitedProcess);
  }
}

function setCheckInterval(intervalMs) {
  checkIntervalMs = intervalMs;
}

function onGameDetected(callback) {
  onGameDetectedCallback = callback;
}

function onGameExited(callback) {
  onGameExitedCallback = callback;
}

function getAllRunningProcesses() {
  return new Promise((resolve, reject) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }

      const processSet = new Set(parseTasklistOutput(stdout));

      resolve(Array.from(processSet).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
    });
  });
}

function checkProcesses() {
  return new Promise((resolve, reject) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }

      const foundProcess = findMatchingProcess(targetProcesses, parseTasklistOutput(stdout));

      resolve(foundProcess || null);
    });
  });
}

function parseTasklistOutput(stdout) {
  return String(stdout || '').split(/\r?\n/)
    .map(line => line.match(/^"([^"]+)"/u)?.[1] || null)
    .filter(name => name && name.toLowerCase().endsWith('.exe'));
}

function findMatchingProcess(targets, runningProcesses) {
  const running = new Set(runningProcesses.map(name => String(name).toLowerCase()));
  return targets.find(target => running.has(String(target).toLowerCase())) || null;
}

async function checkOnce() {
  try {
    const foundProcess = await checkProcesses();

    if (foundProcess && !currentGameProcess) {
      currentGameProcess = foundProcess;
      if (onGameDetectedCallback) {
        onGameDetectedCallback(foundProcess);
      }
    } else if (!foundProcess && currentGameProcess) {
      const exitedProcess = currentGameProcess;
      currentGameProcess = null;
      if (onGameExitedCallback) {
        onGameExitedCallback(exitedProcess);
      }
    }

    return { running: !!foundProcess, process: foundProcess };
  } catch (e) {
    console.error('检测进程失败:', e);
    return { running: false, process: null, error: e.message };
  }
}

function startDetection() {
  if (isDetecting) return;

  isDetecting = true;
  checkOnce();
  detectInterval = setInterval(() => {
    checkOnce();
  }, checkIntervalMs);
}

function stopDetection() {
  if (!isDetecting) return;

  isDetecting = false;
  if (detectInterval) {
    clearInterval(detectInterval);
    detectInterval = null;
  }
  currentGameProcess = null;
}

function getCurrentStatus() {
  return {
    detecting: isDetecting,
    currentProcess: currentGameProcess,
    targetProcesses: [...targetProcesses]
  };
}

function isGameRunning() {
  return !!currentGameProcess;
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
  parseTasklistOutput,
  findMatchingProcess
};
