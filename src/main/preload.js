console.log('Preload脚本开始加载...');

try {
  const { contextBridge, ipcRenderer } = require('electron');

  console.log('Preload模块加载完成');

  contextBridge.exposeInMainWorld('electronAPI', {
    getConfig: () => ipcRenderer.invoke('get-config'),
    getAppInfo: () => ipcRenderer.invoke('get-app-info'),
    getRunningProcesses: () => ipcRenderer.invoke('get-running-processes'),
    setCloseToTray: (enabled) => ipcRenderer.invoke('set-close-to-tray', enabled),
    setDeltaToolsEnabled: (enabled) => ipcRenderer.invoke('set-delta-tools-enabled', enabled),
    setOverlayShowStatus: (enabled) => ipcRenderer.invoke('set-overlay-show-status', enabled),
    setFavoriteGunCodes: (ids) => ipcRenderer.invoke('set-favorite-gun-codes', ids),
    onStateSynced: (callback) => {
      ipcRenderer.on('state-synced', (event, snapshot) => callback(snapshot));
    },
    setBlockedKeys: (keys, draftSourcePreset) => ipcRenderer.invoke('set-blocked-keys', keys, draftSourcePreset),
    setBlockedCombos: (combos, draftSourcePreset) => ipcRenderer.invoke('set-blocked-combos', combos, draftSourcePreset),
    getHookStatus: () => ipcRenderer.invoke('get-hook-status'),
    getAllKeys: () => ipcRenderer.invoke('get-all-keys'),
    getCategories: () => ipcRenderer.invoke('get-categories'),
    getKeyboardLayout: (type) => ipcRenderer.invoke('get-keyboard-layout', type),
    getLayoutPresets: () => ipcRenderer.invoke('get-layout-presets'),
    getKeyName: (vkCode) => ipcRenderer.invoke('get-key-name', vkCode),
    captureKeyInput: (kind) => ipcRenderer.invoke('capture-key-input', kind),
    cancelKeyCapture: () => ipcRenderer.invoke('cancel-key-capture'),
    setInputDialogActive: (active) => ipcRenderer.invoke('set-input-dialog-active', active),

    getAllPresets: () => ipcRenderer.invoke('get-all-presets'),
    applyPreset: (presetId) => ipcRenderer.invoke('apply-preset', presetId),
    createUserPreset: (payload) => ipcRenderer.invoke('create-user-preset', payload),
    updateUserPreset: (presetId, payload) => ipcRenderer.invoke('update-user-preset', presetId, payload),
    deleteUserPreset: (presetId) => ipcRenderer.invoke('delete-user-preset', presetId),
    toggleAutoMode: (enabled) => ipcRenderer.invoke('toggle-auto-mode', enabled),
    toggleAutoStart: (enabled) => ipcRenderer.invoke('toggle-auto-start', enabled),
    setOverlayEnabled: (enabled) => ipcRenderer.invoke('set-overlay-enabled', enabled),
    setOverlayAlwaysOnTop: (enabled) => ipcRenderer.invoke('set-overlay-always-on-top', enabled),
    startOverlayPositioning: () => ipcRenderer.invoke('start-overlay-positioning'),
    setOverlayPosition: (position) => ipcRenderer.invoke('set-overlay-position', position),
    setOverlayAppearance: (appearance) => ipcRenderer.invoke('set-overlay-appearance', appearance),
    setOverlayContentMode: (mode) => ipcRenderer.invoke('set-overlay-content-mode', mode),
    finishOverlayPositioning: () => ipcRenderer.invoke('finish-overlay-positioning'),
    onOverlayEditMode: (callback) => ipcRenderer.on('overlay-edit-mode', (event, enabled) => callback(enabled)),
    onDailyPasswords: (callback) => ipcRenderer.on('daily-passwords', (event, data) => callback(data)),
    onOverlayAppearance: (callback) => ipcRenderer.on('overlay-appearance', (event, data) => callback(data)),
    onOverlayContext: (callback) => ipcRenderer.on('overlay-context', (event, data) => callback(data)),
    toggleGlobalMode: (enabled) => ipcRenderer.invoke('toggle-global-mode', enabled),
    getDetectorStatus: () => ipcRenderer.invoke('get-detector-status'),
    exportConfig: () => ipcRenderer.invoke('export-config'),
    importConfig: () => ipcRenderer.invoke('import-config'),
    onHookStatusChanged: (callback) => {
      ipcRenderer.on('hook-status-changed', (event, status) => callback(status));
    },
    onGameDetected: (callback) => {
      ipcRenderer.on('game-detected', (event, processName) => callback(processName));
    },
    onGameExited: (callback) => {
      ipcRenderer.on('game-exited', (event, processName) => callback(processName));
    },

    // ===== 改枪码模块 API =====
    getAllGunCodes: () => ipcRenderer.invoke('get-all-gun-codes'),
    getGunCodeCategories: () => ipcRenderer.invoke('get-gun-code-categories'),
    getGunCodesByCategory: (categoryId) => ipcRenderer.invoke('get-gun-codes-by-category', categoryId),
    getGunCodesByWeapon: (weaponName) => ipcRenderer.invoke('get-gun-codes-by-weapon', weaponName),
    getGunCodesByStreamer: (streamerName) => ipcRenderer.invoke('get-gun-codes-by-streamer', streamerName),
    searchGunCodes: (keyword) => ipcRenderer.invoke('search-gun-codes', keyword),
    getWeaponList: () => ipcRenderer.invoke('get-weapon-list'),
    getStreamerList: () => ipcRenderer.invoke('get-streamer-list'),
    getPlatformNames: () => ipcRenderer.invoke('get-platform-names'),

    // ===== 外链跳转：统一用系统默认浏览器打开（绝不在 Electron 主窗口/悬浮窗内导航） =====
    openExternalLink: (url) => ipcRenderer.invoke('open-external-link', url)
  });

  console.log('electronAPI已暴露到window');
} catch (error) {
  console.error('Preload加载失败:', error);
}
