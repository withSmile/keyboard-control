const { app, BrowserWindow, ipcMain, screen, dialog, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const {
  installHook,
  uninstallHook,
  setBlockedKeys,
  setBlockedCombos,
  captureKeyInput,
  cancelKeyCapture,
  getHookStatus,
  onStatusChanged
} = require('./keyboardHook');
const processDetector = require('./processDetector');
const { GAME_PRESETS, getAllPresets, getPreset } = require('../shared/gamePresets');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');
const { getTklLayout, getNumpadLayout, getLayoutPresets } = require('../shared/keyboardLayout');

let mainWindow = null;
let tray = null;
let autoModeEnabled = false;
let globalModeEnabled = false;
let currentPresetId = null;
let inputDialogActive = false;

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
    blockedKeys: [0x5B, 0x5C],
    blockedCombos: [],
    autoMode: false,
    autoStart: false,
    globalMode: false,
    currentPreset: 'win_only',
    draftSourcePreset: null,
    userPresets: [],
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
  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = Math.min(1180, Math.floor(workWidth * 0.94));
  const windowHeight = Math.min(860, Math.floor(workHeight * 0.92));

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    resizable: true,
    minWidth: windowWidth,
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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('minimize', (event) => {
    const config = loadConfig();
    if (config.minimizeToTray !== false) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  createTray();
}

function createTray() {
  const iconPath = path.join(__dirname, '../../assets/app-icon.ico');
  if (!fs.existsSync(iconPath)) {
    tray = new Tray(path.join(__dirname, '../../assets/delta-force-icon.jpg'));
  } else {
    tray = new Tray(iconPath);
  }

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: '退出',
      click: () => {
        if (mainWindow) {
          mainWindow.destroy();
        }
        app.quit();
      }
    }
  ]);

  tray.setToolTip('哨兵助手');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

function setAutoStart(enable) {
  app.setLoginItemSettings({
    openAtLogin: enable,
    path: process.execPath
  });
}

function getUserPresets(config = loadConfig()) {
  return (config.userPresets || []).map(preset => ({
    ...preset,
    processNames: cleanProcessNames(preset.processNames),
    recommended: false,
    isUser: true
  }));
}

function getAllAvailablePresets(config = loadConfig()) {
  return [...getAllPresets(), ...getUserPresets(config)];
}

function getPresetById(presetId, config = loadConfig()) {
  return getPreset(presetId) || getUserPresets(config).find(preset => preset.id === presetId) || null;
}

function cleanPresetText(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength);
}

function cleanProcessNames(value) {
  const entries = Array.isArray(value) ? value : String(value || '').split(/[,，;；\n]+/);
  return [...new Set(entries
    .map(item => path.win32.basename(String(item).trim()).slice(0, 80))
    .filter(Boolean)
  )].slice(0, 10);
}

