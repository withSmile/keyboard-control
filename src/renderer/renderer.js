let state = {
  appVersion: '',
  blockedKeys: new Set(),
  blockedCombos: [],
  autoStart: false,
  autoMode: false,
  globalMode: false,
  hookActive: false,
  closeToTray: true,
  deltaToolsEnabled: true,
  detectorStatus: { detecting: false, currentProcess: null, targetProcesses: [], lastError: null },
  overlayEnabled: true,
  overlayAlwaysOnTop: true,
  overlayShowStatus: true,
  overlayAppearance: { lightness: 27, opacity: 78 },
  overlayContentMode: 'auto',
  overlayContext: null,
  currentPreset: null,
  draftSourcePreset: null,
  currentCategory: '全部',
  searchQuery: '',
  presetSearchQuery: '',
  presetFilter: 'all',
  // 改枪码模块状态
  gunCodes: [],
  gunCodeCategories: [],
  weaponList: [],
  streamerList: [],
  platformNames: {},
  favoriteGunCodes: new Set(),
  gunCodeFavoriteOnly: false,
  gunCodeCurrentCategory: 'all',
  gunCodeSearchQuery: '',
  gunCodeWeaponFilter: '',
  gunCodeStreamerFilter: ''
};

let allKeys = [];
let keyNameMap = {};
let CATEGORIES = [];
let allPresets = [];
let keyboardLayout = [];
let numpadLayout = [];
let currentLayout = 'tkl';
let editingPresetId = null;
let creatingFromPresetId = null;
let pendingDeletePresetId = null;
let pendingTabId = null;
let capturedSingleKey = null;
let keyCaptureRequest = 0;
let comboCaptureRequest = 0;
let savedBlockedKeysSnapshot = null;
let savedBlockedCombosSnapshot = null;

// 进程拾取器缓存
let processPickerCache = {
  loaded: false,
  loading: false,
  all: [],
  filtered: [],
  error: null
};

// 常用防误触快捷规则
const QUICK_BLOCK_ITEMS = [
  { id: 'win_pair', label: 'Win 左右键', kind: 'keys', keys: [0x5B, 0x5C] },
  { id: 'alt_tab', label: 'Alt + Tab', kind: 'combo', combo: { modifiers: { ctrl: false, alt: true, shift: false, win: false }, key: 0x09 } },
  { id: 'alt_esc', label: 'Alt + Esc', kind: 'combo', combo: { modifiers: { ctrl: false, alt: true, shift: false, win: false }, key: 0x1B } },
  { id: 'win_d', label: 'Win + D', kind: 'combo', combo: { modifiers: { ctrl: false, alt: false, shift: false, win: true }, key: 0x44 } },
  { id: 'win_tab', label: 'Win + Tab', kind: 'combo', combo: { modifiers: { ctrl: false, alt: false, shift: false, win: true }, key: 0x09 } },
  { id: 'ctrl_shift_esc', label: 'Ctrl + Shift + Esc', kind: 'combo', combo: { modifiers: { ctrl: true, alt: false, shift: true, win: false }, key: 0x1B } },
  { id: 'prtsc', label: 'PrtSc', kind: 'keys', keys: [0x2C] },
  { id: 'caps', label: 'CapsLock', kind: 'keys', keys: [0x14] }
];

let keyboardResizeObserver = null;

function getKeyName(vkCode) {
  return keyNameMap[vkCode] || `VK(${vkCode})`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function parseProcessNamesInput(raw) {
  return [...new Set(
    String(raw || '')
      .split(/[,，;；\n]+/)
      .map(item => item.trim())
      .filter(Boolean)
  )].slice(0, 10);
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    allKeys = await window.electronAPI.getAllKeys();
    keyNameMap = {};
    allKeys.forEach(k => { keyNameMap[k.vkCode] = k.name; });
    CATEGORIES = await window.electronAPI.getCategories();
    allPresets = await window.electronAPI.getAllPresets();
    keyboardLayout = await window.electronAPI.getKeyboardLayout('tkl');
    numpadLayout = await window.electronAPI.getKeyboardLayout('numpad');

    // 加载改枪码模块数据
    state.gunCodes = await window.electronAPI.getAllGunCodes();
    state.gunCodeCategories = await window.electronAPI.getGunCodeCategories();
    state.weaponList = await window.electronAPI.getWeaponList();
    state.streamerList = await window.electronAPI.getStreamerList();
    state.platformNames = await window.electronAPI.getPlatformNames();

    if (typeof window.electronAPI.getAppInfo === 'function') {
      const info = await window.electronAPI.getAppInfo();
      state.appVersion = info?.version || '';
    }

    await loadConfig();
    setupTabs();
    setupSettingsNav();
    renderPresets();
    renderQuickBlockBar();
    renderCategoryTabs();
    renderKeys();
    renderKeyboard();
    setupKeyboardScaling();
    renderSelectedKeys();
    updateStatus();
    updateGlobalControlBar();
    updateInterceptStatus();
    bindEvents();
    setupStatusListeners();
    initGunCodesModule();
    updateAppVersionDisplay();
  } catch (error) {
    console.error('初始化失败:', error);
    document.body.insertAdjacentHTML('afterbegin', `
      <div style="position:fixed;top:0;left:0;right:0;background:#ff453a;color:#fff;padding:12px 20px;z-index:99999;font-size:13px;">
        初始化错误: ${escapeHtml(error.message)}
      </div>
    `);
  }
});

function updateAppVersionDisplay() {
  const versionEl = document.getElementById('appVersionText');
  if (!versionEl) return;
  versionEl.textContent = state.appVersion ? `键控 v${state.appVersion}` : '键控';
}

function applyExtensionVisibility() {
  const enabled = state.deltaToolsEnabled !== false;
  const gunTabBtn = document.getElementById('gunCodesTabBtn');
  const deltaOverlayModule = document.getElementById('deltaOverlayModule');
  if (gunTabBtn) gunTabBtn.hidden = !enabled;
  if (deltaOverlayModule) deltaOverlayModule.hidden = !enabled;
  if (!enabled && getActiveTabId() === 'guncodes') {
    switchTab('presets');
  }
}

async function loadConfig() {
  const config = await window.electronAPI.getConfig();
  if (config.appVersion) state.appVersion = config.appVersion;
  state.blockedKeys = new Set(config.blockedKeys || []);
  state.blockedCombos = config.blockedCombos || [];
  state.autoStart = Boolean(config.autoStart);
  state.autoMode = Boolean(config.autoMode);
  state.globalMode = Boolean(config.globalMode);
  state.hookActive = Boolean(config.hookActive);
  state.closeToTray = config.closeToTray !== false;
  state.deltaToolsEnabled = config.deltaToolsEnabled !== false;
  state.detectorStatus = config.detectorStatus || state.detectorStatus;
  state.overlayEnabled = config.overlayEnabled !== false;
  state.overlayAlwaysOnTop = config.overlayAlwaysOnTop !== false;
  state.overlayShowStatus = config.overlayShowStatus !== false;
  state.overlayAppearance = config.overlayAppearance || state.overlayAppearance;
  state.overlayContentMode = config.overlayContentMode || 'auto';
  state.overlayContext = config.overlayContext || null;
  state.currentPreset = config.currentPreset || null;
  state.draftSourcePreset = config.draftSourcePreset || null;
  state.favoriteGunCodes = new Set(Array.isArray(config.favoriteGunCodes) ? config.favoriteGunCodes : []);

  updateSavedSnapshot();
  syncSettingsControls();
  applyExtensionVisibility();
  updateOverlayControls();
  updateOverlayContentMode();
  updateModeSegmented();
  updateGlobalControlBar();
}

function syncSettingsControls() {
  const setChecked = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(value);
  };
  setChecked('autoStartToggle', state.autoStart);
  setChecked('closeToTrayToggle', state.closeToTray);
  setChecked('deltaToolsToggle', state.deltaToolsEnabled);
  setChecked('overlayEnabledToggle', state.overlayEnabled);
  setChecked('overlayTopmostToggle', state.overlayAlwaysOnTop);
  setChecked('overlayShowStatusToggle', state.overlayShowStatus);

  const lightnessRange = document.getElementById('overlayLightnessRange');
  const opacityRange = document.getElementById('overlayOpacityRange');
  if (lightnessRange) lightnessRange.value = state.overlayAppearance.lightness;
  if (opacityRange) opacityRange.value = state.overlayAppearance.opacity;
  const lightnessValue = document.getElementById('overlayLightnessValue');
  const opacityValue = document.getElementById('overlayOpacityValue');
  if (lightnessValue) lightnessValue.textContent = state.overlayAppearance.lightness;
  if (opacityValue) opacityValue.textContent = `${state.overlayAppearance.opacity}%`;
}

function updateOverlayControls() {
  const topmostToggle = document.getElementById('overlayTopmostToggle');
  const statusToggle = document.getElementById('overlayShowStatusToggle');
  const adjustButton = document.getElementById('adjustOverlayPositionBtn');
  if (topmostToggle) topmostToggle.disabled = !state.overlayEnabled;
  if (statusToggle) statusToggle.disabled = !state.overlayEnabled;
  if (adjustButton) adjustButton.disabled = !state.overlayEnabled;
  document.querySelectorAll('[data-overlay-position]').forEach(button => {
    button.disabled = !state.overlayEnabled;
  });
  document.querySelectorAll('#overlayAppearanceControls input').forEach(input => {
    input.disabled = !state.overlayEnabled;
  });
}

function updateOverlayContentMode() {
  document.querySelectorAll('[data-overlay-mode]').forEach(button => {
    const active = button.dataset.overlayMode === state.overlayContentMode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-checked', String(active));
    button.disabled = !state.overlayEnabled;
  });

  const status = document.getElementById('overlayContextStatus');
  if (!status) return;
  const reasonLabels = {
    'manual': '密码常驻',
    'clock-only': '仅显示时间',
    'delta-preset': '三角洲预设',
    'game-detected': '已识别游戏',
    'other-preset': '通用时间模式',
    'extension-disabled': '扩展已关闭'
  };
  status.textContent = reasonLabels[state.overlayContext?.reason] || '等待状态';
  status.classList.toggle('active', Boolean(state.overlayContext?.showPasswords));
}

function updateGlobalControlBar() {
  const summaryEl = document.getElementById('activePresetSummary');
  const ruleEl = document.getElementById('activeRuleSummary');
  const activePreset = allPresets.find(p => p.id === state.currentPreset);
  const draftPreset = allPresets.find(p => p.id === state.draftSourcePreset);

  if (summaryEl) {
    if (activePreset) {
      summaryEl.textContent = activePreset.name;
    } else if (draftPreset) {
      summaryEl.textContent = `${draftPreset.name}（未保存）`;
    } else {
      summaryEl.textContent = '自定义规则';
    }
  }
  if (ruleEl) {
    ruleEl.textContent = `${state.blockedKeys.size} 单键 · ${(state.blockedCombos || []).length} 组合`;
  }
}

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const tabId = e.currentTarget.dataset.tab;
      if (!tabId) return;
      requestTabSwitch(tabId);
    });
  });
}

