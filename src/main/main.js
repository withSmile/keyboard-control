const { app, BrowserWindow, ipcMain, screen, dialog, Tray, Menu, shell } = require('electron');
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
const autoStart = require('./autoStart');
const { isStartupInvocation } = require('./launchMode');
const { normalizeInterceptionMode, shouldActivateHook } = require('./interceptionMode');
const { GAME_PRESETS, getAllPresets, getPreset } = require('../shared/gamePresets');
const { getAllKeys, CATEGORIES, getKeyName } = require('../shared/keyCodes');
const { getTklLayout, getNumpadLayout, getLayoutPresets } = require('../shared/keyboardLayout');
const {
  GUN_BUILD_CODES,
  WEAPON_CATEGORIES,
  PLATFORM_NAMES,
  getAllGunCodes,
  getGunCodesByCategory,
  getGunCodesByWeapon,
  getGunCodesByStreamer,
  searchGunCodes,
  getWeaponList,
  getStreamerList
} = require('../shared/gunBuildCodes');

let mainWindow = null;
let overlayWindow = null;
let tray = null;
let autoModeEnabled = false;
let globalModeEnabled = false;
let currentPresetId = null;
let inputDialogActive = false;
let passwordRefreshTimer = null;
let overlayEditMode = false;
let isQuitting = false;
let hookStateUpdateQueue = Promise.resolve();
const isStartupLaunch = isStartupInvocation(process.argv);
const hasSingleInstanceLock = app.requestSingleInstanceLock({ startup: isStartupLaunch });

app.on('before-quit', () => {
  isQuitting = true;
});

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory, additionalData) => {
    if (additionalData?.startup || isStartupInvocation(commandLine)) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

const PASSWORD_SOURCES = [
  'https://huodong2.4399.com/gameboxtools/sjzmrmm/api/password.php'
];
const PASSWORD_MAPS = ['零号大坝', '长弓溪谷', '巴克什', '航天基地', '潮汐监狱', 'AZ3'];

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
    interceptionMode: 'off',
    autoMode: false,
    autoStart: false,
    globalMode: false,
    currentPreset: 'win_only',
    draftSourcePreset: null,
    userPresets: [],
    minimizeToTray: true,
    closeToTray: true,
    deltaToolsEnabled: true,
    overlayEnabled: true,
    overlayAlwaysOnTop: true,
    overlayShowStatus: true,
    overlayPosition: null,
    overlayAppearance: { lightness: 27, opacity: 78 },
    overlayContentMode: 'auto',
    favoriteGunCodes: []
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
    writeGameBarWidgetState(config);
  } catch (e) {
    console.error('保存配置失败:', e);
  }
}

function findGameBarWidgetStatePath() {
  const packagesDir = path.join(process.env.LOCALAPPDATA || '', 'Packages');
  if (!packagesDir || !fs.existsSync(packagesDir)) return null;

  try {
    const packageDir = fs.readdirSync(packagesDir, { withFileTypes: true })
      .find(entry => entry.isDirectory() && entry.name.startsWith('KeyboardControl.GameBarWidget_'));
    if (!packageDir) return null;
    return path.join(packagesDir, packageDir.name, 'LocalState', 'widget-state.json');
  } catch (error) {
    console.warn('查找 Game Bar Widget 数据目录失败:', error.message);
    return null;
  }
}

