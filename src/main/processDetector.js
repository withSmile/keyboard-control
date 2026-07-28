const { exec } = require('child_process');

let isDetecting = false;
let detectInterval = null;
let currentGameProcess = null;
let onGameDetectedCallback = null;
let onGameExitedCallback = null;
let targetProcesses = [];
let checkIntervalMs = 3000;

function setTargetProcesses(processNames) {
  targetProcesses = processNames.map(name => name.toLowerCase());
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
    exec('tasklist /FO CSV /NH', { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }

      const processSet = new Set();
      stdout.split('\n').forEach(line => {
        const match = line.match(/"([^"]+)"/);
        if (match) {
          const name = match[1];
          if (name.toLowerCase().endsWith('.exe')) {
            processSet.add(name);
          }
        }
      });

      resolve(Array.from(processSet).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
    });
  });
}

function checkProcesses() {
  return new Promise((resolve, reject) => {
    exec('tasklist /FO CSV /NH', { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }

      const runningProcesses = stdout.split('\n')
        .map(line => {
          const match = line.match(/"([^"]+)"/);
          return match ? match[1].toLowerCase() : null;
        })
        .filter(Boolean);

      // Games may append a launcher, anti-cheat, or build suffix to the
      // configured executable name. Treat a matching executable prefix as
      // the same target so entering fullscreen does not disable the hook.
      const foundProcess = targetProcesses.find(target =>
        runningProcesses.some(running =>
          running === target || running.startsWith(target.replace(/\.exe$/, ''))
        )
      );

      resolve(foundProcess || null);
    });
  });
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
  getAllRunningProcesses
};