function setupSettingsNav() {
  const buttons = document.querySelectorAll('[data-settings-section]');
  const panels = document.querySelectorAll('[data-settings-panel]');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const section = btn.dataset.settingsSection;
      buttons.forEach(b => {
        const active = b.dataset.settingsSection === section;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      panels.forEach(p => {
        p.classList.toggle('active', p.dataset.settingsPanel === section);
      });
    });
  });
}

function getActiveTabId() {
  return document.querySelector('.tab-btn.active')?.dataset.tab || null;
}

function hasUnsavedKeyChanges() {
  return Boolean(state.draftSourcePreset) && isConfigModified();
}

function requestTabSwitch(tabId) {
  if (tabId === getActiveTabId()) return;
  if (getActiveTabId() === 'keys' && tabId !== 'keys' && hasUnsavedKeyChanges()) {
    pendingTabId = tabId;
    const dialog = document.getElementById('unsavedConfigDialog');
    dialog.showModal();
    requestAnimationFrame(() => document.getElementById('unsavedConfigCancelBtn').focus());
    return;
  }
  switchTab(tabId);
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.toggle('active', content.id === `tab-${tabId}`);
  });
  if (tabId === 'keys') {
    requestAnimationFrame(updateKeyboardScale);
  }
}

/* ============================================================
   预设方案渲染与操作
   ============================================================ */
function renderPresetIconSvg(preset) {
  const baseAttr = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
  if (preset.isUser) {
    // 个人自定义预设：精密几何菱形定制符号
    return `<svg ${baseAttr}><path d="M12 3l8 9-8 9-8-9 8-9z"/><circle cx="12" cy="12" r="2.2"/></svg>`;
  }
  switch (preset.id) {
    case 'win_only':
      // 极简按键锁芯
      return `<svg ${baseAttr}><rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/><circle cx="12" cy="15" r="1.4"/></svg>`;
    case 'delta_force':
    case 'cs2':
    case 'fps_general':
      // 战术准星
      return `<svg ${baseAttr}><circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="1.5"/></svg>`;
    case 'valorant':
      // 锐利几何闪电
      return `<svg ${baseAttr}><path d="M13 2.5L4.5 13.5H12l-1 8L19.5 10.5H12l1-8z"/></svg>`;
    case 'apex':
      // 六边形护盾
      return `<svg ${baseAttr}><path d="M12 2.8l7.5 4.2v8L12 21.2 4.5 15V7L12 2.8z"/><path d="M12 8v5"/><circle cx="12" cy="15.8" r="0.9"/></svg>`;
    case 'naraka':
    case 'moba_general':
      // 竞技战徽
      return `<svg ${baseAttr}><path d="M12 3l7 4v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V7l7-4z"/><path d="M9 12l2 2 4-4.5"/></svg>`;
    case 'fullscreen_immersion':
      // 全屏防护框
      return `<svg ${baseAttr}><path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.5"/></svg>`;
    default:
      return `<svg ${baseAttr}><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 11h.01M11 11h.01M15 11h.01M8 14.5h8"/></svg>`;
  }
}

function renderPresetCard(preset) {
  const processes = Array.isArray(preset.processNames) ? preset.processNames : [];
  const hasProcesses = processes.length > 0;
  const kindText = preset.isUser
    ? (hasProcesses ? 'AUTO · MINE' : 'MINE')
    : (hasProcesses ? 'AUTO DETECT' : 'GENERAL');
  const processHtml = hasProcesses
    ? `<div class="preset-process-list">${processes.slice(0, 2).map(name =>
        `<span class="process-chip auto" title="${escapeHtml(name)}">${escapeHtml(name)}</span>`
      ).join('')}${processes.length > 2 ? `<span class="process-chip">+${processes.length - 2}</span>` : ''}</div>`
    : '';

  return `
    <div class="preset-card ${state.currentPreset === preset.id ? 'selected' : ''} ${preset.isUser ? 'user-preset' : ''}"
         data-preset="${escapeHtml(preset.id)}"
         role="button"
         tabindex="0"
         aria-label="${preset.isUser ? '用户预设' : '内置预设'}：${escapeHtml(preset.name)}">
      <div class="preset-card-top">
        <div class="preset-icon-box ${hasProcesses ? 'auto' : ''}" aria-hidden="true">${renderPresetIconSvg(preset)}</div>
        <span class="preset-kind-label ${hasProcesses ? '' : 'general'}">${kindText}</span>
      </div>
      <h4>${escapeHtml(preset.name)}</h4>
      <p>${escapeHtml(preset.description || '')}</p>
      ${processHtml}
      <div class="preset-meta">
        <span>${(preset.blockedKeys || []).length} 单键 · ${(preset.blockedCombos || []).length} 组合</span>
        <span>${hasProcesses ? '支持自动识别' : '通用手动'}</span>
      </div>
      <div class="preset-card-actions">
        ${preset.isUser ? `
          <button type="button" data-action="edit" title="编辑名称与进程">编辑</button>
          <button type="button" data-action="delete" title="删除预设">删除</button>
          <button type="button" data-action="configure" title="配置屏蔽规则">配置</button>
        ` : `
          <button type="button" data-action="clone" title="复制为个人预设并自由修改">复制定制</button>
        `}
      </div>
    </div>
  `;
}

function bindPresetCardEvents(container) {
  container.querySelectorAll('.preset-card').forEach(card => {
    card.addEventListener('click', async () => {
      await applyPreset(card.dataset.preset);
    });
    card.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        await applyPreset(card.dataset.preset);
      }
    });

    card.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async event => {
        event.stopPropagation();
        const preset = allPresets.find(item => item.id === card.dataset.preset);
        if (!preset) return;
        const action = button.dataset.action;
        if (action === 'edit') openPresetDialog(preset);
        if (action === 'delete') openDeletePresetDialog(preset);
        if (action === 'configure') await configureUserPreset(preset);
        if (action === 'clone') openPresetDialog(null, preset);
      });
    });
  });
}

function filterPresets(presets) {
  const query = state.presetSearchQuery.toLowerCase().trim();
  return presets.filter(p => {
    if (state.presetFilter === 'process' && !(p.processNames || []).length) return false;
    if (state.presetFilter === 'general' && (p.processNames || []).length > 0) return false;
    if (!query) return true;
    const matchName = (p.name || '').toLowerCase().includes(query);
    const matchDesc = (p.description || '').toLowerCase().includes(query);
    const matchProc = (p.processNames || []).some(name => name.toLowerCase().includes(query));
    return matchName || matchDesc || matchProc;
  });
}

function renderPresets() {
  const userSection = document.getElementById('userPresetsSection');
  const systemSection = document.getElementById('systemPresetsSection');
  const systemContainer = document.getElementById('systemPresetsGrid');
  const userContainer = document.getElementById('userPresetsGrid');
  const userCount = document.getElementById('userPresetsCount');
  const systemCount = document.getElementById('systemPresetsCount');

  const userPresets = filterPresets(allPresets.filter(p => p.isUser));
  const systemPresets = filterPresets(allPresets.filter(p => !p.isUser));
  const hasQuery = state.presetSearchQuery.trim().length > 0;

  if (userCount) userCount.textContent = userPresets.length;
  if (systemCount) systemCount.textContent = systemPresets.length;

  if (userSection) userSection.style.display = state.presetFilter === 'all' || state.presetFilter === 'user' || state.presetFilter === 'process' || state.presetFilter === 'general' ? 'flex' : 'none';
  if (systemSection) systemSection.style.display = state.presetFilter === 'user' ? 'none' : 'flex';

  userContainer.innerHTML = userPresets.length > 0
    ? userPresets.map(renderPresetCard).join('')
    : `<div class="empty-presets"><p>${hasQuery ? '没有找到匹配的个人预设' : '还没有个人预设'}</p><span>${hasQuery ? '试试换个关键词' : '点击右上角“＋ 新增预设”或从内置预设“复制定制”'}</span></div>`;

  systemContainer.innerHTML = systemPresets.length > 0
    ? systemPresets.map(renderPresetCard).join('')
    : `<div class="empty-presets"><p>${hasQuery ? '没有找到匹配的内置预设' : '当前筛选下暂无内置预设'}</p></div>`;

  bindPresetCardEvents(userContainer);
  bindPresetCardEvents(systemContainer);
  updatePresetActions();
  updateGlobalControlBar();
}

function updateSavedSnapshot() {
  savedBlockedKeysSnapshot = new Set(state.blockedKeys);
  savedBlockedCombosSnapshot = JSON.parse(JSON.stringify(state.blockedCombos));
}

function isConfigModified() {
  if (!savedBlockedKeysSnapshot || !savedBlockedCombosSnapshot) return false;
  if (state.blockedKeys.size !== savedBlockedKeysSnapshot.size) return true;
  for (const key of state.blockedKeys) {
    if (!savedBlockedKeysSnapshot.has(key)) return true;
  }
  if (state.blockedCombos.length !== savedBlockedCombosSnapshot.length) return true;
  const comboKey = (c) => {
    const m = c.modifiers || {};
    return `${Boolean(m.ctrl)}:${Boolean(m.alt)}:${Boolean(m.shift)}:${Boolean(m.win)}:${Number(c.key)}`;
  };
  const currentKeys = state.blockedCombos.map(comboKey).sort();
  const savedKeys = savedBlockedCombosSnapshot.map(comboKey).sort();
  return JSON.stringify(currentKeys) !== JSON.stringify(savedKeys);
}

function updateSaveButtonState() {
  const keyConfigSaveButton = document.getElementById('saveKeyConfigBtn');
  const revertButton = document.getElementById('revertKeyConfigBtn');
  const targetPreset = allPresets.find(preset => preset.id === state.currentPreset || preset.id === state.draftSourcePreset);
  const modified = isConfigModified() || Boolean(state.draftSourcePreset);

  if (revertButton) {
    revertButton.disabled = !modified || !targetPreset;
  }
  if (!keyConfigSaveButton) return;
  if (!targetPreset) {
    keyConfigSaveButton.disabled = true;
    return;
  }
  if (!targetPreset.isUser) {
    keyConfigSaveButton.disabled = false;
    return;
  }
  keyConfigSaveButton.disabled = !modified;
}

function updatePresetActions() {
  const activePreset = allPresets.find(preset => preset.id === state.currentPreset);
  const draftPreset = allPresets.find(preset => preset.id === state.draftSourcePreset);
  const targetPreset = activePreset || draftPreset;
  const saveButton = document.getElementById('saveCurrentPresetBtn');
  const keyConfigSaveButton = document.getElementById('saveKeyConfigBtn');
  const canSave = Boolean(targetPreset);
  const showSystemPresetSave = Boolean(targetPreset && !targetPreset.isUser && state.draftSourcePreset);

  if (saveButton) {
    saveButton.hidden = !showSystemPresetSave;
    saveButton.disabled = !showSystemPresetSave;
  }
  if (keyConfigSaveButton) {
    keyConfigSaveButton.disabled = !canSave;
    keyConfigSaveButton.title = targetPreset
      ? (targetPreset.isUser
        ? `保存到“${targetPreset.name}”`
        : `“${targetPreset.name}”是内置预设，将复制为我的预设`)
      : '没有可保存的关联预设';
  }
  updateSaveButtonState();
  renderPresetDraftNotice();
}

