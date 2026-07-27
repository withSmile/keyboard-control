const { contextBridge, ipcRenderer } = require('electron');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  setBlockedKeys: (keys) => ipcRenderer.invoke('set-blocked-keys', keys),
  toggleEnabled: (enabled) => ipcRenderer.invoke('toggle-enabled', enabled),
  getHookStatus: () => ipcRenderer.invoke('get-hook-status'),
  getAllKeys: () => getAllKeys(),
  getCategories: () => CATEGORIES,
  getKeyName: (vkCode) => getKeyName(vkCode)
});