function normalizeBlockedCombos(value) {
  const seen = new Set();
  const combos = [];
  for (const item of Array.isArray(value) ? value : []) {
    const key = Number(item?.key);
    const modifiers = {
      ctrl: Boolean(item?.modifiers?.ctrl),
      alt: Boolean(item?.modifiers?.alt),
      shift: Boolean(item?.modifiers?.shift),
      win: Boolean(item?.modifiers?.win)
    };
    if (!Number.isInteger(key) || key < 1 || key > 255 || !Object.values(modifiers).some(Boolean)) continue;
    const signature = `${modifiers.ctrl}:${modifiers.alt}:${modifiers.shift}:${modifiers.win}:${key}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    const parts = Object.entries(modifiers).filter(([, enabled]) => enabled).map(([name]) =>
      name === 'win' ? 'Win' : name[0].toUpperCase() + name.slice(1)
    );
    parts.push(getKeyName(key));
    combos.push({ modifiers, key, name: parts.join(' + ') });
  }
  return combos;
}

function applyPreset(presetId) {
  const config = loadConfig();
  const preset = getPresetById(presetId, config);
  if (!preset) return false;

  currentPresetId = presetId;
  const keys = [...preset.blockedKeys];
  const combos = [...(preset.blockedCombos || [])];
  setBlockedKeys(keys);
  setBlockedCombos(combos);

  config.currentPreset = presetId;
  config.draftSourcePreset = null;
  config.blockedKeys = keys;
  config.blockedCombos = combos;
  saveConfig(config);

  return { keys, combos, preset };
}

function setupProcessDetector() {
  processDetector.onGameDetected(async (processName) => {
    console.log('检测到游戏进程:', processName);
    if (mainWindow) {
      mainWindow.webContents.send('game-detected', processName);
    }
    await updateHookState();
  });

  processDetector.onGameExited(async (processName) => {
    console.log('游戏进程退出:', processName);
    if (mainWindow) {
      mainWindow.webContents.send('game-exited', processName);
    }
    await updateHookState();
  });
}

function updateAutoModeTargets() {
  const config = loadConfig();
  let processNames = [];

  // Editing a preset creates a draft and clears currentPreset. Keep the
  // source preset's process targets so auto mode continues to follow the game.
  const targetPresetId = config.currentPreset || config.draftSourcePreset;
  if (targetPresetId) {
    const preset = getPresetById(targetPresetId, config);
    if (preset && Array.isArray(preset.processNames)) {
      processNames = [...preset.processNames];
    }
  }

  processDetector.setTargetProcesses(processNames);
  if (autoModeEnabled) {
    void processDetector.checkOnce();
  }
}

async function updateHookState() {
  const config = loadConfig();
  const keys = config.blockedKeys || [];
  const combos = config.blockedCombos || [];
  const hasBlocking = keys.length > 0 || combos.length > 0;
  const status = getHookStatus();

  let shouldBeActive = false;

  if (inputDialogActive) {
    shouldBeActive = false;
  } else if (globalModeEnabled) {
    shouldBeActive = hasBlocking;
    console.log('[updateHookState] 全局模式启用, hasBlocking:', hasBlocking);
  } else if (autoModeEnabled && processDetector.isGameRunning()) {
    shouldBeActive = hasBlocking;
    console.log('[updateHookState] 自动模式+游戏运行中, hasBlocking:', hasBlocking);
  }

  console.log('[updateHookState] shouldBeActive:', shouldBeActive, '当前active:', status.active);

  if (shouldBeActive && (!status.active || status.needsRestart)) {
    setBlockedKeys(keys);
    setBlockedCombos(combos);
    const result = await installHook();
    console.log('[updateHookState] 安装钩子结果:', result);
  } else if (!shouldBeActive && status.active) {
    await uninstallHook();
    console.log('[updateHookState] 卸载钩子');
  }

  if (mainWindow) {
    mainWindow.webContents.send('hook-status-changed', getHookStatus());
  }
}

app.whenReady().then(async () => {
  createWindow();
  setupProcessDetector();
  onStatusChanged(status => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('hook-status-changed', status);
    }
  });

  const config = loadConfig();
  autoModeEnabled = config.autoMode || false;
  globalModeEnabled = config.globalMode || false;
  let configMigrated = false;

  if (config.enabled && !autoModeEnabled && !globalModeEnabled) {
    config.globalMode = true;
    globalModeEnabled = true;
    configMigrated = true;
  }
  if (Object.prototype.hasOwnProperty.call(config, 'enabled')) {
    delete config.enabled;
    configMigrated = true;
  }

  if (autoModeEnabled && globalModeEnabled) {
    config.autoMode = false;
    autoModeEnabled = false;
    configMigrated = true;
  }

  const selectedPreset = getPresetById(config.currentPreset, config);
  const draftPreset = getPresetById(config.draftSourcePreset, config);
  if (!selectedPreset && !draftPreset) {
    const defaultPreset = getAllPresets()[0];
    config.currentPreset = defaultPreset.id;
    config.draftSourcePreset = null;
    config.blockedKeys = [...defaultPreset.blockedKeys];
    config.blockedCombos = [...(defaultPreset.blockedCombos || [])];
    configMigrated = true;
  } else {
    if (!selectedPreset && config.currentPreset) {
      config.currentPreset = null;
      configMigrated = true;
    }
    if (!draftPreset && config.draftSourcePreset) {
      config.draftSourcePreset = null;
      configMigrated = true;
    }
  }

  if (configMigrated) {
    saveConfig(config);
  }

  currentPresetId = config.currentPreset || null;
  const savedKeys = config.blockedKeys || [];
  const savedCombos = config.blockedCombos || [];

  if (config.autoStart) {
    setAutoStart(true);
  }

  updateAutoModeTargets();

  if (savedKeys.length > 0) {
    setBlockedKeys(savedKeys);
  }
  if (savedCombos.length > 0) {
    setBlockedCombos(savedCombos);
  }

  await updateHookState();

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
  cancelKeyCapture();
  void uninstallHook();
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

ipcMain.handle('capture-key-input', (event, kind) => {
  return captureKeyInput(kind);
});

ipcMain.handle('cancel-key-capture', () => {
  return cancelKeyCapture();
});

ipcMain.handle('set-input-dialog-active', async (event, active) => {
  inputDialogActive = Boolean(active);
  if (inputDialogActive) cancelKeyCapture();
  await updateHookState();
  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('get-config', () => {
  const config = loadConfig();
  return {
    blockedKeys: config.blockedKeys || [],
    blockedCombos: config.blockedCombos || [],
    autoMode: config.autoMode || false,
    autoStart: config.autoStart || false,
    globalMode: config.globalMode || false,
    currentPreset: config.currentPreset || null,
    draftSourcePreset: config.draftSourcePreset || null,
    minimizeToTray: config.minimizeToTray !== false,
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus()
  };
});

ipcMain.handle('get-all-presets', () => {
  return getAllAvailablePresets();
});

ipcMain.handle('export-config', async () => {
  try {
    const config = loadConfig();
    const exportData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      blockedKeys: config.blockedKeys || [],
      blockedCombos: config.blockedCombos || [],
      userPresets: (config.userPresets || []).map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        icon: p.icon,
        processNames: p.processNames,
        blockedKeys: p.blockedKeys,
        blockedCombos: p.blockedCombos || []
      })),
      settings: {
        autoStart: config.autoStart || false,
        minimizeToTray: config.minimizeToTray !== false
      }
    };

    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出配置',
      defaultPath: `哨兵助手配置_${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON 配置文件', extensions: ['json'] }]
    });

    if (result.canceled) return { success: false, canceled: true };

    fs.writeFileSync(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8');
    return { success: true, filePath: result.filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('import-config', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入配置',
      filters: [{ name: 'JSON 配置文件', extensions: ['json'] }],
      properties: ['openFile']
    });

    if (result.canceled) return { success: false, canceled: true };

    const filePath = result.filePaths[0];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(raw);

    if (!data || typeof data !== 'object') {
      return { success: false, error: '配置文件格式无效' };
    }

    const config = loadConfig();
    let imported = 0;

    if (Array.isArray(data.blockedKeys)) {
      config.blockedKeys = data.blockedKeys;
      imported++;
    }
    if (Array.isArray(data.blockedCombos)) {
      config.blockedCombos = data.blockedCombos;
      imported++;
    }
    if (Array.isArray(data.userPresets)) {
      config.userPresets = data.userPresets.map(p => ({
        id: p.id || `user_${crypto.randomUUID()}`,
        name: p.name || '未命名预设',
        description: p.description || '',
        icon: p.icon || '🎮',
        isUser: true,
        processNames: p.processNames || [],
        blockedKeys: p.blockedKeys || [],
        blockedCombos: p.blockedCombos || []
      }));
      imported++;
    }
    if (data.settings && typeof data.settings === 'object') {
      if (typeof data.settings.minimizeToTray === 'boolean') {
        config.minimizeToTray = data.settings.minimizeToTray;
      }
      imported++;
    }

    saveConfig(config);
    setBlockedKeys(config.blockedKeys || []);
    setBlockedCombos(config.blockedCombos || []);
    updateHookState();

    return { success: true, imported, config };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('create-user-preset', async (event, payload) => {
  const config = loadConfig();
  const name = cleanPresetText(payload?.name, 40);
  const description = cleanPresetText(payload?.description, 120);
  const processNames = cleanProcessNames(payload?.processNames);
  const useCurrentRules = Boolean(payload?.useCurrentRules);
  if (!name) return { success: false, error: '请输入预设名称' };
  const blockedKeys = useCurrentRules ? [...(config.blockedKeys || [])] : [];
  const blockedCombos = useCurrentRules ? [...(config.blockedCombos || [])] : [];

  const preset = {
    id: `user_${crypto.randomUUID()}`,
    name,
    icon: '◆',
    description: description || '用户自定义按键屏蔽配置',
    processNames,
    blockedKeys,
    blockedCombos,
    recommended: false,
    isUser: true
  };

  config.userPresets = [...(config.userPresets || []), preset];
  config.currentPreset = preset.id;
  config.draftSourcePreset = null;
  config.blockedKeys = blockedKeys;
  config.blockedCombos = blockedCombos;
  currentPresetId = preset.id;
  saveConfig(config);
  setBlockedKeys(blockedKeys);
  setBlockedCombos(blockedCombos);
  updateAutoModeTargets();
  await updateHookState();
  return { success: true, preset, keys: blockedKeys, combos: blockedCombos, presets: getAllAvailablePresets(config) };
});

ipcMain.handle('update-user-preset', (event, presetId, payload) => {
  const config = loadConfig();
  const presets = config.userPresets || [];
  const index = presets.findIndex(preset => preset.id === presetId);
  if (index < 0) return { success: false, error: '用户预设不存在' };

  const name = cleanPresetText(payload?.name, 40);
  const description = cleanPresetText(payload?.description, 120);
  const processNames = cleanProcessNames(payload?.processNames);
  if (!name) return { success: false, error: '请输入预设名称' };

  const updated = {
    ...presets[index],
    name,
    description: description || '用户自定义按键屏蔽配置',
    processNames
  };
  if (payload?.useCurrentRules) {
    updated.blockedKeys = [...(config.blockedKeys || [])];
    updated.blockedCombos = [...(config.blockedCombos || [])];
    config.currentPreset = presetId;
    config.draftSourcePreset = null;
    currentPresetId = presetId;
  }

  presets[index] = updated;
  config.userPresets = presets;
  saveConfig(config);
  if (config.currentPreset === presetId) {
    updateAutoModeTargets();
  }
  return { success: true, preset: { ...updated, isUser: true }, presets: getAllAvailablePresets(config) };
});

ipcMain.handle('delete-user-preset', async (event, presetId) => {
  const config = loadConfig();
  const presets = config.userPresets || [];
  const index = presets.findIndex(preset => preset.id === presetId);
  if (index < 0) return { success: false, error: '用户预设不存在' };

  presets.splice(index, 1);
  config.userPresets = presets;
  const deletedActiveConfiguration = config.currentPreset === presetId || config.draftSourcePreset === presetId;
  if (deletedActiveConfiguration) {
    const fallbackPreset = getPreset('win_only');
    config.currentPreset = fallbackPreset.id;
    config.draftSourcePreset = null;
    config.blockedKeys = [...fallbackPreset.blockedKeys];
    config.blockedCombos = [...(fallbackPreset.blockedCombos || [])];
    currentPresetId = fallbackPreset.id;
    setBlockedKeys(config.blockedKeys);
    setBlockedCombos(config.blockedCombos);
  }
  saveConfig(config);
  updateAutoModeTargets();
  await updateHookState();
  return {
    success: true,
    presets: getAllAvailablePresets(config),
    currentPreset: config.currentPreset || null,
    draftSourcePreset: config.draftSourcePreset || null,
    keys: config.blockedKeys || [],
    combos: config.blockedCombos || []
  };
});

ipcMain.handle('apply-preset', async (event, presetId) => {
  const result = applyPreset(presetId);
  if (!result) {
    return { success: false, error: '预设不存在' };
  }

  updateAutoModeTargets();
  await updateHookState();

  return {
    success: true,
    keys: result.keys,
    combos: result.combos || [],
    hookActive: getHookStatus().active,
    preset: result.preset
  };
});

ipcMain.handle('set-blocked-keys', async (event, keys, draftSourcePreset) => {
  const config = loadConfig();
  config.blockedKeys = keys;
  config.currentPreset = null;
  config.draftSourcePreset = getPresetById(draftSourcePreset, config) ? draftSourcePreset : null;
  saveConfig(config);
  setBlockedKeys(keys);
  currentPresetId = null;
  updateAutoModeTargets();

  await updateHookState();

  return { success: true, hookActive: getHookStatus().active };
});

ipcMain.handle('set-blocked-combos', async (event, combos, draftSourcePreset) => {
  const config = loadConfig();
  const normalizedCombos = normalizeBlockedCombos(combos);
  config.blockedCombos = normalizedCombos;
  config.currentPreset = null;
  config.draftSourcePreset = getPresetById(draftSourcePreset, config) ? draftSourcePreset : null;
  saveConfig(config);
  setBlockedCombos(normalizedCombos);
  currentPresetId = null;
  updateAutoModeTargets();

  await updateHookState();

  return { success: true, combos: normalizedCombos, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-auto-mode', async (event, enabled) => {
  const config = loadConfig();
  config.autoMode = enabled;
  autoModeEnabled = enabled;

  if (enabled) {
    config.globalMode = false;
    globalModeEnabled = false;
  }
  saveConfig(config);

  updateAutoModeTargets();

  if (enabled) {
    processDetector.startDetection();
    processDetector.checkOnce();
  } else {
    processDetector.stopDetection();
    await updateHookState();
  }

  return {
    success: true,
    autoMode: enabled,
    globalMode: globalModeEnabled,
    detectorStatus: processDetector.getCurrentStatus()
  };
});

ipcMain.handle('toggle-global-mode', async (event, enabled) => {
  const config = loadConfig();
  config.globalMode = enabled;
  globalModeEnabled = enabled;

  if (enabled) {
    config.autoMode = false;
    autoModeEnabled = false;
  }
  saveConfig(config);

  console.log('[全局模式] 切换为:', enabled);
  console.log('[全局模式] blockedKeys:', config.blockedKeys);
  console.log('[全局模式] blockedCombos:', config.blockedCombos);

  if (enabled) {
    processDetector.stopDetection();
  }

  await updateHookState();

  const status = getHookStatus();
  console.log('[全局模式] 切换后钩子状态:', status);

  return {
    success: true,
    globalMode: enabled,
    autoMode: autoModeEnabled,
    detectorStatus: processDetector.getCurrentStatus(),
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

ipcMain.handle('get-running-processes', async () => {
  try {
    const processes = await processDetector.getAllRunningProcesses();
    return { success: true, processes };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
