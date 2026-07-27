const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { installHook, uninstallHook, setBlockedKeys, setBlockedCombos, getHookStatus } = require('./keyboardHook');
const processDetector = require('./processDetector');
const { GAME_PRESETS, getAllPresets, getPreset } = require('../shared/gamePresets');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');
const { getTklLayout, getNumpadLayout, getLayoutPresets } = require('../shared/keyboardLayout');

let mainWindow = null;
let autoModeEnabled = false;
let globalModeEnabled = false;
let currentPresetId = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function loadConfig() {
  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (e) {
    console.error('加载配置失败:', e);
  }
  return {
    blockedKeys: [],
    blockedCombos: [],
    enabled: false,
    autoMode: false,
    autoStart: false,
    globalMode: false,
    currentPreset: null,
    minimizeToTray: true
  };
}

function saveConfig(config) {
  try {
    const configPath = getConfigPath();
    const dir = path.dirname(configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  } catch (e) {
    console.error('保存配置失败:', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 720,
    height: 780,
    resizable: true,
    minWidth: 560,
    minHeight: 560,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, '../../assets/delta-force-icon.jpg'),
    title: '哨兵助手'
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.webContents.openDevTools();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setAutoStart(enable) {
  app.setLoginItemSettings({
    openAtLogin: enable,
    path: process.execPath
  });
}

function applyPreset(presetId) {
  const preset = getPreset(presetId);
  if (!preset) return false;

  currentPresetId = presetId;
  const keys = [...preset.blockedKeys];
  const combos = [...(preset.blockedCombos || [])];
  setBlockedKeys(keys);
  setBlockedCombos(combos);

  const config = loadConfig();
  config.currentPreset = presetId;
  config.blockedKeys = keys;
  config.blockedCombos = combos;
  saveConfig(config);

  return { keys, combos, preset };
}

function setupProcessDetector() {
  processDetector.onGameDetected((processName) => {
    console.log('检测到游戏进程:', processName);
    if (mainWindow) {
      mainWindow.webContents.send('game-detected', processName);
    }
    updateHookState();
  });

  processDetector.onGameExited((processName) => {
    console.log('游戏进程退出:', processName);
    if (mainWindow) {
      mainWindow.webContents.send('game-exited', processName);
    }
    updateHookState();
  });
}

function updateAutoModeTargets() {
  const config = loadConfig();
  let processNames = [];

  if (config.currentPreset) {
    const preset = getPreset(config.currentPreset);
    if (preset && preset.processNames) {
      processNames = [...preset.processNames];
    }
  }

  processDetector.setTargetProcesses(processNames);
}

function updateHookState() {
  const config = loadConfig();
  const keys = config.blockedKeys || [];
  const combos = config.blockedCombos || [];
  const hasBlocking = keys.length > 0 || combos.length > 0;
  const status = getHookStatus();

  let shouldBeActive = false;

  if (globalModeEnabled) {
    shouldBeActive = hasBlocking;
    console.log('[updateHookState] 全局模式启用, hasBlocking:', hasBlocking);
  } else if (autoModeEnabled && processDetector.isGameRunning()) {
    shouldBeActive = hasBlocking;
    console.log('[updateHookState] 自动模式+游戏运行中, hasBlocking:', hasBlocking);
  } else if (config.enabled) {
    shouldBeActive = hasBlocking;
    console.log('[updateHookState] 手动激活, hasBlocking:', hasBlocking);
  }

  console.log('[updateHookState] shouldBeActive:', shouldBeActive, '当前active:', status.active);

  if (shouldBeActive && !status.active) {
    setBlockedKeys(keys);
    setBlockedCombos(combos);
    const result = installHook();
    console.log('[updateHookState] 安装钩子结果:', result);
  } else if (!shouldBeActive && status.active) {
    uninstallHook();
    console.log('[updateHookState] 卸载钩子');
  }

  if (mainWindow) {
    mainWindow.webContents.send('hook-status-changed', getHookStatus());
  }
}

app.whenReady().then(() => {
  createWindow();
  setupProcessDetector();

  const config = loadConfig();
  const savedKeys = config.blockedKeys || [];
  const savedCombos = config.blockedCombos || [];
  autoModeEnabled = config.autoMode || false;
  globalModeEnabled = config.globalMode || false;
  currentPresetId = config.currentPreset || null;

  if (config.autoStart) {
    setAutoStart(true);
  }

  if (currentPresetId) {
    const preset = getPreset(currentPresetId);
    if (preset && preset.processNames && preset.processNames.length > 0) {
      processDetector.setTargetProcesses(preset.processNames);
    }
  }

  if (savedKeys.length > 0) {
    setBlockedKeys(savedKeys);
  }
  if (savedCombos.length > 0) {
    setBlockedCombos(savedCombos);
  }

  updateHookState();

  if (autoModeEnabled) {
    processDetector.startDetection();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  uninstallHook();
  processDetector.stopDetection();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('get-all-keys', () => {
  return getAllKeys();
});

ipcMain.handle('get-categories', () => {
  return CATEGORIES;
});

ipcMain.handle('get-keyboard-layout', (event, type) => {
  if (type === 'numpad') {
    return getNumpadLayout();
  }
  return getTklLayout();
});

ipcMain.handle('get-layout-presets', () => {
  return getLayoutPresets();
});

ipcMain.handle('get-key-name', (event, vkCode) => {
  return getKeyName(vkCode);
});

ipcMain.handle('get-config', () => {
  const config = loadConfig();
  return {
    blockedKeys: config.blockedKeys || [],
    blockedCombos: config.blockedCombos || [],
    enabled: config.enabled || false,
    autoMode: config.autoMode || false,
    autoStart: config.autoStart || false,
    globalMode: config.globalMode || false,
    currentPreset: config.currentPreset || null,
    minimizeToTray: config.minimizeToTray !== false,
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus()
  };
});

ipcMain.handle('get-all-presets', () => {
  return getAllPresets();
});

ipcMain.handle('apply-preset', (event, presetId) => {
  const result = applyPreset(presetId);
  if (!result) {
    return { success: false, error: '预设不存在' };
  }

  updateAutoModeTargets();
  updateHookState();

  return {
    success: true,
    keys: result.keys,
    combos: result.combos || [],
    hookActive: getHookStatus().active,
    preset: result.preset
  };
});

ipcMain.handle('set-blocked-keys', (event, keys) => {
  const config = loadConfig();
  config.blockedKeys = keys;
  config.currentPreset = null;
  saveConfig(config);
  setBlockedKeys(keys);
  currentPresetId = null;

  updateHookState();

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('set-blocked-combos', (event, combos) => {
  const config = loadConfig();
  config.blockedCombos = combos;
  saveConfig(config);
  setBlockedCombos(combos);

  updateHookState();

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-enabled', (event, enabled) => {
  const config = loadConfig();
  config.enabled = enabled;
  saveConfig(config);

  updateHookState();

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-auto-mode', (event, enabled) => {
  const config = loadConfig();
  config.autoMode = enabled;
  autoModeEnabled = enabled;
  saveConfig(config);

  updateAutoModeTargets();

  if (enabled) {
    processDetector.startDetection();
    processDetector.checkOnce();
  } else {
    processDetector.stopDetection();
    updateHookState();
  }

  return {
    success: true,
    autoMode: enabled,
    detectorStatus: processDetector.getCurrentStatus()
  };
});

ipcMain.handle('toggle-global-mode', (event, enabled) => {
  const config = loadConfig();
  config.globalMode = enabled;
  globalModeEnabled = enabled;
  saveConfig(config);

  console.log('[全局模式] 切换为:', enabled);
  console.log('[全局模式] blockedKeys:', config.blockedKeys);
  console.log('[全局模式] blockedCombos:', config.blockedCombos);

  updateHookState();

  const status = getHookStatus();
  console.log('[全局模式] 切换后钩子状态:', status);

  return {
    success: true,
    globalMode: enabled,
    hookActive: status.active
  };
});

ipcMain.handle('toggle-auto-start', (event, enabled) => {
  const config = loadConfig();
  config.autoStart = enabled;
  saveConfig(config);
  setAutoStart(enabled);
  return { success: true, autoStart: enabled };
});

ipcMain.handle('get-hook-status', () => {
  return getHookStatus();
});

ipcMain.handle('get-detector-status', () => {
  return processDetector.getCurrentStatus();
});

ipcMain.handle('check-game-running', async () => {
  return await processDetector.checkOnce();
});
