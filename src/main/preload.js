const { contextBridge, ipcRenderer } = require('electron');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  setBlockedKeys: (keys) => ipcRenderer.invoke('set-blocked-keys', keys),
  toggleEnabled: (enabled) => ipcRenderer.invoke('toggle-enabled', enabled),
  getHookStatus: () => ipcRenderer.invoke('get-hook-status'),
  getAllKeys: () => getAllKeys(),
  getCategories: () => CATEGORIES,
  getKeyName: (vkCode) => getKeyName(vkCode),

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