/* ============================================================
   新增 / 编辑预设弹窗 + 运行中进程拾取器
   ============================================================ */
async function openPresetDialog(preset = null, sourcePreset = null) {
  await window.electronAPI.cancelKeyCapture();
  await window.electronAPI.setInputDialogActive(true);
  editingPresetId = preset?.id || null;
  creatingFromPresetId = sourcePreset?.id || null;

  document.getElementById('presetDialogTitle').textContent = preset ? '编辑预设' : (sourcePreset ? '复制为我的预设' : '新增预设');
  document.getElementById('presetSubmitBtn').textContent = preset ? '保存修改' : (sourcePreset ? '创建副本' : '创建');
  document.getElementById('presetNameInput').value = preset?.name || (sourcePreset ? `${sourcePreset.name} - 个人` : '');
  document.getElementById('presetDescriptionInput').value = preset?.description || sourcePreset?.description || '';

  const processNames = preset?.processNames || sourcePreset?.processNames || [];
  document.getElementById('presetProcessNamesInput').value = processNames.join(', ');
  document.getElementById('processPickerPanel').hidden = true;
  document.getElementById('processPickerSearch').value = '';

  document.getElementById('presetRulesOption').hidden = !preset;
  document.getElementById('presetUseCurrentRules').checked = false;

  const pauseHint = document.getElementById('presetPauseHint');
  if (pauseHint) {
    pauseHint.hidden = !(state.globalMode || state.autoMode);
  }

  const dialog = document.getElementById('presetDialog');
  dialog.showModal();
  requestAnimationFrame(() => {
    const nameInput = document.getElementById('presetNameInput');
    nameInput.focus({ preventScroll: true });
    nameInput.select();
  });
}

function closePresetDialog() {
  document.getElementById('presetDialog').close();
}

async function handlePresetDialogClosed() {
  editingPresetId = null;
  creatingFromPresetId = null;
  const pauseHint = document.getElementById('presetPauseHint');
  if (pauseHint) pauseHint.hidden = true;
  await window.electronAPI.setInputDialogActive(false);
  if (state.globalMode || (state.autoMode && state.detectorStatus.currentProcess)) {
    showToast('已恢复按键拦截', 'success');
  }
}

async function loadRunningProcesses(force = false) {
  const listEl = document.getElementById('processPickerList');
  if (!listEl) return;
  if (processPickerCache.loading) return;
  if (processPickerCache.loaded && !force) {
    renderProcessPickerList();
    return;
  }

  processPickerCache.loading = true;
  listEl.innerHTML = '<div class="picker-empty">正在读取当前运行程序...</div>';

  try {
    const result = await window.electronAPI.getRunningProcesses();
    if (result?.success) {
      processPickerCache.loaded = true;
      processPickerCache.all = result.processes || [];
      processPickerCache.filtered = result.filteredProcesses || result.processes || [];
      processPickerCache.error = null;
    } else {
      processPickerCache.error = result?.error || '读取进程列表失败';
    }
  } catch (error) {
    processPickerCache.error = error.message || '读取进程列表失败';
  } finally {
    processPickerCache.loading = false;
    renderProcessPickerList();
  }
}

function renderProcessPickerList() {
  const listEl = document.getElementById('processPickerList');
  if (!listEl) return;
  if (processPickerCache.error) {
    listEl.innerHTML = `<div class="picker-empty">${escapeHtml(processPickerCache.error)}</div>`;
    return;
  }

  const showSystem = document.getElementById('showSystemProcessesToggle')?.checked;
  const query = (document.getElementById('processPickerSearch')?.value || '').trim().toLowerCase();
  const source = showSystem ? processPickerCache.all : processPickerCache.filtered;
  const items = query ? source.filter(name => name.toLowerCase().includes(query)) : source;

  const selectedSet = new Set(
    parseProcessNamesInput(document.getElementById('presetProcessNamesInput')?.value).map(n => n.toLowerCase())
  );

  if (items.length === 0) {
    listEl.innerHTML = '<div class="picker-empty">未找到匹配进程，可尝试勾选“显示系统进程”或手动输入</div>';
    return;
  }

  listEl.innerHTML = items.slice(0, 80).map(name => {
    const selected = selectedSet.has(name.toLowerCase());
    return `<button type="button" class="picker-item ${selected ? 'selected' : ''}" data-proc="${escapeHtml(name)}">${escapeHtml(name)}</button>`;
  }).join('');

  listEl.querySelectorAll('.picker-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const proc = btn.dataset.proc;
      const input = document.getElementById('presetProcessNamesInput');
      const current = parseProcessNamesInput(input.value);
      const lower = proc.toLowerCase();
      const idx = current.findIndex(item => item.toLowerCase() === lower);
      if (idx >= 0) {
        current.splice(idx, 1);
      } else if (current.length < 10) {
        current.push(proc);
      } else {
        showToast('最多绑定 10 个进程名', 'warning');
        return;
      }
      input.value = current.join(', ');
      renderProcessPickerList();
    });
  });
}

async function saveUserPreset(event) {
  event.preventDefault();
  const wasEditing = Boolean(editingPresetId);
  const processNames = parseProcessNamesInput(document.getElementById('presetProcessNamesInput').value);

  const payload = {
    name: document.getElementById('presetNameInput').value,
    description: document.getElementById('presetDescriptionInput').value,
    processNames,
    useCurrentRules: editingPresetId
      ? document.getElementById('presetUseCurrentRules').checked
      : Boolean(creatingFromPresetId)
  };
  const result = editingPresetId
    ? await window.electronAPI.updateUserPreset(editingPresetId, payload)
    : await window.electronAPI.createUserPreset(payload);

  if (!result.success) {
    showToast(result.error || '预设保存失败', 'error');
    return;
  }

  allPresets = result.presets;
  state.detectorStatus = result.detectorStatus || state.detectorStatus;
  state.hookActive = Boolean(result.hookActive);
  if (!editingPresetId) {
    state.currentPreset = result.preset.id;
    state.draftSourcePreset = null;
    state.blockedKeys = new Set(result.keys || []);
    state.blockedCombos = result.combos || [];
    updateSavedSnapshot();
  }
  closePresetDialog();
  renderPresets();
  renderQuickBlockBar();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  updateStatus();
  updateInterceptStatus();
  updatePresetTag();
  updateGlobalControlBar();
  showToast(wasEditing ? '个人预设已更新' : '个人预设已创建', 'success');
}

async function configureUserPreset(preset) {
  await applyPreset(preset.id);
  switchTab('keys');
}

async function saveCurrentRulesToPreset() {
  const preset = allPresets.find(item => item.id === state.currentPreset || item.id === state.draftSourcePreset);
  if (!preset) return false;
  if (!preset.isUser) {
    openPresetDialog(null, preset);
    return false;
  }
  const result = await window.electronAPI.updateUserPreset(preset.id, {
    name: preset.name,
    description: preset.description,
    processNames: preset.processNames,
    useCurrentRules: true
  });
  if (!result.success) {
    showToast(result.error || '当前预设保存失败', 'error');
    return false;
  }
  allPresets = result.presets;
  state.currentPreset = preset.id;
  state.draftSourcePreset = null;
  updateSavedSnapshot();
  renderPresets();
  updatePresetTag();
  updatePresetActions();
  updateGlobalControlBar();
  showToast(`已保存到“${preset.name}”`, 'success');
  return true;
}

async function revertUnsavedKeyChanges() {
  const sourcePresetId = state.draftSourcePreset || state.currentPreset;
  if (!sourcePresetId) return;
  const ok = await applyPreset(sourcePresetId, { showToast: false });
  if (ok) {
    showToast('已恢复上次保存的规则', 'success');
  }
}

function closeUnsavedConfigDialog() {
  document.getElementById('unsavedConfigDialog').close();
}

function handleUnsavedConfigDialogClosed() {
  pendingTabId = null;
  document.getElementById('unsavedConfigSaveBtn').disabled = false;
  document.getElementById('unsavedConfigDiscardBtn').disabled = false;
}

function completePendingTabSwitch() {
  const tabId = pendingTabId;
  closeUnsavedConfigDialog();
  if (tabId) switchTab(tabId);
}

async function saveConfigBeforeTabSwitch() {
  const saveButton = document.getElementById('unsavedConfigSaveBtn');
  saveButton.disabled = true;
  const saved = await saveCurrentRulesToPreset();
  if (saved) completePendingTabSwitch();
  else saveButton.disabled = false;
}

async function discardConfigBeforeTabSwitch() {
  const discardButton = document.getElementById('unsavedConfigDiscardBtn');
  discardButton.disabled = true;
  const sourcePresetId = state.draftSourcePreset || state.currentPreset;
  const restored = sourcePresetId ? await applyPreset(sourcePresetId, { showToast: false }) : false;
  if (restored) completePendingTabSwitch();
  else {
    discardButton.disabled = false;
    showToast('无法恢复上次保存的配置', 'error');
  }
}

function openDeletePresetDialog(preset) {
  pendingDeletePresetId = preset.id;
  document.getElementById('deletePresetName').textContent = `“${preset.name}”`;
  document.getElementById('deletePresetDialog').showModal();
  requestAnimationFrame(() => document.getElementById('deletePresetCancelBtn').focus());
}

function closeDeletePresetDialog() {
  document.getElementById('deletePresetDialog').close();
}

function handleDeletePresetDialogClosed() {
  pendingDeletePresetId = null;
  document.getElementById('deletePresetConfirmBtn').disabled = false;
}

async function confirmDeleteUserPreset() {
  if (!pendingDeletePresetId) return;
  const presetId = pendingDeletePresetId;
  const confirmButton = document.getElementById('deletePresetConfirmBtn');
  confirmButton.disabled = true;
  const result = await window.electronAPI.deleteUserPreset(presetId);
  if (!result.success) {
    showToast(result.error || '预设删除失败', 'error');
    confirmButton.disabled = false;
    return;
  }
  closeDeletePresetDialog();
  allPresets = result.presets;
  state.currentPreset = result.currentPreset;
  state.draftSourcePreset = result.draftSourcePreset;
  state.blockedKeys = new Set(result.keys || []);
  state.blockedCombos = result.combos || [];
  state.detectorStatus = result.detectorStatus || state.detectorStatus;
  state.hookActive = Boolean(result.hookActive);
  updateSavedSnapshot();
  renderPresets();
  renderQuickBlockBar();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  updatePresetTag();
  updateStatus();
  updateInterceptStatus();
  updateGlobalControlBar();
  showToast('个人预设已删除');
}

