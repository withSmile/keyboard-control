console.log('Preload脚本开始加载...');

try {
  const { contextBridge, ipcRenderer } = require('electron');

  console.log('Preload模块加载完成');

  contextBridge.exposeInMainWorld('electronAPI', {
    getConfig: () => ipcRenderer.invoke('get-config'),
    setBlockedKeys: (keys) => ipcRenderer.invoke('set-blocked-keys', keys),
    setBlockedCombos: (combos) => ipcRenderer.invoke('set-blocked-combos', combos),
    toggleEnabled: (enabled) => ipcRenderer.invoke('toggle-enabled', enabled),
    getHookStatus: () => ipcRenderer.invoke('get-hook-status'),
    getAllKeys: () => ipcRenderer.invoke('get-all-keys'),
    getCategories: () => ipcRenderer.invoke('get-categories'),
    getKeyName: (vkCode) => ipcRenderer.invoke('get-key-name', vkCode),

    getAllPresets: () => ipcRenderer.invoke('get-all-presets'),
    applyPreset: (presetId) => ipcRenderer.invoke('apply-preset', presetId),
    toggleAutoMode: (enabled) => ipcRenderer.invoke('toggle-auto-mode', enabled),
    toggleAutoStart: (enabled) => ipcRenderer.invoke('toggle-auto-start', enabled),
    getDetectorStatus: () => ipcRenderer.invoke('get-detector-status'),
    checkGameRunning: () => ipcRenderer.invoke('check-game-running'),

    onGameDetected: (callback) => {
      ipcRenderer.on('game-detected', (event, processName) => callback(processName));
    },
    onGameExited: (callback) => {
      ipcRenderer.on('game-exited', (event, processName) => callback(processName));
    },
    onHookStatusChanged: (callback) => {
      ipcRenderer.on('hook-status-changed', (event, status) => callback(status));
    }
  });

  console.log('electronAPI已暴露到window');
} catch (error) {
  console.error('Preload加载失败:', error);
}
