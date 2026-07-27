const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { installHook, uninstallHook, setBlockedKeys, setBlockedCombos, getHookStatus } = require('./keyboardHook');
const processDetector = require('./processDetector');
const { GAME_PRESETS, getAllPresets, getPreset } = require('../shared/gamePresets');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');

let mainWindow = null;
let autoModeEnabled = false;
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
    title: '战术按键屏蔽系统'
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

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
    if (autoModeEnabled) {
      const config = loadConfig();
      const keys = config.blockedKeys || [];
      const combos = config.blockedCombos || [];
      if ((keys.length > 0 || combos.length > 0) && !getHookStatus().active) {
        setBlockedKeys(keys);
        setBlockedCombos(combos);
        installHook();
        if (mainWindow) {
          mainWindow.webContents.send('game-detected', processName);
          mainWindow.webContents.send('hook-status-changed', getHookStatus());
        }
      }
    }
  });

  processDetector.onGameExited((processName) => {
    console.log('游戏进程退出:', processName);
    if (autoModeEnabled) {
      uninstallHook();
      if (mainWindow) {
        mainWindow.webContents.send('game-exited', processName);
        mainWindow.webContents.send('hook-status-changed', getHookStatus());
      }
    }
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

app.whenReady().then(() => {
  createWindow();
  setupProcessDetector();

  const config = loadConfig();
  const savedKeys = config.blockedKeys || [];
  const savedCombos = config.blockedCombos || [];
  const enabled = config.enabled || false;
  autoModeEnabled = config.autoMode || false;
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

  if (enabled && (savedKeys.length > 0 || savedCombos.length > 0)) {
    installHook();
  }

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

  const config = loadConfig();
  const enabled = config.enabled || false;
  const hasKeys = result.keys.length > 0 || (result.combos && result.combos.length > 0);

  if (enabled && hasKeys && !getHookStatus().active) {
    installHook();
  } else if ((!enabled || !hasKeys) && getHookStatus().active) {
    uninstallHook();
  }

  updateAutoModeTargets();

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

  const status = getHookStatus();
  const combos = config.blockedCombos || [];
  const hasBlocking = keys.length > 0 || combos.length > 0;
  if (status.active && !hasBlocking) {
    uninstallHook();
  } else if (!status.active && hasBlocking && (config.enabled || false)) {
    installHook();
  }

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('set-blocked-combos', (event, combos) => {
  const config = loadConfig();
  config.blockedCombos = combos;
  saveConfig(config);
  setBlockedCombos(combos);

  const status = getHookStatus();
  const keys = config.blockedKeys || [];
  const hasBlocking = keys.length > 0 || combos.length > 0;
  if (status.active && !hasBlocking) {
    uninstallHook();
  } else if (!status.active && hasBlocking && (config.enabled || false)) {
    installHook();
  }

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-enabled', (event, enabled) => {
  const config = loadConfig();
  config.enabled = enabled;
  saveConfig(config);
  const blockedKeys = config.blockedKeys || [];
  const blockedCombos = config.blockedCombos || [];

  if (enabled && (blockedKeys.length > 0 || blockedCombos.length > 0)) {
    setBlockedKeys(blockedKeys);
    setBlockedCombos(blockedCombos);
    const result = installHook();
    return { success: result, hookActive: getHookStatus().active };
  } else {
    uninstallHook();
    return { success: true, hookActive: false };
  }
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
  }

  return {
    success: true,
    autoMode: enabled,
    detectorStatus: processDetector.getCurrentStatus()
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