async function applyPreset(presetId, options = {}) {
  const result = await window.electronAPI.applyPreset(presetId);
  if (result.success) {
    state.blockedKeys = new Set(result.keys || []);
    state.blockedCombos = result.combos || [];
    state.currentPreset = result.preset.id;
    state.draftSourcePreset = null;
    state.detectorStatus = result.detectorStatus || state.detectorStatus;
    state.hookActive = Boolean(result.hookActive);
    updateSavedSnapshot();
    renderPresets();
    renderQuickBlockBar();
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    updateStatus();
    updateInterceptStatus();
    updatePresetTag();
    updatePresetActions();
    updateGlobalControlBar();
    if (options.showToast !== false) showToast(`已应用「${result.preset.name}」`, 'success');
    return true;
  }
  return false;
}

function updatePresetTag() {
  const tag = document.getElementById('currentPresetTag');
  if (!tag) return;
  tag.classList.remove('modified');
  if (state.currentPreset) {
    const preset = allPresets.find(p => p.id === state.currentPreset);
    if (preset) {
      tag.textContent = preset.name;
      tag.style.display = 'inline-flex';
      return;
    }
  }
  if (state.draftSourcePreset) {
    const preset = allPresets.find(p => p.id === state.draftSourcePreset);
    if (preset) {
      tag.textContent = `${preset.name} · 已修改`;
      tag.classList.add('modified');
      tag.style.display = 'inline-flex';
      return;
    }
  }
  tag.style.display = 'none';
}

function renderPresetDraftNotice() {
  const notice = document.getElementById('presetDraftNotice');
  if (!notice) return;
  const preset = allPresets.find(item => item.id === (state.draftSourcePreset || state.currentPreset));
  const showNotice = Boolean(preset && !preset.isUser);
  notice.hidden = !showNotice;
  if (showNotice) {
    document.getElementById('presetDraftNoticeText').textContent = state.draftSourcePreset
      ? `“${preset.name}”是内置只读预设，当前修改需要复制为个人预设保存。`
      : `“${preset.name}”是内置只读预设，点击右侧按钮可复制为个人预设自由定制。`;
  }
}

function ensureEditableConfiguration() {
  const preset = allPresets.find(item => item.id === (state.currentPreset || state.draftSourcePreset));
  if (preset && !preset.isUser) {
    openPresetDialog(null, preset);
    showToast('内置预设受保护，请先复制为个人预设', 'warning');
    return false;
  }
  return true;
}

function markPresetModified() {
  if (state.currentPreset) state.draftSourcePreset = state.currentPreset;
  state.currentPreset = null;
  updateSaveButtonState();
  updateGlobalControlBar();
}

/* ============================================================
   常用防误触快捷区 & 响应式虚拟键盘
   ============================================================ */
function isQuickItemActive(item) {
  if (item.kind === 'keys') {
    return item.keys.every(vk => state.blockedKeys.has(vk));
  }
  const sig = comboSignature(item.combo);
  return state.blockedCombos.some(c => comboSignature(c) === sig);
}

