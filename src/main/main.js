const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { installHook, uninstallHook, setBlockedKeys, getHookStatus } = require('./keyboardHook');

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
    enabled: false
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

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 680,
    height: 720,
    resizable: true,
    minWidth: 500,
    minHeight: 500,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, '../renderer/assets/icon.png'),
    title: '游戏键盘防误触'
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  const config = loadConfig();
  const savedKeys = config.blockedKeys || [];
  const enabled = config.enabled || false;

  if (savedKeys.length > 0) {
    setBlockedKeys(savedKeys);
  }

  if (enabled && savedKeys.length > 0) {
    installHook();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  uninstallHook();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('get-config', () => {
  const config = loadConfig();
  return {
    blockedKeys: config.blockedKeys || [],
    enabled: config.enabled || false,
    hookActive: getHookStatus().active
  };
});

ipcMain.handle('set-blocked-keys', (event, keys) => {
  const config = loadConfig();
  config.blockedKeys = keys;
  saveConfig(config);
  setBlockedKeys(keys);

  const status = getHookStatus();
  if (status.active && keys.length === 0) {
    uninstallHook();
  } else if (!status.active && keys.length > 0 && (config.enabled || false)) {
    installHook();
  }

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-enabled', (event, enabled) => {
  const config = loadConfig();
  config.enabled = enabled;
  saveConfig(config);
  const blockedKeys = config.blockedKeys || [];

  if (enabled && blockedKeys.length > 0) {
    const result = installHook();
    return { success: result, hookActive: getHookStatus().active };
  } else {
    uninstallHook();
    return { success: true, hookActive: false };
  }
});

ipcMain.handle('get-hook-status', () => {
  return getHookStatus();
});