function writeGameBarWidgetState(config = loadConfig()) {
  const statePath = findGameBarWidgetStatePath();
  if (!statePath) return false;

  try {
    const state = {
      version: 1,
      updatedAt: Date.now(),
      context: getOverlayContext(config),
      appearance: normalizeOverlayAppearance(config.overlayAppearance),
      dailyPasswords: config.dailyPasswords || null
    };
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    const temporaryPath = `${statePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(state), 'utf-8');
    fs.renameSync(temporaryPath, statePath);
    return true;
  } catch (error) {
    console.warn('同步 Game Bar Widget 状态失败:', error.message);
    return false;
  }
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMsUntilNextMidnight(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 5, 0);
  return next.getTime() - now.getTime();
}

function extractPasswordEntries(value) {
  const entries = [];
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }

    const mapName = String(node.mapName || node.map || node.name || '').trim();
    const secret = String(node.secret || node.password || node.code || node.pwd || '').trim();
    if (PASSWORD_MAPS.includes(mapName) && /^\d{4}$/.test(secret)) {
      entries.push({ mapName, secret });
    }
    Object.values(node).forEach(visit);
  };
  visit(value);

  const unique = new Map(entries.map(item => [item.mapName, item]));
  return PASSWORD_MAPS.map(mapName => unique.get(mapName)).filter(Boolean);
}

function extractPasswordsFromText(text) {
  const entries = [];
  for (const mapName of PASSWORD_MAPS) {
    const index = text.indexOf(mapName);
    if (index < 0) continue;
    const nearby = text.slice(index, index + 80);
    const match = nearby.match(/\b(\d{4})\b/);
    if (match) entries.push({ mapName, secret: match[1] });
  }
  return entries;
}

async function requestDailyPasswords() {
  for (const url of PASSWORD_SOURCES) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'KeyControl-Overlay/1.8' },
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) continue;
      const text = await response.text();
      let entries = [];
      try {
        const parsed = JSON.parse(text);
        if (parsed.date && parsed.date !== getLocalDateKey()) continue;
        entries = extractPasswordEntries(parsed);
      } catch {
        const now = new Date();
        const textDate = text.match(/更新日期[：:]\s*(\d{1,2})月(\d{1,2})日/);
        if (textDate && (Number(textDate[1]) !== now.getMonth() + 1 || Number(textDate[2]) !== now.getDate())) continue;
        entries = extractPasswordsFromText(text);
      }
      if (entries.length > 0) return entries;
    } catch (error) {
      console.warn('每日密码源请求失败:', url, error.message);
    }
  }
  return [];
}

function sendDailyPasswords(data) {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('daily-passwords', data);
  }
  const config = loadConfig();
  config.dailyPasswords = data;
  writeGameBarWidgetState(config);
}

function normalizeOverlayAppearance(value) {
  return {
    lightness: Math.min(52, Math.max(8, Number(value?.lightness) || 27)),
    opacity: Math.min(95, Math.max(35, Number(value?.opacity) || 78))
  };
}

function sendOverlayAppearance() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('overlay-appearance', normalizeOverlayAppearance(loadConfig().overlayAppearance));
  }
}

function normalizeOverlayContentMode(value) {
  return ['auto', 'clock', 'delta'].includes(value) ? value : 'auto';
}

function isDeltaPreset(config) {
  const presetId = config.currentPreset || config.draftSourcePreset;
  const preset = getPresetById(presetId, config);
  if (presetId === 'delta_force') return true;
  return (preset?.processNames || []).some(name =>
    ['deltaforceclient-win64-shipping.exe', 'delta_force_launcher.exe'].includes(String(name).toLowerCase())
  );
}

function getOverlayContext(config = loadConfig()) {
  const deltaToolsEnabled = config.deltaToolsEnabled !== false;
  const showStatus = config.overlayShowStatus !== false;
  const mode = normalizeOverlayContentMode(config.overlayContentMode);
  const detectedProcess = processDetector.getCurrentStatus().currentProcess || '';
  const deltaDetected = detectedProcess === 'deltaforceclient-win64-shipping.exe';
  const deltaSelected = isDeltaPreset(config);
  const showPasswords = deltaToolsEnabled && (mode === 'delta' || (mode === 'auto' && (deltaDetected || deltaSelected)));
  const reason = !deltaToolsEnabled
    ? 'extension-disabled'
    : mode === 'delta'
      ? 'manual'
      : mode === 'clock'
        ? 'clock-only'
        : deltaDetected
          ? 'game-detected'
          : deltaSelected
            ? 'delta-preset'
            : 'other-preset';
  const interceptionMode = globalModeEnabled ? 'on' : autoModeEnabled ? 'auto' : 'off';
  const activePreset = getPresetById(config.currentPreset || config.draftSourcePreset, config);
  const presetName = activePreset?.name || '自定义规则';
  return {
    mode,
    showPasswords,
    reason,
    detectedProcess,
    deltaToolsEnabled,
    showStatus,
    interceptionMode,
    hookActive: getHookStatus().active,
    presetName
  };
}

function resizeOverlayForContext(showPasswords) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const bounds = overlayWindow.getBounds();
  const targetHeight = (showPasswords ? 170 : 72) + (overlayEditMode ? 32 : 0);
  if (bounds.height === targetHeight) return;
  const displayArea = screen.getDisplayMatching(bounds).workArea;
  const y = Math.min(bounds.y, displayArea.y + displayArea.height - targetHeight);
  overlayWindow.setBounds({ x: bounds.x, y, width: 420, height: targetHeight }, true);
}

function sendOverlayContext() {
  const config = loadConfig();
  const context = getOverlayContext(config);
  writeGameBarWidgetState(config);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('overlay-context', context);
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  resizeOverlayForContext(context.showPasswords);
  overlayWindow.webContents.send('overlay-context', context);
  // 无论是否显示密码，都保证后台刷新循环在运行（供小组件使用）
  if (!passwordRefreshTimer) void refreshDailyPasswords();
}

async function refreshDailyPasswords() {
  clearTimeout(passwordRefreshTimer);
  const date = getLocalDateKey();
  const config = loadConfig();
  const cachedDate = config.dailyPasswords?.date;
  const dateChanged = cachedDate && cachedDate !== date;
  const entries = await requestDailyPasswords();
  let data;

  if (entries.length > 0) {
    data = { date, entries, updatedAt: Date.now(), stale: false };
    config.dailyPasswords = data;
    saveConfig(config);
  } else if (config.dailyPasswords?.date === date && config.dailyPasswords.entries?.length) {
    data = { ...config.dailyPasswords, stale: true };
  } else {
    data = { date, entries: [], updatedAt: null, stale: false };
  }

  sendDailyPasswords(data);
  const pollDelay = entries.length > 0 ? 60 * 60 * 1000 : 10 * 60 * 1000;
  const midnightDelay = getMsUntilNextMidnight();
  const nextDelay = Math.min(pollDelay, midnightDelay, dateChanged ? 10 * 1000 : pollDelay);
  passwordRefreshTimer = setTimeout(refreshDailyPasswords, nextDelay);
  return data;
}

function createWindow() {
  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = Math.min(1160, Math.floor(workWidth * 0.92));
  const windowHeight = Math.min(840, Math.floor(workHeight * 0.90));
  const pngIconPath = path.join(__dirname, '../../assets/app-icon.png');
  const icoIconPath = path.join(__dirname, '../../assets/app-icon.ico');
  const windowIcon = fs.existsSync(pngIconPath) ? pngIconPath : icoIconPath;

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    resizable: true,
    minWidth: 860,
    minHeight: 600,
    backgroundColor: '#000000',
    show: !isStartupLaunch,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: windowIcon,
    title: '键控'
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.on('close', (event) => {
    if (!isQuitting && loadConfig().closeToTray !== false) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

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

function getOverlayPosition(config, width, height) {
  const saved = config.overlayPosition;
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    const display = screen.getAllDisplays().find(display => {
      const bounds = display.bounds;
      return saved.x < bounds.x + bounds.width && saved.x + width > bounds.x &&
        saved.y < bounds.y + bounds.height && saved.y + height > bounds.y;
    });
    if (display) {
      const area = display.workArea;
      return {
        x: Math.min(Math.max(Math.round(saved.x), area.x), area.x + area.width - width),
        y: Math.min(Math.max(Math.round(saved.y), area.y), area.y + area.height - height)
      };
    }
  }

  const area = screen.getPrimaryDisplay().workArea;
  return {
    x: area.x + area.width - width - 24,
    y: area.y + 24
  };
}

function applyOverlayTopmost(enabled) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const topmost = Boolean(enabled);
  overlayWindow.setAlwaysOnTop(topmost, topmost ? 'screen-saver' : 'normal', topmost ? 1 : 0);
  overlayWindow.setVisibleOnAllWorkspaces(topmost, { visibleOnFullScreen: topmost });
  if (topmost && overlayWindow.isVisible()) overlayWindow.moveTop();
}

function setOverlayEditMode(enabled) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return false;
  overlayEditMode = Boolean(enabled);
  overlayWindow.setIgnoreMouseEvents(!enabled, { forward: true });
  overlayWindow.setFocusable(Boolean(enabled));
  overlayWindow.webContents.send('overlay-edit-mode', Boolean(enabled));
  resizeOverlayForContext(getOverlayContext().showPasswords);
  if (enabled) {
    overlayWindow.showInactive();
    applyOverlayTopmost(true);
  } else {
    applyOverlayTopmost(loadConfig().overlayAlwaysOnTop !== false);
  }
  return true;
}

function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow;

  const config = loadConfig();
  if (config.overlayEnabled === false) return null;

  const width = 390;
  const initialContext = getOverlayContext(config);
  const height = initialContext.showPasswords ? 140 : 72;
  const position = getOverlayPosition(config, width, height);
  overlayWindow = new BrowserWindow({
    ...position,
    width,
    height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayWindow.loadFile(path.join(__dirname, '../renderer/overlay.html'));
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  applyOverlayTopmost(config.overlayAlwaysOnTop !== false);
  overlayWindow.once('ready-to-show', () => {
    overlayWindow?.showInactive();
    applyOverlayTopmost(config.overlayAlwaysOnTop !== false);
    sendOverlayAppearance();
    sendOverlayContext();
  });
  overlayWindow.on('moved', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const [x, y] = overlayWindow.getPosition();
    const latestConfig = loadConfig();
    latestConfig.overlayPosition = { x, y };
    saveConfig(latestConfig);
  });
  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
  return overlayWindow;
}

function buildRendererStateSnapshot(config = loadConfig()) {
  return {
    blockedKeys: config.blockedKeys || [],
    blockedCombos: config.blockedCombos || [],
    autoMode: autoModeEnabled,
    globalMode: globalModeEnabled,
    currentPreset: config.currentPreset || null,
    draftSourcePreset: config.draftSourcePreset || null,
    closeToTray: config.closeToTray !== false,
    deltaToolsEnabled: config.deltaToolsEnabled !== false,
    overlayEnabled: config.overlayEnabled !== false,
    overlayAlwaysOnTop: config.overlayAlwaysOnTop !== false,
    overlayShowStatus: config.overlayShowStatus !== false,
    overlayAppearance: normalizeOverlayAppearance(config.overlayAppearance),
    overlayContentMode: normalizeOverlayContentMode(config.overlayContentMode),
    overlayContext: getOverlayContext(config),
    favoriteGunCodes: Array.isArray(config.favoriteGunCodes) ? config.favoriteGunCodes : [],
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus(),
    presets: getAllAvailablePresets(config)
  };
}

function notifyRendererStateSynced(config = loadConfig()) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('state-synced', buildRendererStateSnapshot(config));
  }
}

function getTrayStatusSummary(config = loadConfig()) {
  const activePreset = getPresetById(config.currentPreset || config.draftSourcePreset, config);
  const presetName = activePreset?.name || '自定义规则';
  const hookActive = getHookStatus().active;
  const detectorStatus = processDetector.getCurrentStatus();
  const hasBlocking = (config.blockedKeys || []).length > 0 || (config.blockedCombos || []).length > 0;

  let statusLabel = '拦截已关闭';
  if (globalModeEnabled && hookActive && hasBlocking) statusLabel = '拦截已开启';
  else if (autoModeEnabled && hookActive && hasBlocking) statusLabel = '游戏中拦截';
  else if (autoModeEnabled && detectorStatus.currentProcess) statusLabel = '钩子未启动';
  else if (autoModeEnabled && detectorStatus.lastError) statusLabel = '检测失败';
  else if (autoModeEnabled) statusLabel = '等待游戏运行';
  else if (globalModeEnabled && !hookActive) statusLabel = '钩子未启动';
  else if (globalModeEnabled) statusLabel = '未配置按键';

  return { statusLabel, presetName };
}

async function applyInterceptionMode(mode) {
  const normalizedMode = ['on', 'auto', 'off'].includes(mode) ? mode : 'off';
  const config = loadConfig();
  processDetector.stopDetection();
  autoModeEnabled = normalizedMode === 'auto';
  globalModeEnabled = normalizedMode === 'on';
  config.interceptionMode = normalizedMode;
  config.autoMode = autoModeEnabled;
  config.globalMode = globalModeEnabled;
  saveConfig(config);

  updateAutoModeTargets(config);
  await updateHookState();

  if (autoModeEnabled) {
    await processDetector.startDetection();
    await updateHookState();
  }

  sendOverlayContext();
  rebuildTrayMenu();

  return {
    success: true,
    mode: normalizedMode,
    autoMode: autoModeEnabled,
    globalMode: globalModeEnabled,
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus()
  };
}

function rebuildTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const config = loadConfig();
  const { statusLabel, presetName } = getTrayStatusSummary(config);
  const currentMode = globalModeEnabled ? 'on' : autoModeEnabled ? 'auto' : 'off';
  const userPresets = getUserPresets(config);
  const systemPresets = getAllPresets();

  const presetSubmenu = [];
  if (userPresets.length > 0) {
    userPresets.forEach(preset => {
      presetSubmenu.push({
        label: preset.name,
        type: 'radio',
        checked: config.currentPreset === preset.id,
        click: async () => {
          applyPreset(preset.id);
          await refreshAutoModeState();
          rebuildTrayMenu();
          notifyRendererStateSynced();
        }
      });
    });
    presetSubmenu.push({ type: 'separator' });
  }
  systemPresets.forEach(preset => {
    presetSubmenu.push({
      label: preset.name,
      type: 'radio',
      checked: config.currentPreset === preset.id,
      click: async () => {
        applyPreset(preset.id);
        await refreshAutoModeState();
        rebuildTrayMenu();
        notifyRendererStateSynced();
      }
    });
  });

  const contextMenu = Menu.buildFromTemplate([
    {
      label: `状态：${statusLabel} · ${presetName}`,
      enabled: false
    },
    { type: 'separator' },
    {
      label: '开启拦截',
      type: 'radio',
      checked: currentMode === 'on',
      click: async () => {
        await applyInterceptionMode('on');
        notifyRendererStateSynced();
      }
    },
    {
      label: '游戏运行时',
      type: 'radio',
      checked: currentMode === 'auto',
      click: async () => {
        await applyInterceptionMode('auto');
        notifyRendererStateSynced();
      }
    },
    {
      label: '关闭拦截',
      type: 'radio',
      checked: currentMode === 'off',
      click: async () => {
        await applyInterceptionMode('off');
        notifyRendererStateSynced();
      }
    },
    { type: 'separator' },
    {
      label: '快速切换预设',
      submenu: presetSubmenu
    },
    {
      label: '桌面悬浮窗',
      type: 'checkbox',
      checked: config.overlayEnabled !== false,
      click: (menuItem) => {
        const latest = loadConfig();
        latest.overlayEnabled = Boolean(menuItem.checked);
        saveConfig(latest);
        if (latest.overlayEnabled) {
          createOverlayWindow();
        } else if (overlayWindow && !overlayWindow.isDestroyed()) {
          overlayWindow.destroy();
        }
        rebuildTrayMenu();
        notifyRendererStateSynced(latest);
      }
    },
    { type: 'separator' },
    {
      label: '显示主窗口',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: '退出键控',
      click: () => {
        isQuitting = true;
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
        if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.destroy();
        app.quit();
      }
    }
  ]);

  tray.setToolTip(`键控 · ${statusLabel}（${presetName}）`);
  tray.setContextMenu(contextMenu);
}

function createTray() {
  const iconPath = path.join(__dirname, '../../assets/app-icon.ico');
  const pngFallback = path.join(__dirname, '../../assets/app-icon.png');
  tray = new Tray(fs.existsSync(iconPath) ? iconPath : pngFallback);
  rebuildTrayMenu();

  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

async function setAutoStart(enable) {
  // Remove the legacy Run-key registration. Elevated apps need Task Scheduler
  // to start reliably at logon without an interactive UAC prompt.
  await autoStart.removeLegacyRunRegistrations();
  app.setLoginItemSettings({
    openAtLogin: false,
    path: process.execPath
  });
  return enable ? autoStart.enableAutoStart() : autoStart.disableAutoStart();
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
  sendOverlayContext();

  return { keys, combos, preset };
}

function updateAutoModeTargets(config = loadConfig()) {
  const presetId = config.currentPreset || config.draftSourcePreset;
  const preset = getPresetById(presetId, config);
  const processNames = cleanProcessNames(preset?.processNames || []);
  processDetector.setTargetProcesses(processNames);
  return processNames;
}

async function refreshAutoModeState() {
  updateAutoModeTargets();
  if (autoModeEnabled) await processDetector.checkOnce();
  await updateHookState();
}

function setupProcessDetector() {
  processDetector.onGameDetected(async processName => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('game-detected', processName);
    }
    await updateHookState();
    sendOverlayContext();
  });
  processDetector.onGameExited(async processName => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('game-exited', processName);
    }
    await updateHookState();
    sendOverlayContext();
  });
}

function updateHookState() {
  hookStateUpdateQueue = hookStateUpdateQueue.then(performHookStateUpdate, performHookStateUpdate);
  return hookStateUpdateQueue;
}

async function performHookStateUpdate() {
  const config = loadConfig();
  const keys = config.blockedKeys || [];
  const combos = config.blockedCombos || [];
  const hasBlocking = keys.length > 0 || combos.length > 0;
  const status = getHookStatus();

  const mode = globalModeEnabled ? 'on' : autoModeEnabled ? 'auto' : 'off';
  const shouldBeActive = shouldActivateHook({
    mode,
    inputDialogActive,
    gameRunning: processDetector.isGameRunning(),
    hasBlocking
  });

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

  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('hook-status-changed', getHookStatus());
  }
  sendOverlayContext();
  rebuildTrayMenu();
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  try {
    await autoStart.removeLegacyRunRegistrations();
  } catch (error) {
    console.warn('清理旧开机启动项失败:', error.message);
  }
  createWindow();
  setupProcessDetector();
  onStatusChanged(status => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('hook-status-changed', status);
    }
    rebuildTrayMenu();
  });

  const config = loadConfig();
  writeGameBarWidgetState(config);
  createOverlayWindow();
  // 应用启动时无条件启动密码刷新循环，确保小组件（Game Bar Widget）始终能获取最新数据
  void refreshDailyPasswords();
  const modeMigration = normalizeInterceptionMode(config);
  Object.assign(config, modeMigration.config);
  autoModeEnabled = config.autoMode;
  globalModeEnabled = config.globalMode;
  let configMigrated = modeMigration.changed;

  if (config.enabled && !globalModeEnabled) {
    config.interceptionMode = 'on';
    config.autoMode = false;
    config.globalMode = true;
    autoModeEnabled = false;
    globalModeEnabled = true;
    configMigrated = true;
  }
  if (Object.prototype.hasOwnProperty.call(config, 'enabled')) {
    delete config.enabled;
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

  if (config.autoStart && !isStartupLaunch) {
    try {
      await setAutoStart(true);
    } catch (error) {
      config.autoStart = false;
      saveConfig(config);
      console.error('恢复开机自启失败:', error);
    }
  } else if (config.autoStart && !await autoStart.isAutoStartEnabled()) {
    config.autoStart = false;
    saveConfig(config);
  }

  if (savedKeys.length > 0) {
    setBlockedKeys(savedKeys);
  }
  if (savedCombos.length > 0) {
    setBlockedCombos(savedCombos);
  }

  updateAutoModeTargets(config);
  await updateHookState();
  if (autoModeEnabled) {
    await processDetector.startDetection();
    await updateHookState();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  clearTimeout(passwordRefreshTimer);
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

ipcMain.handle('get-config', async () => {
  const config = loadConfig();
  const registeredAutoStart = await autoStart.isAutoStartEnabled();
  if (config.autoStart !== registeredAutoStart) {
    config.autoStart = registeredAutoStart;
    saveConfig(config);
  }
  return {
    appVersion: app.getVersion(),
    blockedKeys: config.blockedKeys || [],
    blockedCombos: config.blockedCombos || [],
    autoMode: config.autoMode || false,
    autoStart: registeredAutoStart,
    globalMode: config.globalMode || false,
    currentPreset: config.currentPreset || null,
    draftSourcePreset: config.draftSourcePreset || null,
    minimizeToTray: config.minimizeToTray !== false,
    closeToTray: config.closeToTray !== false,
    deltaToolsEnabled: config.deltaToolsEnabled !== false,
    overlayEnabled: config.overlayEnabled !== false,
    overlayAlwaysOnTop: config.overlayAlwaysOnTop !== false,
    overlayShowStatus: config.overlayShowStatus !== false,
    overlayAppearance: normalizeOverlayAppearance(config.overlayAppearance),
    overlayContentMode: normalizeOverlayContentMode(config.overlayContentMode),
    overlayContext: getOverlayContext(config),
    favoriteGunCodes: Array.isArray(config.favoriteGunCodes) ? config.favoriteGunCodes : [],
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus()
  };
});

ipcMain.handle('get-app-info', () => {
  return {
    name: '键控',
    version: app.getVersion(),
    platform: process.platform
  };
});

ipcMain.handle('get-running-processes', async () => {
  try {
    const processes = await processDetector.getAllRunningProcesses();
    return {
      success: true,
      processes,
      filteredProcesses: processDetector.filterSelectableProcesses(processes)
    };
  } catch (error) {
    return {
      success: false,
      error: error.message || '无法读取当前运行进程',
      processes: [],
      filteredProcesses: []
    };
  }
});

ipcMain.handle('get-all-presets', () => {
  return getAllAvailablePresets();
});

// ===== 改枪码模块 IPC =====
ipcMain.handle('get-all-gun-codes', () => {
  return getAllGunCodes();
});

ipcMain.handle('get-gun-code-categories', () => {
  return WEAPON_CATEGORIES;
});

ipcMain.handle('get-gun-codes-by-category', (event, categoryId) => {
  return getGunCodesByCategory(categoryId);
});

ipcMain.handle('get-gun-codes-by-weapon', (event, weaponName) => {
  return getGunCodesByWeapon(weaponName);
});

ipcMain.handle('get-gun-codes-by-streamer', (event, streamerName) => {
  return getGunCodesByStreamer(streamerName);
});

ipcMain.handle('search-gun-codes', (event, keyword) => {
  return searchGunCodes(keyword);
});

ipcMain.handle('get-weapon-list', () => {
  return getWeaponList();
});

ipcMain.handle('get-streamer-list', () => {
  return getStreamerList();
});

ipcMain.handle('get-platform-names', () => {
  return PLATFORM_NAMES;
});

// ===== 外链跳转：打开系统默认浏览器（绝不在 Electron 窗口内导航，避免主窗口/悬浮窗被替换） =====
ipcMain.handle('open-external-link', async (event, url) => {
  try {
    const raw = String(url || '').trim();
    if (!/^https?:\/\//i.test(raw)) {
      return { success: false, error: '仅支持 http(s) 协议的外链' };
    }
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { success: false, error: '协议不被允许' };
    }
    const opened = await shell.openExternal(raw, { activate: true });
    return { success: opened === true || opened === undefined, url: raw };
  } catch (error) {
    return { success: false, error: error.message || String(error), url: String(url || '') };
  }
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
        minimizeToTray: config.minimizeToTray !== false,
        closeToTray: config.closeToTray !== false,
        deltaToolsEnabled: config.deltaToolsEnabled !== false,
        overlayShowStatus: config.overlayShowStatus !== false
      },
      favoriteGunCodes: Array.isArray(config.favoriteGunCodes) ? config.favoriteGunCodes : []
    };

    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出配置',
      defaultPath: `键控配置_${new Date().toISOString().slice(0, 10)}.json`,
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
      if (typeof data.settings.closeToTray === 'boolean') {
        config.closeToTray = data.settings.closeToTray;
      }
      if (typeof data.settings.deltaToolsEnabled === 'boolean') {
        config.deltaToolsEnabled = data.settings.deltaToolsEnabled;
      }
      if (typeof data.settings.overlayShowStatus === 'boolean') {
        config.overlayShowStatus = data.settings.overlayShowStatus;
      }
      imported++;
    }
    if (Array.isArray(data.favoriteGunCodes)) {
      config.favoriteGunCodes = [...new Set(data.favoriteGunCodes.map(id => String(id).trim()).filter(Boolean))];
      imported++;
    }

    saveConfig(config);
    setBlockedKeys(config.blockedKeys || []);
    setBlockedCombos(config.blockedCombos || []);
    await refreshAutoModeState();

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
  await refreshAutoModeState();
  return {
    success: true,
    preset,
    keys: blockedKeys,
    combos: blockedCombos,
    presets: getAllAvailablePresets(config),
    detectorStatus: processDetector.getCurrentStatus(),
    hookActive: getHookStatus().active
  };
});

ipcMain.handle('update-user-preset', async (event, presetId, payload) => {
  const config = loadConfig();
  const presets = config.userPresets || [];
  const index = presets.findIndex(preset => preset.id === presetId);
  if (index < 0) return { success: false, error: '用户预设不存在' };

  const name = cleanPresetText(payload?.name, 40);
  const description = cleanPresetText(payload?.description, 120);
  const processNames = payload?.processNames === undefined
    ? cleanProcessNames(presets[index].processNames)
    : cleanProcessNames(payload.processNames);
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
  await refreshAutoModeState();
  return {
    success: true,
    preset: { ...updated, isUser: true },
    presets: getAllAvailablePresets(config),
    detectorStatus: processDetector.getCurrentStatus(),
    hookActive: getHookStatus().active
  };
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
  await refreshAutoModeState();
  return {
    success: true,
    presets: getAllAvailablePresets(config),
    currentPreset: config.currentPreset || null,
    draftSourcePreset: config.draftSourcePreset || null,
    keys: config.blockedKeys || [],
    combos: config.blockedCombos || [],
    detectorStatus: processDetector.getCurrentStatus(),
    hookActive: getHookStatus().active
  };
});

ipcMain.handle('apply-preset', async (event, presetId) => {
  const result = applyPreset(presetId);
  if (!result) {
    return { success: false, error: '预设不存在' };
  }

  await refreshAutoModeState();

  return {
    success: true,
    keys: result.keys,
    combos: result.combos || [],
    hookActive: getHookStatus().active,
    detectorStatus: processDetector.getCurrentStatus(),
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
  await refreshAutoModeState();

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
  await refreshAutoModeState();

  return { success: true, combos: normalizedCombos, hookActive: getHookStatus().active };
});

ipcMain.handle('toggle-auto-mode', async (event, enabled) => {
  return applyInterceptionMode(enabled ? 'auto' : 'off');
});

ipcMain.handle('toggle-global-mode', async (event, enabled) => {
  return applyInterceptionMode(enabled ? 'on' : 'off');
});

ipcMain.handle('toggle-auto-start', async (event, enabled) => {
  const config = loadConfig();
  try {
    const autoStartEnabled = await setAutoStart(Boolean(enabled));
    config.autoStart = autoStartEnabled;
    saveConfig(config);
    return { success: true, autoStart: autoStartEnabled };
  } catch (error) {
    const autoStartEnabled = await autoStart.isAutoStartEnabled();
    config.autoStart = autoStartEnabled;
    saveConfig(config);
    return {
      success: false,
      autoStart: autoStartEnabled,
      error: error.details || error.message || '开机自启设置失败'
    };
  }
});

ipcMain.handle('set-overlay-enabled', (event, enabled) => {
  const config = loadConfig();
  config.overlayEnabled = Boolean(enabled);
  saveConfig(config);
  if (config.overlayEnabled) {
    createOverlayWindow();
  } else if (overlayWindow && !overlayWindow.isDestroyed()) {
    // 仅销毁桌面悬浮窗，保留每日密码轮询定时器以持续同步 Xbox Game Bar 小组件
    overlayWindow.destroy();
  }
  rebuildTrayMenu();
  return { enabled: config.overlayEnabled };
});

ipcMain.handle('set-close-to-tray', (event, enabled) => {
  const config = loadConfig();
  config.closeToTray = Boolean(enabled);
  saveConfig(config);
  return { closeToTray: config.closeToTray };
});

ipcMain.handle('set-delta-tools-enabled', (event, enabled) => {
  const config = loadConfig();
  config.deltaToolsEnabled = Boolean(enabled);
  saveConfig(config);
  sendOverlayContext();
  rebuildTrayMenu();
  return {
    deltaToolsEnabled: config.deltaToolsEnabled,
    overlayContext: getOverlayContext(config)
  };
});

ipcMain.handle('set-overlay-show-status', (event, enabled) => {
  const config = loadConfig();
  config.overlayShowStatus = Boolean(enabled);
  saveConfig(config);
  sendOverlayContext();
  return {
    overlayShowStatus: config.overlayShowStatus,
    overlayContext: getOverlayContext(config)
  };
});

ipcMain.handle('set-favorite-gun-codes', (event, ids) => {
  const config = loadConfig();
  config.favoriteGunCodes = [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id).trim()).filter(Boolean))];
  saveConfig(config);
  return { favoriteGunCodes: config.favoriteGunCodes };
});

ipcMain.handle('set-overlay-always-on-top', (event, enabled) => {
  const config = loadConfig();
  config.overlayAlwaysOnTop = Boolean(enabled);
  saveConfig(config);
  applyOverlayTopmost(config.overlayAlwaysOnTop);
  return { alwaysOnTop: config.overlayAlwaysOnTop };
});

ipcMain.handle('start-overlay-positioning', () => {
  if (!overlayWindow || overlayWindow.isDestroyed()) createOverlayWindow();
  return { success: setOverlayEditMode(true) };
});

ipcMain.handle('set-overlay-position', (event, position) => {
  const allowed = new Set([
    'top-left', 'top-center', 'top-right',
    'bottom-left', 'bottom-center', 'bottom-right'
  ]);
  if (!allowed.has(position)) return { success: false };
  if (!overlayWindow || overlayWindow.isDestroyed()) createOverlayWindow();
  if (!overlayWindow || overlayWindow.isDestroyed()) return { success: false };

  const bounds = overlayWindow.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const margin = 24;
  const x = position.endsWith('left')
    ? area.x + margin
    : position.endsWith('right')
      ? area.x + area.width - bounds.width - margin
      : area.x + Math.round((area.width - bounds.width) / 2);
  const y = position.startsWith('top')
    ? area.y + margin
    : area.y + area.height - bounds.height - margin;

  overlayWindow.setPosition(x, y, true);
  return { success: true, x, y };
});

ipcMain.handle('set-overlay-appearance', (event, appearance) => {
  const config = loadConfig();
  config.overlayAppearance = normalizeOverlayAppearance(appearance);
  saveConfig(config);
  sendOverlayAppearance();
  return config.overlayAppearance;
});

ipcMain.handle('set-overlay-content-mode', (event, mode) => {
  const config = loadConfig();
  config.overlayContentMode = normalizeOverlayContentMode(mode);
  saveConfig(config);
  sendOverlayContext();
  return getOverlayContext(config);
});

ipcMain.handle('finish-overlay-positioning', () => {
  return { success: setOverlayEditMode(false) };
});

ipcMain.handle('get-hook-status', () => {
  return getHookStatus();
});

ipcMain.handle('get-detector-status', () => {
  return processDetector.getCurrentStatus();
});