function renderQuickBlockBar() {
  const container = document.getElementById('quickBlockBar');
  if (!container) return;

  container.innerHTML = QUICK_BLOCK_ITEMS.map(item => {
    const active = isQuickItemActive(item);
    return `
      <button type="button" class="quick-chip ${active ? 'active' : ''}" data-quick-id="${item.id}" aria-pressed="${active}">
        <span>${escapeHtml(item.label)}</span>
        <span class="quick-chip-type">${active ? '已锁定' : (item.kind === 'combo' ? '组合' : '单键')}</span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.quick-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = QUICK_BLOCK_ITEMS.find(i => i.id === btn.dataset.quickId);
      if (item) toggleQuickItem(item);
    });
  });
}

function toggleQuickItem(item) {
  if (!ensureEditableConfiguration()) return;
  markPresetModified();

  if (item.kind === 'keys') {
    const allActive = item.keys.every(vk => state.blockedKeys.has(vk));
    item.keys.forEach(vk => {
      if (allActive) state.blockedKeys.delete(vk);
      else state.blockedKeys.add(vk);
    });
    debouncedSaveBlockedKeys();
    renderKeys();
    updateKeyboardSelection();
    showToast(allActive ? `已解除 ${item.label}` : `已锁定 ${item.label}`, 'success');
  } else {
    const sig = comboSignature(item.combo);
    const exists = state.blockedCombos.some(c => comboSignature(c) === sig);
    if (exists) {
      state.blockedCombos = state.blockedCombos.filter(c => comboSignature(c) !== sig);
      showToast(`已解除 ${item.label}`, 'success');
    } else {
      const newCombo = {
        modifiers: { ...item.combo.modifiers },
        key: item.combo.key,
        name: formatComboName(item.combo)
      };
      state.blockedCombos = [...state.blockedCombos, newCombo];
      showToast(`已锁定 ${item.label}`, 'success');
    }
    debouncedSaveBlockedCombos();
  }

  renderQuickBlockBar();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateStatus();
  updateGlobalControlBar();
}

function setupKeyboardScaling() {
  const viewport = document.getElementById('keyboardViewport');
  if (!viewport) return;
  if (keyboardResizeObserver) keyboardResizeObserver.disconnect();
  if (typeof ResizeObserver === 'function') {
    keyboardResizeObserver = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect?.width;
      if (width) applyKeyboardScale(width);
    });
    keyboardResizeObserver.observe(viewport);
  }
  window.addEventListener('resize', updateKeyboardScale);
  requestAnimationFrame(updateKeyboardScale);
}

function updateKeyboardScale() {
  const viewport = document.getElementById('keyboardViewport');
  if (!viewport || currentLayout === 'grid') return;
  const availableWidth = viewport.clientWidth - 28;
  if (availableWidth > 0) applyKeyboardScale(availableWidth);
}

function applyKeyboardScale(containerWidth) {
  const viewport = document.getElementById('keyboardViewport');
  const keyboard = document.getElementById('keyboardContainer');
  if (!viewport || !keyboard || currentLayout === 'grid') return;

  const usableWidth = Math.max(300, containerWidth - 28);
  const naturalWidth = keyboard.scrollWidth;
  const naturalHeight = keyboard.scrollHeight;
  if (!naturalWidth || !naturalHeight) return;

  const scale = Math.min(1, usableWidth / naturalWidth);
  keyboard.style.transform = scale < 1 ? `scale(${scale.toFixed(4)})` : 'none';
  viewport.style.height = `${Math.ceil(naturalHeight * scale + 36)}px`;
}

function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  const categories = ['全部', ...CATEGORIES];

  container.innerHTML = categories.map(cat => `
    <button type="button" class="category-tab ${cat === state.currentCategory ? 'active' : ''}" data-category="${escapeHtml(cat)}">
      ${escapeHtml(cat)}
    </button>
  `).join('');

  container.querySelectorAll('.category-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.currentCategory = tab.dataset.category;
      renderCategoryTabs();
      renderKeys();
    });
  });
}

function getFilteredKeys() {
  let keys = allKeys;
  if (state.currentCategory !== '全部') {
    keys = keys.filter(k => k.category === state.currentCategory);
  }
  if (state.searchQuery) {
    const query = state.searchQuery.toLowerCase();
    keys = keys.filter(k =>
      k.name.toLowerCase().includes(query) ||
      k.category.toLowerCase().includes(query)
    );
  }
  return keys;
}

function renderKeys() {
  const container = document.getElementById('keysGrid');
  const keys = getFilteredKeys();

  if (keys.length === 0) {
    container.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--color-mid-grey);">没有找到匹配的按键</div>';
    return;
  }

  container.innerHTML = keys.map(key => `
    <button type="button" class="key-btn ${state.blockedKeys.has(key.vkCode) ? 'selected' : ''}"
            data-vk="${key.vkCode}" title="${escapeHtml(key.category)}">
      ${escapeHtml(key.name)}
    </button>
  `).join('');

  container.querySelectorAll('.key-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleKey(parseInt(btn.dataset.vk, 10)));
  });
}

function renderKeyLabel(label) {
  const parts = String(label || '').split(' ');
  if (parts.length === 2 && parts[0].length <= 2 && parts[1].length <= 2) {
    return `<span class="key-secondary">${escapeHtml(parts[1])}</span><span class="key-primary">${escapeHtml(parts[0])}</span>`;
  }
  return `<span class="key-primary">${escapeHtml(label)}</span>`;
}

function getLayoutWidth(units) {
  return units * 43 - 3;
}

function renderKeyboard() {
  const mainContainer = document.getElementById('keyboardMain');
  const numpadContainer = document.getElementById('keyboardNumpad');

  let mainHtml = '';
  keyboardLayout.forEach(row => {
    mainHtml += '<div class="keyboard-row">';
    row.keys.forEach(key => {
      if (key.spacer) {
        mainHtml += `<div class="key-spacer" style="width:${getLayoutWidth(key.width)}px;"></div>`;
      } else {
        const isSelected = state.blockedKeys.has(key.vk);
        const isDimmed = state.searchQuery && !matchesSearch(key.vk, key.label);
        mainHtml += `
          <button type="button" class="kb-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                  data-vk="${key.vk}"
                  style="width:${getLayoutWidth(key.width)}px;${key.height ? `height:${key.height * 42 + (key.height - 1) * 3}px;` : ''}"
                  title="${escapeHtml(getKeyName(key.vk))}">
            ${renderKeyLabel(key.label)}
          </button>
        `;
      }
    });
    mainHtml += '</div>';
  });
  mainContainer.innerHTML = mainHtml;

  let numpadHtml = '';
  numpadLayout.forEach((row, rowIndex) => {
    let column = 1;
    row.keys.forEach(key => {
      if (key.spacer) return;
      const isSelected = state.blockedKeys.has(key.vk);
      const isDimmed = state.searchQuery && !matchesSearch(key.vk, key.label);
      const columnSpan = key.width || 1;
      const rowSpan = key.height || 1;
      numpadHtml += `
        <button type="button" class="kb-key numpad-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                data-vk="${key.vk}"
                style="grid-column:${column} / span ${columnSpan};grid-row:${rowIndex + 1} / span ${rowSpan};"
                title="${escapeHtml(getKeyName(key.vk))}">
          ${renderKeyLabel(key.label)}
        </button>
      `;
      column += columnSpan;
    });
  });
  numpadContainer.innerHTML = numpadHtml;

  document.querySelectorAll('.kb-key').forEach(btn => {
    btn.addEventListener('click', () => toggleKey(parseInt(btn.dataset.vk, 10)));
  });

  requestAnimationFrame(updateKeyboardScale);
}

function matchesSearch(vkCode, label) {
  if (!state.searchQuery) return true;
  const query = state.searchQuery.toLowerCase();
  return getKeyName(vkCode).toLowerCase().includes(query) || String(label || '').toLowerCase().includes(query);
}

function updateKeyboardSelection() {
  document.querySelectorAll('.kb-key').forEach(btn => {
    const vkCode = parseInt(btn.dataset.vk, 10);
    btn.classList.toggle('selected', state.blockedKeys.has(vkCode));
    btn.classList.toggle('dimmed', Boolean(state.searchQuery && !matchesSearch(vkCode, btn.textContent)));
  });
}

function switchLayout(layout) {
  currentLayout = layout;
  const viewport = document.getElementById('keyboardViewport');
  const keysGrid = document.getElementById('keysGrid');
  const categoryTabs = document.getElementById('categoryTabs');
  const numpadContainer = document.getElementById('keyboardNumpad');

  document.querySelectorAll('.layout-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.layout === layout);
  });

  if (layout === 'grid') {
    viewport.style.display = 'none';
    keysGrid.style.display = 'grid';
    categoryTabs.style.display = 'flex';
  } else {
    viewport.style.display = 'flex';
    keysGrid.style.display = 'none';
    categoryTabs.style.display = 'none';
    numpadContainer.style.display = layout === 'full' ? 'grid' : 'none';
    requestAnimationFrame(updateKeyboardScale);
  }
}

function renderSelectedKeys() {
  const container = document.getElementById('selectedKeys');
  const countEl = document.getElementById('selectedCount');
  const clearBtn = document.getElementById('clearBtn');
  const keys = Array.from(state.blockedKeys);
  const combos = state.blockedCombos || [];
  const totalCount = keys.length + combos.length;

  countEl.textContent = totalCount;
  clearBtn.disabled = totalCount === 0;

  if (totalCount === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>未配置屏蔽按键</p>
        <span>点击上方虚拟键帽或常用快捷开关即可添加</span>
      </div>
    `;
    return;
  }

  let html = '';
  if (keys.length > 0) {
    html += `<div class="keys-section"><div class="keys-section-title">单键 (${keys.length})</div><div class="selected-keys-row">`;
    html += keys.sort((a, b) => a - b).map(vk => `
      <div class="selected-key">
        <span>${escapeHtml(getKeyName(vk))}</span>
        <button type="button" class="remove-btn remove-key-btn" data-vk="${vk}" aria-label="删除按键">×</button>
      </div>
    `).join('');
    html += '</div></div>';
  }

  if (combos.length > 0) {
    html += `<div class="keys-section"><div class="keys-section-title">组合键 (${combos.length})</div><div class="selected-keys-row">`;
    html += combos.map((combo, idx) => `
      <div class="selected-key combo-key">
        <span>${escapeHtml(combo.name || formatComboName(combo))}</span>
        <button type="button" class="remove-btn remove-combo-btn" data-combo-index="${idx}" aria-label="删除组合键">×</button>
      </div>
    `).join('');
    html += '</div></div>';
  }

  container.innerHTML = html;
  container.querySelectorAll('.remove-key-btn').forEach(btn => {
    btn.addEventListener('click', () => removeKey(parseInt(btn.dataset.vk, 10)));
  });
  container.querySelectorAll('.remove-combo-btn').forEach(btn => {
    btn.addEventListener('click', () => removeCombo(Number(btn.dataset.comboIndex)));
  });
}

function formatComboName(combo) {
  const parts = [];
  if (combo.modifiers?.ctrl) parts.push('Ctrl');
  if (combo.modifiers?.alt) parts.push('Alt');
  if (combo.modifiers?.shift) parts.push('Shift');
  if (combo.modifiers?.win) parts.push('Win');
  parts.push(getKeyName(Number(combo.key)));
  return parts.join(' + ');
}

const COMBO_MODIFIER_KEYS = new Set([0x10, 0x11, 0x12, 0x5B, 0x5C, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5]);

function openComboDialog() {
  if (!ensureEditableConfiguration()) return;
  const select = document.getElementById('comboKeySelect');
  const keys = allKeys.filter(key => !COMBO_MODIFIER_KEYS.has(key.vkCode));
  select.innerHTML = keys.map(key =>
    `<option value="${key.vkCode}">${escapeHtml(key.category)} · ${escapeHtml(key.name)}</option>`
  ).join('');
  document.querySelectorAll('[name="comboModifier"]').forEach(input => { input.checked = false; });
  document.getElementById('comboDialog').showModal();
  startComboCapture();
}

function closeComboDialog() {
  comboCaptureRequest++;
  window.electronAPI.cancelKeyCapture();
  document.getElementById('comboDialog').close();
}

function modifiersFromMask(mask) {
  return {
    ctrl: Boolean(mask & 1),
    alt: Boolean(mask & 2),
    shift: Boolean(mask & 4),
    win: Boolean(mask & 8)
  };
}

async function startComboCapture() {
  const request = ++comboCaptureRequest;
  const panel = document.getElementById('comboCaptureStatus').parentElement;
  const status = document.getElementById('comboCaptureStatus');
  panel.classList.remove('capture-complete');
  status.textContent = '等待按下组合键...';
  const result = await window.electronAPI.captureKeyInput('combo');
  if (request !== comboCaptureRequest || !document.getElementById('comboDialog').open) return;
  if (!result.success) {
    if (!result.cancelled) status.textContent = result.error || '录入失败，请重试';
    return;
  }
  if (!result.modifiers) {
    status.textContent = '需要至少一个修饰键';
    showToast('组合键需要 Ctrl、Alt、Shift 或 Win', 'warning');
    return;
  }

  const modifiers = modifiersFromMask(result.modifiers);
  document.querySelectorAll('[name="comboModifier"]').forEach(input => {
    input.checked = modifiers[input.value];
  });
  const select = document.getElementById('comboKeySelect');
  if (![...select.options].some(option => Number(option.value) === result.key)) {
    select.insertAdjacentHTML('beforeend', `<option value="${result.key}">${escapeHtml(getKeyName(result.key))}</option>`);
  }
  select.value = String(result.key);
  status.textContent = formatComboName({ modifiers, key: result.key });
  panel.classList.add('capture-complete');
}

function openKeyCaptureDialog() {
  if (!ensureEditableConfiguration()) return;
  capturedSingleKey = null;
  const confirmButton = document.getElementById('keyCaptureConfirmBtn');
  confirmButton.disabled = true;
  confirmButton.textContent = '添加屏蔽';
  document.getElementById('keyCaptureDialog').showModal();
  startSingleKeyCapture();
}

async function startSingleKeyCapture() {
  const request = ++keyCaptureRequest;
  const stage = document.querySelector('.key-capture-stage');
  const status = document.getElementById('keyCaptureStatus');
  stage.classList.remove('capture-complete');
  status.textContent = '请按下需要屏蔽或解除的按键...';
  const result = await window.electronAPI.captureKeyInput('single');
  if (request !== keyCaptureRequest || !document.getElementById('keyCaptureDialog').open) return;
  if (!result.success) {
    if (!result.cancelled) status.textContent = result.error || '录入失败，请重试';
    return;
  }
  capturedSingleKey = result.key;
  const isBlocked = state.blockedKeys.has(result.key);
  status.textContent = getKeyName(result.key);
  stage.classList.add('capture-complete');
  const confirmButton = document.getElementById('keyCaptureConfirmBtn');
  confirmButton.disabled = false;
  confirmButton.textContent = isBlocked ? '移除屏蔽' : '添加屏蔽';
}

function closeKeyCaptureDialog() {
  keyCaptureRequest++;
  window.electronAPI.cancelKeyCapture();
  capturedSingleKey = null;
  document.getElementById('keyCaptureDialog').close();
}

function confirmCapturedKey(event) {
  event.preventDefault();
  if (!Number.isInteger(capturedSingleKey)) return;
  const key = capturedSingleKey;
  closeKeyCaptureDialog();
  toggleKey(key);
}

function comboSignature(combo) {
  const m = combo.modifiers || {};
  return `${Boolean(m.ctrl)}:${Boolean(m.alt)}:${Boolean(m.shift)}:${Boolean(m.win)}:${Number(combo.key)}`;
}

async function addCombo(event) {
  event.preventDefault();
  comboCaptureRequest++;
  await window.electronAPI.cancelKeyCapture();
  const modifiers = { ctrl: false, alt: false, shift: false, win: false };
  document.querySelectorAll('[name="comboModifier"]:checked').forEach(input => {
    modifiers[input.value] = true;
  });
  if (!Object.values(modifiers).some(Boolean)) {
    showToast('请至少选择一个修饰键', 'error');
    return;
  }

  const key = Number(document.getElementById('comboKeySelect').value);
  const combo = { modifiers, key };
  combo.name = formatComboName(combo);
  if (state.blockedCombos.some(item => comboSignature(item) === comboSignature(combo))) {
    showToast('该组合键已经存在', 'error');
    return;
  }

  state.blockedCombos = [...state.blockedCombos, combo];
  markPresetModified();
  debouncedSaveBlockedCombos();
  closeComboDialog();
  renderQuickBlockBar();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateStatus();
  updateGlobalControlBar();
  showToast(`已添加 ${combo.name}`, 'success');
}

function removeCombo(index) {
  if (!ensureEditableConfiguration()) return;
  if (!Number.isInteger(index) || index < 0 || index >= state.blockedCombos.length) return;
  state.blockedCombos = state.blockedCombos.filter((_, itemIndex) => itemIndex !== index);
  markPresetModified();
  debouncedSaveBlockedCombos();
  renderQuickBlockBar();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateStatus();
  updateGlobalControlBar();
}

function toggleKey(vkCode) {
  if (!ensureEditableConfiguration()) return;
  markPresetModified();
  if (state.blockedKeys.has(vkCode)) state.blockedKeys.delete(vkCode);
  else state.blockedKeys.add(vkCode);
  debouncedSaveBlockedKeys();
  renderQuickBlockBar();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateGlobalControlBar();
}

function removeKey(vkCode) {
  if (!ensureEditableConfiguration()) return;
  markPresetModified();
  state.blockedKeys.delete(vkCode);
  debouncedSaveBlockedKeys();
  renderQuickBlockBar();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateGlobalControlBar();
}

async function saveBlockedKeys() {
  await window.electronAPI.setBlockedKeys(Array.from(state.blockedKeys), state.draftSourcePreset);
  updateStatus();
}

const debouncedSaveBlockedKeys = debounce(() => { saveBlockedKeys(); }, 250);
const debouncedSaveBlockedCombos = debounce(() => {
  window.electronAPI.setBlockedCombos(state.blockedCombos, state.draftSourcePreset);
}, 250);

/* ============================================================
   状态徽标 & 拦截模式
   ============================================================ */
function updateStatus() {
  const badge = document.getElementById('statusBadge');
  const statusText = badge.querySelector('.status-text');
  badge.classList.remove('active');
  const hasBlocking = state.blockedKeys.size > 0 || (state.blockedCombos && state.blockedCombos.length > 0);

  if (state.globalMode && state.hookActive && hasBlocking) {
    badge.classList.add('active');
    statusText.textContent = '拦截已开启';
  } else if (state.autoMode && state.hookActive && hasBlocking) {
    badge.classList.add('active');
    statusText.textContent = '游戏中拦截';
  } else if (state.autoMode && state.detectorStatus.currentProcess) {
    statusText.textContent = '钩子未启动';
  } else if (state.autoMode && state.detectorStatus.lastError) {
    statusText.textContent = '检测失败';
  } else if (state.autoMode) {
    statusText.textContent = '等待游戏';
  } else if (state.globalMode && !state.hookActive) {
    statusText.textContent = '钩子未启动';
  } else if (state.globalMode) {
    statusText.textContent = '未配置按键';
  } else {
    statusText.textContent = '待机中';
  }
}

function getCurrentMode() {
  if (state.globalMode) return 'on';
  if (state.autoMode) return 'auto';
  return 'off';
}

function updateModeSegmented() {
  const currentMode = getCurrentMode();
  document.querySelectorAll('.mode-option').forEach(btn => {
    const isActive = btn.dataset.mode === currentMode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', String(isActive));
  });
}

function updateInterceptStatus() {
  const statusEl = document.getElementById('interceptStatus');
  const iconEl = statusEl.querySelector('.intercept-status-icon');
  const textEl = statusEl.querySelector('.intercept-status-text');

  if (state.globalMode && state.hookActive) {
    statusEl.classList.add('running');
    iconEl.textContent = '●';
    textEl.textContent = state.closeToTray
      ? '拦截已开启，全局即时生效（点 × 隐藏到托盘保持拦截，彻底退出请右键托盘）'
      : '拦截已开启，全局即时生效（关闭窗口将直接退出并停止拦截）';
  } else if (state.autoMode && state.hookActive) {
    statusEl.classList.add('running');
    iconEl.textContent = '●';
    textEl.textContent = `已检测到 ${state.detectorStatus.currentProcess || '游戏'}，自动拦截生效中`;
  } else if (state.autoMode && state.detectorStatus.currentProcess) {
    statusEl.classList.remove('running');
    iconEl.textContent = '!';
    textEl.textContent = '已检测到游戏，但键盘钩子未启动';
  } else if (state.autoMode) {
    statusEl.classList.remove('running');
    if (state.detectorStatus.lastError) {
      iconEl.textContent = '!';
      textEl.textContent = '游戏进程检测失败，当前保持不拦截';
    } else {
      iconEl.textContent = '◌';
      textEl.textContent = state.detectorStatus.targetProcesses?.length
        ? `等待游戏主程序（启动器界面不拦截）：${state.detectorStatus.targetProcesses.join(', ')}`
        : '当前预设未绑定游戏进程，请在预设中编辑关联 .exe';
    }
  } else if (state.globalMode) {
    statusEl.classList.remove('running');
    iconEl.textContent = '!';
    textEl.textContent = '拦截已开启，但键盘钩子未启动';
  } else {
    statusEl.classList.remove('running');
    iconEl.textContent = '○';
    textEl.textContent = '拦截已关闭，所有按键正常工作';
  }
}

function applySyncedSnapshot(snapshot) {
  if (!snapshot) return;
  if (Array.isArray(snapshot.presets)) allPresets = snapshot.presets;
  state.blockedKeys = new Set(snapshot.blockedKeys || []);
  state.blockedCombos = snapshot.blockedCombos || [];
  state.autoMode = Boolean(snapshot.autoMode);
  state.globalMode = Boolean(snapshot.globalMode);
  state.currentPreset = snapshot.currentPreset || null;
  state.draftSourcePreset = snapshot.draftSourcePreset || null;
  state.hookActive = Boolean(snapshot.hookActive);
  state.detectorStatus = snapshot.detectorStatus || state.detectorStatus;
  if (typeof snapshot.closeToTray === 'boolean') state.closeToTray = snapshot.closeToTray;
  if (typeof snapshot.deltaToolsEnabled === 'boolean') state.deltaToolsEnabled = snapshot.deltaToolsEnabled;
  if (typeof snapshot.overlayEnabled === 'boolean') state.overlayEnabled = snapshot.overlayEnabled;
  if (typeof snapshot.overlayAlwaysOnTop === 'boolean') state.overlayAlwaysOnTop = snapshot.overlayAlwaysOnTop;
  if (typeof snapshot.overlayShowStatus === 'boolean') state.overlayShowStatus = snapshot.overlayShowStatus;
  if (snapshot.overlayContext) state.overlayContext = snapshot.overlayContext;
  if (Array.isArray(snapshot.favoriteGunCodes)) state.favoriteGunCodes = new Set(snapshot.favoriteGunCodes);

  updateSavedSnapshot();
  syncSettingsControls();
  applyExtensionVisibility();
  updateOverlayControls();
  updateOverlayContentMode();
  updateModeSegmented();
  renderPresets();
  renderQuickBlockBar();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  updatePresetTag();
  updateStatus();
  updateInterceptStatus();
  updateGlobalControlBar();
}

function setupStatusListeners() {
  window.electronAPI.onHookStatusChanged((status) => {
    state.hookActive = Boolean(status?.active);
    updateStatus();
    updateInterceptStatus();
  });
  window.electronAPI.onGameDetected((processName) => {
    state.detectorStatus = { ...state.detectorStatus, detecting: true, currentProcess: processName };
    showToast(`检测到游戏：${processName}，自动拦截已启用`, 'success');
    updateStatus();
    updateInterceptStatus();
  });
  window.electronAPI.onGameExited(() => {
    state.detectorStatus = { ...state.detectorStatus, currentProcess: null };
    showToast('游戏已退出，按键拦截已解除', 'success');
    updateStatus();
    updateInterceptStatus();
  });
  if (typeof window.electronAPI.onStateSynced === 'function') {
    window.electronAPI.onStateSynced(applySyncedSnapshot);
  }
}

const toastQueue = [];
let toastShowing = false;

function showToast(message, type = 'success') {
  toastQueue.push({ message, type });
  processToastQueue();
}

function processToastQueue() {
  if (toastShowing || toastQueue.length === 0) return;
  const { message, type } = toastQueue.shift();
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  toastShowing = true;
  setTimeout(() => {
    toast.classList.remove('show');
    toastShowing = false;
    setTimeout(processToastQueue, 180);
  }, 2400);
}

/* ============================================================
   事件绑定
   ============================================================ */
function bindEvents() {
  document.getElementById('createPresetBtn').addEventListener('click', () => openPresetDialog());

  const presetSearchInput = document.getElementById('presetSearchInput');
  presetSearchInput.addEventListener('input', debounce((e) => {
    state.presetSearchQuery = e.target.value;
    renderPresets();
  }, 140));

  document.querySelectorAll('[data-preset-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.presetFilter = btn.dataset.presetFilter;
      document.querySelectorAll('[data-preset-filter]').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderPresets();
    });
  });

  document.getElementById('saveCurrentPresetBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('saveDraftPresetBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('saveKeyConfigBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('revertKeyConfigBtn').addEventListener('click', revertUnsavedKeyChanges);

  document.getElementById('presetForm').addEventListener('submit', saveUserPreset);
  document.getElementById('presetDialogClose').addEventListener('click', closePresetDialog);
  document.getElementById('presetCancelBtn').addEventListener('click', closePresetDialog);
  document.getElementById('presetDialog').addEventListener('close', handlePresetDialogClosed);

  // 进程拾取器事件
  document.getElementById('pickProcessBtn').addEventListener('click', async () => {
    const panel = document.getElementById('processPickerPanel');
    const willOpen = panel.hidden;
    panel.hidden = !willOpen;
    if (willOpen) await loadRunningProcesses(false);
  });
  document.getElementById('refreshProcessesBtn').addEventListener('click', () => loadRunningProcesses(true));
  document.getElementById('showSystemProcessesToggle').addEventListener('change', renderProcessPickerList);
  document.getElementById('processPickerSearch').addEventListener('input', debounce(renderProcessPickerList, 120));
  document.getElementById('presetProcessNamesInput').addEventListener('input', () => {
    if (!document.getElementById('processPickerPanel').hidden) renderProcessPickerList();
  });

  document.getElementById('deletePresetDialogClose').addEventListener('click', closeDeletePresetDialog);
  document.getElementById('deletePresetCancelBtn').addEventListener('click', closeDeletePresetDialog);
  document.getElementById('deletePresetConfirmBtn').addEventListener('click', confirmDeleteUserPreset);
  document.getElementById('deletePresetDialog').addEventListener('close', handleDeletePresetDialogClosed);

  document.getElementById('unsavedConfigCancelBtn').addEventListener('click', closeUnsavedConfigDialog);
  document.getElementById('unsavedConfigSaveBtn').addEventListener('click', saveConfigBeforeTabSwitch);
  document.getElementById('unsavedConfigDiscardBtn').addEventListener('click', discardConfigBeforeTabSwitch);
  document.getElementById('unsavedConfigDialog').addEventListener('close', handleUnsavedConfigDialogClosed);

  document.getElementById('addComboBtn').addEventListener('click', openComboDialog);
  document.getElementById('captureKeyBtn').addEventListener('click', openKeyCaptureDialog);
  document.getElementById('comboForm').addEventListener('submit', addCombo);
  document.getElementById('comboDialogClose').addEventListener('click', closeComboDialog);
  document.getElementById('comboCancelBtn').addEventListener('click', closeComboDialog);
  document.getElementById('recaptureComboBtn').addEventListener('click', startComboCapture);
  document.getElementById('keyCaptureForm').addEventListener('submit', confirmCapturedKey);
  document.getElementById('keyCaptureDialogClose').addEventListener('click', closeKeyCaptureDialog);
  document.getElementById('keyCaptureCancelBtn').addEventListener('click', closeKeyCaptureDialog);
  document.getElementById('comboDialog').addEventListener('cancel', event => {
    event.preventDefault();
    closeComboDialog();
  });
  document.getElementById('keyCaptureDialog').addEventListener('cancel', event => {
    event.preventDefault();
    closeKeyCaptureDialog();
  });

  // 模式切换
  let modeSwitching = false;
  async function switchMode(newMode) {
    if (modeSwitching || newMode === getCurrentMode()) return;
    modeSwitching = true;
    document.querySelectorAll('.mode-option').forEach(btn => { btn.disabled = true; });
    try {
      const currentMode = getCurrentMode();
      let result;
      if (newMode === 'auto') result = await window.electronAPI.toggleAutoMode(true);
      else if (newMode === 'on') result = await window.electronAPI.toggleGlobalMode(true);
      else if (currentMode === 'auto') result = await window.electronAPI.toggleAutoMode(false);
      else result = await window.electronAPI.toggleGlobalMode(false);

      if (result) {
        state.globalMode = Boolean(result.globalMode);
        state.autoMode = Boolean(result.autoMode);
        state.hookActive = Boolean(result.hookActive);
        state.detectorStatus = result.detectorStatus || state.detectorStatus;
        updateInterceptStatus();
        updateStatus();
        updateModeSegmented();

        if (newMode === 'on') {
          showToast(result.hookActive ? '按键拦截已开启' : '拦截已开启，但键盘钩子安装失败', result.hookActive ? 'success' : 'error');
        } else if (newMode === 'auto') {
          if (state.detectorStatus.lastError) {
            showToast('进程检测失败，已保持不拦截', 'error');
          } else if (!state.detectorStatus.targetProcesses?.length) {
            showToast('当前预设未绑定游戏进程，请在预设中编辑关联 .exe', 'warning');
          } else if (state.detectorStatus.currentProcess && result.hookActive) {
            showToast('已检测到游戏，自动拦截已开启', 'success');
          } else {
            showToast('已切换到“游戏运行时”模式，等待目标进程', 'success');
          }
        } else {
          showToast('按键拦截已关闭', 'success');
        }
      }
    } catch (error) {
      showToast('切换模式失败', 'error');
    } finally {
      modeSwitching = false;
      document.querySelectorAll('.mode-option').forEach(btn => { btn.disabled = false; });
    }
  }

  const modeOptions = Array.from(document.querySelectorAll('.mode-option'));
  modeOptions.forEach((btn, index) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchMode(btn.dataset.mode);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = modeOptions[(index + 1) % modeOptions.length];
        next.focus();
        switchMode(next.dataset.mode);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = modeOptions[(index - 1 + modeOptions.length) % modeOptions.length];
        prev.focus();
        switchMode(prev.dataset.mode);
      }
    });
  });

  // 设置项开关
  const autoStartToggle = document.getElementById('autoStartToggle');
  autoStartToggle.addEventListener('change', async () => {
    const enabled = autoStartToggle.checked;
    autoStartToggle.disabled = true;
    try {
      const result = await window.electronAPI.toggleAutoStart(enabled);
      state.autoStart = Boolean(result.autoStart);
      autoStartToggle.checked = state.autoStart;
      if (!result.success) showToast(result.error || '开机自启设置失败', 'error');
      else showToast(state.autoStart ? '已设置开机自启' : '已取消开机自启', 'success');
    } catch (error) {
      autoStartToggle.checked = state.autoStart;
      showToast(error.message || '开机自启设置失败', 'error');
    } finally {
      autoStartToggle.disabled = false;
    }
  });

  const closeToTrayToggle = document.getElementById('closeToTrayToggle');
  if (closeToTrayToggle) {
    closeToTrayToggle.addEventListener('change', async () => {
      state.closeToTray = closeToTrayToggle.checked;
      await window.electronAPI.setCloseToTray(state.closeToTray);
      updateInterceptStatus();
      showToast(
        state.closeToTray
          ? '关闭窗口将隐藏到托盘并保持拦截，彻底退出请右键托盘'
          : '关闭窗口将直接退出并停止拦截',
        'success'
      );
    });
  }

  const deltaToolsToggle = document.getElementById('deltaToolsToggle');
  if (deltaToolsToggle) {
    deltaToolsToggle.addEventListener('change', async () => {
      state.deltaToolsEnabled = deltaToolsToggle.checked;
      const result = await window.electronAPI.setDeltaToolsEnabled(state.deltaToolsEnabled);
      if (result?.overlayContext) state.overlayContext = result.overlayContext;
      applyExtensionVisibility();
      updateOverlayContentMode();
      showToast(state.deltaToolsEnabled ? '已开启三角洲行动工具箱' : '已关闭扩展，界面已切换为纯净通用模式', 'success');
    });
  }

  const overlayEnabledToggle = document.getElementById('overlayEnabledToggle');
  overlayEnabledToggle.addEventListener('change', async () => {
    state.overlayEnabled = overlayEnabledToggle.checked;
    await window.electronAPI.setOverlayEnabled(state.overlayEnabled);
    updateOverlayControls();
    updateOverlayContentMode();
    showToast(state.overlayEnabled ? '桌面悬浮窗已开启' : '桌面悬浮窗已隐藏', 'success');
  });

  const overlayShowStatusToggle = document.getElementById('overlayShowStatusToggle');
  if (overlayShowStatusToggle) {
    overlayShowStatusToggle.addEventListener('change', async () => {
      state.overlayShowStatus = overlayShowStatusToggle.checked;
      const result = await window.electronAPI.setOverlayShowStatus(state.overlayShowStatus);
      if (result?.overlayContext) state.overlayContext = result.overlayContext;
      showToast(state.overlayShowStatus ? '通用悬浮窗将显示拦截状态' : '通用悬浮窗仅显示时间', 'success');
    });
  }

  document.querySelectorAll('[data-overlay-mode]').forEach(button => {
    button.addEventListener('click', async () => {
      state.overlayContentMode = button.dataset.overlayMode;
      state.overlayContext = await window.electronAPI.setOverlayContentMode(state.overlayContentMode);
      updateOverlayContentMode();
    });
  });

  const overlayTopmostToggle = document.getElementById('overlayTopmostToggle');
  overlayTopmostToggle.addEventListener('change', async () => {
    state.overlayAlwaysOnTop = overlayTopmostToggle.checked;
    await window.electronAPI.setOverlayAlwaysOnTop(state.overlayAlwaysOnTop);
    showToast(state.overlayAlwaysOnTop ? '悬浮窗已设为始终置顶' : '已取消始终置顶', 'success');
  });

  document.getElementById('adjustOverlayPositionBtn').addEventListener('click', async () => {
    await window.electronAPI.startOverlayPositioning();
    showToast('请拖动悬浮窗，完成后点击悬浮窗上的“完成”', 'success');
  });

  document.querySelectorAll('[data-overlay-position]').forEach(button => {
    button.addEventListener('click', async () => {
      await window.electronAPI.setOverlayPosition(button.dataset.overlayPosition);
    });
  });

  const lightnessRange = document.getElementById('overlayLightnessRange');
  const opacityRange = document.getElementById('overlayOpacityRange');
  const updateOverlayAppearance = debounce(async () => {
    state.overlayAppearance = {
      lightness: Number(lightnessRange.value),
      opacity: Number(opacityRange.value)
    };
    await window.electronAPI.setOverlayAppearance(state.overlayAppearance);
  }, 80);
  lightnessRange.addEventListener('input', () => {
    document.getElementById('overlayLightnessValue').textContent = lightnessRange.value;
    updateOverlayAppearance();
  });
  opacityRange.addEventListener('input', () => {
    document.getElementById('overlayOpacityValue').textContent = `${opacityRange.value}%`;
    updateOverlayAppearance();
  });

  window.electronAPI.onOverlayContext(context => {
    state.overlayContext = context;
    updateOverlayContentMode();
  });

  // 导入导出
  document.getElementById('exportConfigBtn').addEventListener('click', async () => {
    const btn = document.getElementById('exportConfigBtn');
    btn.disabled = true;
    try {
      const result = await window.electronAPI.exportConfig();
      if (result.success) showToast('配置导出成功', 'success');
      else if (!result.canceled) showToast(`导出失败：${result.error}`, 'error');
    } catch (_) {
      showToast('导出失败', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('importConfigBtn').addEventListener('click', async () => {
    const btn = document.getElementById('importConfigBtn');
    btn.disabled = true;
    try {
      const result = await window.electronAPI.importConfig();
      if (result.success) {
        state.blockedKeys = new Set(result.config.blockedKeys || []);
        state.blockedCombos = result.config.blockedCombos || [];
        if (typeof result.config.closeToTray === 'boolean') state.closeToTray = result.config.closeToTray;
        if (typeof result.config.deltaToolsEnabled === 'boolean') state.deltaToolsEnabled = result.config.deltaToolsEnabled;
        if (typeof result.config.overlayShowStatus === 'boolean') state.overlayShowStatus = result.config.overlayShowStatus;
        if (Array.isArray(result.config.favoriteGunCodes)) state.favoriteGunCodes = new Set(result.config.favoriteGunCodes);
        updateSavedSnapshot();
        syncSettingsControls();
        applyExtensionVisibility();
        allPresets = await window.electronAPI.getAllPresets();
        renderPresets();
        renderQuickBlockBar();
        renderKeys();
        updateKeyboardSelection();
        renderSelectedKeys();
        updateStatus();
        updatePresetTag();
        renderGunCodes();
        showToast(`配置导入成功（${result.imported} 项）`, 'success');
      } else if (!result.canceled) {
        showToast(`导入失败：${result.error}`, 'error');
      }
    } catch (_) {
      showToast('导入失败', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // 按键搜索 & 布局切换 & 清空
  document.getElementById('searchInput').addEventListener('input', debounce((e) => {
    state.searchQuery = e.target.value;
    renderKeys();
    updateKeyboardSelection();
  }, 140));

  document.querySelectorAll('.layout-btn').forEach(btn => {
    btn.addEventListener('click', () => switchLayout(btn.dataset.layout));
  });

  document.getElementById('clearBtn').addEventListener('click', () => {
    if (!ensureEditableConfiguration()) return;
    if (state.blockedKeys.size === 0 && state.blockedCombos.length === 0) {
      showToast('当前没有可清空的屏蔽按键', 'warning');
      return;
    }
    document.getElementById('clearConfigDialog').showModal();
  });

  document.getElementById('clearConfigDialogClose').addEventListener('click', () => document.getElementById('clearConfigDialog').close());
  document.getElementById('clearConfigCancelBtn').addEventListener('click', () => document.getElementById('clearConfigDialog').close());
  document.getElementById('clearConfigConfirmBtn').addEventListener('click', async () => {
    const confirmBtn = document.getElementById('clearConfigConfirmBtn');
    confirmBtn.disabled = true;
    markPresetModified();
    state.blockedKeys = new Set();
    state.blockedCombos = [];
    await saveBlockedKeys();
    await window.electronAPI.setBlockedCombos([], state.draftSourcePreset);
    renderQuickBlockBar();
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    renderPresets();
    updatePresetTag();
    updateSaveButtonState();
    updateGlobalControlBar();
    document.getElementById('clearConfigDialog').close();
    confirmBtn.disabled = false;
    showToast('已清空所有屏蔽按键');
  });

  // 改枪码筛选事件
  const gunCodeSearchInput = document.getElementById('gunCodeSearchInput');
  if (gunCodeSearchInput) {
    gunCodeSearchInput.addEventListener('input', debounce((e) => {
      state.gunCodeSearchQuery = e.target.value;
      renderGunCodes();
    }, 180));
  }

  const favoriteOnlyBtn = document.getElementById('favoriteOnlyBtn');
  if (favoriteOnlyBtn) {
    favoriteOnlyBtn.addEventListener('click', () => {
      state.gunCodeFavoriteOnly = !state.gunCodeFavoriteOnly;
      favoriteOnlyBtn.classList.toggle('active', state.gunCodeFavoriteOnly);
      favoriteOnlyBtn.setAttribute('aria-pressed', String(state.gunCodeFavoriteOnly));
      renderGunCodes();
    });
  }

  const weaponFilterSelect = document.getElementById('weaponFilterSelect');
  if (weaponFilterSelect) {
    weaponFilterSelect.addEventListener('change', (e) => {
      state.gunCodeWeaponFilter = e.target.value;
      renderGunCodes();
    });
  }

  const streamerFilterSelect = document.getElementById('streamerFilterSelect');
  if (streamerFilterSelect) {
    streamerFilterSelect.addEventListener('change', (e) => {
      state.gunCodeStreamerFilter = e.target.value;
      renderGunCodes();
    });
  }

  const resetBtn = document.getElementById('resetGunCodeFiltersBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.gunCodeCurrentCategory = 'all';
      state.gunCodeSearchQuery = '';
      state.gunCodeWeaponFilter = '';
      state.gunCodeStreamerFilter = '';
      state.gunCodeFavoriteOnly = false;
      if (gunCodeSearchInput) gunCodeSearchInput.value = '';
      if (favoriteOnlyBtn) {
        favoriteOnlyBtn.classList.remove('active');
        favoriteOnlyBtn.setAttribute('aria-pressed', 'false');
      }
      renderGunCodeCategories();
      renderGunCodeFilters();
      renderGunCodes();
      showToast('已重置筛选条件', 'success');
    });
  }

  updatePresetTag();

  // 外链跳转安全兜底：Electron 环境仅调用 shell.openExternal，禁止 location.href
  (function bindExternalLinksFallback() {
    const FALLBACK_URLS = {
      '外设编号数据库': 'https://sjz.upx8.com/gqm.html',
      'sjz.upx8': 'https://sjz.upx8.com/gqm.html',
      'deltagamehub': 'https://deltagamehub.com/weapons/build-codes'
    };

    function openInNewTab(url) {
      if (!url || typeof url !== 'string') return;
      const isElectron = typeof window.electronAPI !== 'undefined' && window.electronAPI !== null;
      if (isElectron) {
        if (typeof window.electronAPI.openExternalLink === 'function') {
          try {
            const ret = window.electronAPI.openExternalLink(url);
            if (ret && typeof ret.then === 'function') {
              ret.catch(() => {
                try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (__) {}
              });
            }
            return;
          } catch (_) {}
        }
        try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (__) {}
        return;
      }
      try {
        window.open(url, '_blank', 'noopener,noreferrer');
      } catch (_) {}
    }

    function resolveUrl(linkEl) {
      const url = (linkEl?.dataset?.externalLink) || linkEl?.getAttribute?.('href');
      if (url && /^https?:/i.test(url)) return url;
      const text = (linkEl?.innerText || linkEl?.textContent || '').toLowerCase();
      for (const key in FALLBACK_URLS) {
        if (text.includes(key.toLowerCase())) return FALLBACK_URLS[key];
      }
      return null;
    }

    document.addEventListener('click', (ev) => {
      if (!ev?.target) return;
      const linkEl = ev.target.closest?.('.source-link, a.source-link, [data-external-link], a[href^="http"]');
      if (!linkEl) return;
      const url = resolveUrl(linkEl);
      if (!url) return;
      ev.preventDefault();
      try { ev.stopImmediatePropagation(); } catch (_) {}
      try { ev.stopPropagation(); } catch (_) {}
      openInNewTab(url);
    }, true);
  })();
}

/* ============================================================
   改枪码模块（收藏置顶 + 整行点击复制 + 分类联动武器下拉）
   ============================================================ */
function initGunCodesModule() {
  renderGunCodeStats();
  renderGunCodeCategories();
  renderGunCodeFilters();
  renderGunCodes();
}

function renderGunCodeStats() {
  const totalEl = document.getElementById('totalCodesCount');
  const weaponsEl = document.getElementById('totalWeaponsCount');
  const streamersEl = document.getElementById('totalStreamersCount');
  if (totalEl) totalEl.textContent = state.gunCodes.length;
  if (weaponsEl) weaponsEl.textContent = new Set(state.gunCodes.map(c => c.weapon)).size;
  if (streamersEl) streamersEl.textContent = new Set(state.gunCodes.map(c => c.streamer)).size;
}

function renderGunCodeCategories() {
  const container = document.getElementById('gunCodeCategories');
  if (!container) return;

  container.innerHTML = state.gunCodeCategories.map(cat => `
    <button type="button" class="gun-cat-btn ${state.gunCodeCurrentCategory === cat.id ? 'active' : ''}"
            data-gun-cat="${escapeHtml(cat.id)}">
      <span>${escapeHtml(cat.name)}</span>
      <span class="gun-cat-count">${
        cat.id === 'all'
          ? state.gunCodes.length
          : state.gunCodes.filter(c => c.weaponCategory === cat.id).length
      }</span>
    </button>
  `).join('');

  container.querySelectorAll('.gun-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.gunCodeCurrentCategory = btn.dataset.gunCat;
      renderGunCodeCategories();
      renderGunCodeFilters();
      renderGunCodes();
    });
  });
}

function renderGunCodeFilters() {
  const weaponSelect = document.getElementById('weaponFilterSelect');
  const streamerSelect = document.getElementById('streamerFilterSelect');

  if (weaponSelect) {
    const scopedCodes = state.gunCodeCurrentCategory && state.gunCodeCurrentCategory !== 'all'
      ? state.gunCodes.filter(c => c.weaponCategory === state.gunCodeCurrentCategory)
      : state.gunCodes;
    const weapons = [...new Set(scopedCodes.map(c => c.weapon))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    if (state.gunCodeWeaponFilter && !weapons.includes(state.gunCodeWeaponFilter)) {
      state.gunCodeWeaponFilter = '';
    }
    weaponSelect.innerHTML = '<option value="">全部武器</option>' +
      weapons.map(w => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('');
    weaponSelect.value = state.gunCodeWeaponFilter;
  }

  if (streamerSelect && state.streamerList.length > 0) {
    streamerSelect.innerHTML = '<option value="">全部来源</option>' +
      state.streamerList.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
    streamerSelect.value = state.gunCodeStreamerFilter;
  }
}

function getFilteredGunCodes() {
  let codes = state.gunCodes;
  if (state.gunCodeCurrentCategory && state.gunCodeCurrentCategory !== 'all') {
    codes = codes.filter(c => c.weaponCategory === state.gunCodeCurrentCategory);
  }
  if (state.gunCodeWeaponFilter) {
    codes = codes.filter(c => c.weapon === state.gunCodeWeaponFilter);
  }
  if (state.gunCodeStreamerFilter) {
    codes = codes.filter(c => c.streamer === state.gunCodeStreamerFilter);
  }
  if (state.gunCodeFavoriteOnly) {
    codes = codes.filter(c => state.favoriteGunCodes.has(c.id));
  }
  const query = state.gunCodeSearchQuery.toLowerCase().trim();
  if (query) {
    codes = codes.filter(c =>
      (c.weapon || '').toLowerCase().includes(query) ||
      (c.streamer || '').toLowerCase().includes(query) ||
      (c.code || '').toLowerCase().includes(query) ||
      (c.description || '').toLowerCase().includes(query) ||
      (c.tags && c.tags.some(t => t.toLowerCase().includes(query)))
    );
  }

  // 收藏的改枪码自动置顶
  return [...codes].sort((a, b) => {
    const aFav = state.favoriteGunCodes.has(a.id) ? 1 : 0;
    const bFav = state.favoriteGunCodes.has(b.id) ? 1 : 0;
    return bFav - aFav;
  });
}

async function toggleFavoriteGunCode(id) {
  if (!id) return;
  if (state.favoriteGunCodes.has(id)) {
    state.favoriteGunCodes.delete(id);
    showToast('已取消收藏', 'success');
  } else {
    state.favoriteGunCodes.add(id);
    showToast('已收藏并置顶', 'success');
  }
  if (typeof window.electronAPI.setFavoriteGunCodes === 'function') {
    await window.electronAPI.setFavoriteGunCodes(Array.from(state.favoriteGunCodes));
  }
  renderGunCodes();
}

function renderGunCodes() {
  const container = document.getElementById('gunCodesGrid');
  const countBadge = document.getElementById('gunCodesCount');
  const favBadge = document.getElementById('favoriteCountBadge');
  if (favBadge) favBadge.textContent = state.favoriteGunCodes.size;
  if (!container) return;

  const codes = getFilteredGunCodes();
  if (countBadge) countBadge.textContent = codes.length;

  if (codes.length === 0) {
    container.innerHTML = `
      <div class="guncodes-empty">
        <p>${state.gunCodeFavoriteOnly ? '还没有收藏符合条件的改枪码' : '没有找到匹配的改枪码'}</p>
        <span>试试切换分类、关键词或点击“重置筛选”</span>
      </div>
    `;
    return;
  }

  container.innerHTML = codes.map(renderGunCodeCard).join('');

  container.querySelectorAll('.fav-gun-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavoriteGunCode(btn.dataset.id);
    });
  });

  // 整块改枪码区域点击即可一键复制
  container.querySelectorAll('.guncode-box').forEach(box => {
    box.addEventListener('click', async () => {
      await copyGunCode(box.dataset.code, box.dataset.id);
    });
  });
}

function renderGunCodeCard(code) {
  const platformLabel = state.platformNames[code.platform] || code.platform;
  const isFav = state.favoriteGunCodes.has(code.id);
  const tagsHtml = (code.tags && code.tags.length > 0)
    ? code.tags.slice(0, 4).map(tag => `<span class="gun-tag">${escapeHtml(tag)}</span>`).join('')
    : '';

  return `
    <article class="guncode-card ${isFav ? 'favorited' : ''}" data-gun-id="${escapeHtml(code.id)}">
      <div class="guncode-card-header">
        <div class="guncode-title-group">
          <span class="gun-weapon-badge">${escapeHtml(code.weapon)}</span>
          <span class="gun-platform-badge">${escapeHtml(platformLabel)}</span>
        </div>
        <button type="button" class="fav-gun-btn ${isFav ? 'active' : ''}" data-id="${escapeHtml(code.id)}"
                title="${isFav ? '取消收藏' : '收藏并置顶'}" aria-label="${isFav ? '取消收藏' : '收藏'}">
          ${isFav ? '★' : '☆'}
        </button>
      </div>

      <div class="guncode-meta-line">
        <span class="streamer-name">${escapeHtml(code.streamer)}</span>
        <span class="guncode-date">${escapeHtml(code.lastVerified || '')}</span>
      </div>

      <p class="guncode-desc">${escapeHtml(code.description)}</p>
      ${tagsHtml ? `<div class="gun-tags-row">${tagsHtml}</div>` : ''}

      <div class="guncode-box" data-code="${escapeHtml(code.code)}" data-id="${escapeHtml(code.id)}" title="点击即可复制改枪码">
        <code class="guncode-text">${escapeHtml(code.code)}</code>
        <button type="button" class="copy-gun-code-btn" data-id="${escapeHtml(code.id)}" aria-label="复制改枪码">复制</button>
      </div>
    </article>
  `;
}

async function copyGunCode(codeString, elementId) {
  const updateCopiedUI = () => {
    const btn = document.querySelector(`.copy-gun-code-btn[data-id="${elementId}"]`);
    if (!btn) return;
    btn.classList.add('copied');
    btn.textContent = '已复制 ✓';
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.textContent = '复制';
    }, 1800);
  };

  try {
    await navigator.clipboard.writeText(codeString);
    updateCopiedUI();
    showToast(`改枪码已复制：${codeString}`, 'success');
  } catch (_) {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = codeString;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      updateCopiedUI();
      showToast(`改枪码已复制：${codeString}`, 'success');
    } catch (fallbackErr) {
      showToast('复制失败，请手动复制', 'error');
      console.error('复制失败:', fallbackErr);
    }
  }
}
