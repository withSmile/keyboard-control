let state = {
  blockedKeys: new Set(),
  blockedCombos: [],
  autoStart: false,
  autoMode: false,
  globalMode: false,
  hookActive: false,
  detectorStatus: { detecting: false, currentProcess: null, targetProcesses: [], lastError: null },
  overlayEnabled: true,
  overlayAlwaysOnTop: true,
  overlayAppearance: { lightness: 27, opacity: 78 },
  overlayContentMode: 'auto',
  overlayContext: null,
  currentPreset: null,
  draftSourcePreset: null,
  currentCategory: '全部',
  searchQuery: '',
  presetSearchQuery: '',
  // 改枪码模块状态
  gunCodes: [],
  gunCodeCategories: [],
  weaponList: [],
  streamerList: [],
  platformNames: {},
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

document.addEventListener('DOMContentLoaded', async () => {
  try {
    console.log('DOM加载完成，开始初始化...');
    allKeys = await window.electronAPI.getAllKeys();
    console.log('按键列表:', allKeys.length);
    keyNameMap = {};
    allKeys.forEach(k => { keyNameMap[k.vkCode] = k.name; });
    CATEGORIES = await window.electronAPI.getCategories();
    console.log('分类列表:', CATEGORIES);
    allPresets = await window.electronAPI.getAllPresets();
    console.log('预设列表:', allPresets.length);
    keyboardLayout = await window.electronAPI.getKeyboardLayout('tkl');
    console.log('键盘布局:', keyboardLayout.length, '行');
    numpadLayout = await window.electronAPI.getKeyboardLayout('numpad');
    console.log('小键盘布局:', numpadLayout.length, '行');

    // 加载改枪码模块数据
    state.gunCodes = await window.electronAPI.getAllGunCodes();
    state.gunCodeCategories = await window.electronAPI.getGunCodeCategories();
    state.weaponList = await window.electronAPI.getWeaponList();
    state.streamerList = await window.electronAPI.getStreamerList();
    state.platformNames = await window.electronAPI.getPlatformNames();
    console.log('改枪码加载:', state.gunCodes.length, '条');

    await loadConfig();
    console.log('配置加载完成');
    setupTabs();
    console.log('Tab设置完成');
    renderPresets();
    renderCategoryTabs();
    renderKeys();
    renderKeyboard();
    renderSelectedKeys();
    updateStatus();
    bindEvents();
    setupStatusListeners();
    // 初始化改枪码模块
    initGunCodesModule();
    console.log('初始化完成');
  } catch (error) {
    console.error('初始化失败:', error);
    document.body.insertAdjacentHTML('afterbegin', `
      <div style="position:fixed;top:0;left:0;right:0;background:#ef4444;color:#fff;padding:12px;z-index:99999;font-size:12px;">
        初始化错误: ${error.message}
      </div>
    `);
  }
});

async function loadConfig() {
  const config = await window.electronAPI.getConfig();
  state.blockedKeys = new Set(config.blockedKeys);
  state.blockedCombos = config.blockedCombos || [];
  state.autoStart = config.autoStart;
  state.autoMode = Boolean(config.autoMode);
  state.globalMode = config.globalMode || false;
  state.hookActive = Boolean(config.hookActive);
  state.detectorStatus = config.detectorStatus || state.detectorStatus;
  state.overlayEnabled = config.overlayEnabled !== false;
  state.overlayAlwaysOnTop = config.overlayAlwaysOnTop !== false;
  state.overlayAppearance = config.overlayAppearance || state.overlayAppearance;
  state.overlayContentMode = config.overlayContentMode || 'auto';
  state.overlayContext = config.overlayContext || null;
  state.currentPreset = config.currentPreset;
  state.draftSourcePreset = config.draftSourcePreset || null;

  updateSavedSnapshot();

  updateInterceptStatus();
  updateStatus();
  updateModeSegmented();
  document.getElementById('autoStartToggle').checked = state.autoStart;
  document.getElementById('overlayEnabledToggle').checked = state.overlayEnabled;
  document.getElementById('overlayTopmostToggle').checked = state.overlayAlwaysOnTop;
  document.getElementById('overlayLightnessRange').value = state.overlayAppearance.lightness;
  document.getElementById('overlayOpacityRange').value = state.overlayAppearance.opacity;
  document.getElementById('overlayLightnessValue').textContent = state.overlayAppearance.lightness;
  document.getElementById('overlayOpacityValue').textContent = `${state.overlayAppearance.opacity}%`;
  updateOverlayControls();
  updateOverlayContentMode();
}

function updateOverlayControls() {
  const topmostToggle = document.getElementById('overlayTopmostToggle');
  const adjustButton = document.getElementById('adjustOverlayPositionBtn');
  if (topmostToggle) topmostToggle.disabled = !state.overlayEnabled;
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
    'other-preset': '密码已收起'
  };
  status.textContent = reasonLabels[state.overlayContext?.reason] || '等待状态';
  status.classList.toggle('active', Boolean(state.overlayContext?.showPasswords));
}

function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget;
      const tabId = target.dataset.tab;
      if (!tabId) return;
      requestTabSwitch(tabId);
    });
  });
}

function getActiveTabId() {
  return document.querySelector('.tab-btn.active')?.dataset.tab || null;
}

function hasUnsavedKeyChanges() {
  return Boolean(state.draftSourcePreset);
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
}

function renderPresetCard(preset) {
  return `
    <div class="preset-card ${state.currentPreset === preset.id ? 'selected' : ''} ${preset.recommended ? 'recommended' : ''} ${preset.id === 'delta_force' ? 'delta-force' : ''} ${preset.isUser ? 'user-preset' : ''}"
         data-preset="${preset.id}"
         role="button"
         tabindex="0"
         aria-label="${preset.isUser ? '用户预设' : '系统预设'}：${preset.name}">
      <div class="preset-icon">${escapeHtml(preset.icon)}</div>
      <h4>${escapeHtml(preset.name)}</h4>
      <p>${escapeHtml(preset.description)}</p>
      <div class="preset-meta">
        <span>${preset.blockedKeys.length} 单键 + ${(preset.blockedCombos || []).length} 组合</span>
        <span>${preset.isUser ? '◆ 用户预设' : '◇ 系统预设'}</span>
      </div>
      ${preset.isUser ? `
        <div class="preset-card-actions">
          <button type="button" data-action="edit" title="编辑预设">编辑</button>
          <button type="button" data-action="delete" title="删除预设">删除</button>
          <button type="button" data-action="configure" title="配置屏蔽规则">配置</button>
        </div>
      ` : ''}
    </div>
  `;
}

function bindPresetCardEvents(container) {
  container.querySelectorAll('.preset-card').forEach(card => {
    card.addEventListener('click', async () => {
      const presetId = card.dataset.preset;
      await applyPreset(presetId);
    });
    card.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const presetId = card.dataset.preset;
        await applyPreset(presetId);
      }
    });

    card.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async event => {
        event.stopPropagation();
        const preset = allPresets.find(item => item.id === card.dataset.preset);
        if (!preset) return;
        if (button.dataset.action === 'edit') openPresetDialog(preset);
        if (button.dataset.action === 'delete') openDeletePresetDialog(preset);
        if (button.dataset.action === 'configure') await configureUserPreset(preset);
      });
    });
  });
}

function filterPresets(presets) {
  const query = state.presetSearchQuery.toLowerCase().trim();
  if (!query) return presets;
  return presets.filter(p =>
    p.name.toLowerCase().includes(query) ||
    (p.description && p.description.toLowerCase().includes(query))
  );
}

function renderPresets() {
  const systemPresets = filterPresets(allPresets.filter(p => !p.isUser));
  const userPresets = filterPresets(allPresets.filter(p => p.isUser));

  const systemContainer = document.getElementById('systemPresetsGrid');
  const userContainer = document.getElementById('userPresetsGrid');

  const hasQuery = state.presetSearchQuery.trim().length > 0;

  systemContainer.innerHTML = systemPresets.length > 0
    ? systemPresets.map(preset => renderPresetCard(preset)).join('')
    : `<div class="empty-presets"><p>${hasQuery ? '没有找到匹配的系统预设' : '暂无系统预设'}</p></div>`;

  userContainer.innerHTML = userPresets.length > 0
    ? userPresets.map(preset => renderPresetCard(preset)).join('')
    : `<div class="empty-presets"><p>${hasQuery ? '没有找到匹配的个人预设' : '还没有个人预设'}</p><span>${hasQuery ? '试试其他关键词' : '点击右上角"新增预设"创建第一个'}</span></div>`;

  bindPresetCardEvents(systemContainer);
  bindPresetCardEvents(userContainer);

  updatePresetActions();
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
  const comboKey = (c) => [...(c.modifiers || [])].sort().join('+') + '+' + c.key;
  const currentKeys = state.blockedCombos.map(comboKey).sort();
  const savedKeys = savedBlockedCombosSnapshot.map(comboKey).sort();
  return JSON.stringify(currentKeys) !== JSON.stringify(savedKeys);
}

function updateSaveButtonState() {
  const keyConfigSaveButton = document.getElementById('saveKeyConfigBtn');
  const targetPreset = allPresets.find(preset => preset.id === state.currentPreset || preset.id === state.draftSourcePreset);
  if (!targetPreset) {
    keyConfigSaveButton.disabled = true;
    return;
  }
  if (!targetPreset.isUser) {
    keyConfigSaveButton.disabled = false;
    return;
  }
  const modified = isConfigModified();
  keyConfigSaveButton.disabled = !modified;
  keyConfigSaveButton.classList.toggle('preset-btn-primary', modified);
}

function updatePresetActions() {
  const activePreset = allPresets.find(preset => preset.id === state.currentPreset);
  const draftPreset = allPresets.find(preset => preset.id === state.draftSourcePreset);
  const targetPreset = activePreset || draftPreset;
  const saveButton = document.getElementById('saveCurrentPresetBtn');
  const keyConfigSaveButton = document.getElementById('saveKeyConfigBtn');
  const canSave = Boolean(targetPreset);
  const showSystemPresetSave = Boolean(targetPreset && !targetPreset.isUser);
  saveButton.hidden = !showSystemPresetSave;
  saveButton.disabled = !showSystemPresetSave;
  keyConfigSaveButton.disabled = !canSave;
  keyConfigSaveButton.title = targetPreset
    ? (targetPreset.isUser
      ? `保存到“${targetPreset.name}”`
      : `“${targetPreset.name}”是系统预设，将另存为用户预设`)
    : '没有可保存的关联预设';
  if (showSystemPresetSave) {
    saveButton.textContent = '另存为用户预设';
    saveButton.title = `“${targetPreset.name}”是系统预设，只能另存为用户预设`;
  }
  updateSaveButtonState();
  renderPresetDraftNotice();
}

async function openPresetDialog(preset = null, sourcePreset = null) {
  await window.electronAPI.cancelKeyCapture();
  await window.electronAPI.setInputDialogActive(true);
  editingPresetId = preset?.id || null;
  creatingFromPresetId = sourcePreset?.id || null;
  document.getElementById('presetDialogTitle').textContent = preset ? '编辑预设' : (sourcePreset ? '另存为用户预设' : '新增预设');
  document.getElementById('presetSubmitBtn').textContent = preset ? '保存修改' : (sourcePreset ? '另存' : '创建');
  document.getElementById('presetNameInput').value = preset?.name || (sourcePreset ? `${sourcePreset.name} - 个人` : '');
  document.getElementById('presetDescriptionInput').value = preset?.description || sourcePreset?.description || '';
  document.getElementById('presetRulesOption').hidden = !preset;
  document.getElementById('presetUseCurrentRules').checked = false;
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
  await window.electronAPI.setInputDialogActive(false);
}

async function saveUserPreset(event) {
  event.preventDefault();
  const wasEditing = Boolean(editingPresetId);
  const payload = {
    name: document.getElementById('presetNameInput').value,
    description: document.getElementById('presetDescriptionInput').value,
    processNames: creatingFromPresetId
      ? allPresets.find(preset => preset.id === creatingFromPresetId)?.processNames
      : undefined,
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
  }
  closePresetDialog();
  renderPresets();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  updateStatus();
  updateInterceptStatus();
  updatePresetTag();
  showToast(wasEditing ? '用户预设已更新' : '用户预设已保存', 'success');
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
  showToast(`已保存到“${preset.name}”`, 'success');
  return true;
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
  const sourcePresetId = state.draftSourcePreset;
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
  const dialog = document.getElementById('deletePresetDialog');
  dialog.showModal();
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
  const userPresets = allPresets.filter(p => p.isUser);
  const deleteIndex = userPresets.findIndex(p => p.id === presetId);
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
  renderPresets();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  updatePresetTag();
  updateStatus();
  updateInterceptStatus();
  showToast('用户预设已删除');
  requestAnimationFrame(() => {
    const remainingUserPresets = allPresets.filter(p => p.isUser);
    if (remainingUserPresets.length > 0) {
      const focusIndex = Math.min(deleteIndex, remainingUserPresets.length - 1);
      const targetPresetId = remainingUserPresets[focusIndex].id;
      const targetCard = document.querySelector(`#userPresetsGrid .preset-card[data-preset="${targetPresetId}"]`);
      if (targetCard) targetCard.focus();
    } else {
      document.getElementById('createPresetBtn').focus();
    }
  });
}

async function applyPreset(presetId, options = {}) {
  const result = await window.electronAPI.applyPreset(presetId);
  if (result.success) {
    state.blockedKeys = new Set(result.keys);
    state.blockedCombos = result.combos || [];
    state.currentPreset = result.preset.id;
    state.draftSourcePreset = null;
    state.detectorStatus = result.detectorStatus || state.detectorStatus;
    state.hookActive = Boolean(result.hookActive);
    updateSavedSnapshot();
    renderPresets();
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    updateStatus();
    updateInterceptStatus();
    updatePresetTag();
    updatePresetActions();
    if (options.showToast !== false) showToast(`已应用「${result.preset.name}」预设`, 'success');
    return true;
  }
  return false;
}

function updatePresetTag() {
  const tag = document.getElementById('currentPresetTag');
  tag.classList.remove('modified');
  if (state.currentPreset) {
    const preset = allPresets.find(p => p.id === state.currentPreset);
    if (preset) {
      tag.textContent = preset.name + ' 预设';
      tag.style.display = 'inline-block';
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
  const preset = allPresets.find(item => item.id === (state.draftSourcePreset || state.currentPreset));
  const showNotice = Boolean(preset && !preset.isUser);
  notice.hidden = !showNotice;
  if (showNotice) {
    document.getElementById('presetDraftNoticeText').textContent = state.draftSourcePreset
      ? `“${preset.name}”是只读系统预设，当前修改需要另存为用户预设。`
      : `“${preset.name}”是只读系统预设，请另存为用户预设后编辑。`;
  }
}

function ensureEditableConfiguration() {
  const preset = allPresets.find(item => item.id === (state.currentPreset || state.draftSourcePreset));
  if (preset && !preset.isUser) {
    openPresetDialog(null, preset);
    showToast('系统预设不可修改，请先另存为用户预设', 'warning');
    return false;
  }
  return true;
}

function markPresetModified() {
  const firstModification = !state.draftSourcePreset;
  if (state.currentPreset) state.draftSourcePreset = state.currentPreset;
  state.currentPreset = null;
  const sourcePreset = allPresets.find(item => item.id === state.draftSourcePreset);
  if (firstModification && sourcePreset && !sourcePreset.isUser) {
    showToast('系统预设不会被覆盖，请另存为用户预设', 'warning');
  }
  updateSaveButtonState();
}

function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  const categories = ['全部', ...CATEGORIES];

  container.innerHTML = categories.map(cat => `
    <button class="category-tab ${cat === state.currentCategory ? 'active' : ''}" data-category="${cat}">
      ${cat}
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
    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 24px; color: var(--text-muted);">
        没有找到匹配的按键
      </div>
    `;
    return;
  }

  container.innerHTML = keys.map(key => `
    <button class="key-btn ${state.blockedKeys.has(key.vkCode) ? 'selected' : ''}"
            data-vk="${key.vkCode}" title="${key.category}">
      ${key.name}
    </button>
  `).join('');

  container.querySelectorAll('.key-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const vkCode = parseInt(btn.dataset.vk);
      toggleKey(vkCode);
    });
  });
}

function renderKeyLabel(label) {
  const parts = label.split(' ');
  if (parts.length === 2 && parts[0].length <= 2 && parts[1].length <= 2) {
    return `<span class="key-secondary">${parts[1]}</span><span class="key-primary">${parts[0]}</span>`;
  }
  return `<span class="key-primary">${label}</span>`;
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
        mainHtml += `<div class="key-spacer" style="width: ${getLayoutWidth(key.width)}px;"></div>`;
      } else {
        const isSelected = state.blockedKeys.has(key.vk);
        const isDimmed = state.searchQuery && !matchesSearch(key.vk, key.label);
        mainHtml += `
          <button class="kb-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                  data-vk="${key.vk}"
                  style="width: ${getLayoutWidth(key.width)}px; ${key.height ? `height: ${key.height * 42 + (key.height - 1) * 3}px;` : ''}"
                  title="${getKeyName(key.vk)}">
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
        <button class="kb-key numpad-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                data-vk="${key.vk}"
                style="grid-column: ${column} / span ${columnSpan}; grid-row: ${rowIndex + 1} / span ${rowSpan};"
                title="${getKeyName(key.vk)}">
          ${renderKeyLabel(key.label)}
        </button>
      `;
      column += columnSpan;
    });
  });
  numpadContainer.innerHTML = numpadHtml;

  bindKeyboardEvents();
}

function matchesSearch(vkCode, label) {
  if (!state.searchQuery) return true;
  const query = state.searchQuery.toLowerCase();
  const keyName = getKeyName(vkCode).toLowerCase();
  return keyName.includes(query) || label.toLowerCase().includes(query);
}

function bindKeyboardEvents() {
  document.querySelectorAll('.kb-key').forEach(btn => {
    btn.addEventListener('click', () => {
      const vkCode = parseInt(btn.dataset.vk);
      toggleKey(vkCode);
    });
  });
}

function updateKeyboardSelection() {
  document.querySelectorAll('.kb-key').forEach(btn => {
    const vkCode = parseInt(btn.dataset.vk);
    if (state.blockedKeys.has(vkCode)) {
      btn.classList.add('selected');
    } else {
      btn.classList.remove('selected');
    }
    if (state.searchQuery) {
      const label = btn.textContent;
      if (matchesSearch(vkCode, label)) {
        btn.classList.remove('dimmed');
      } else {
        btn.classList.add('dimmed');
      }
    } else {
      btn.classList.remove('dimmed');
    }
  });
}

function switchLayout(layout) {
  currentLayout = layout;
  const keyboardContainer = document.getElementById('keyboardContainer');
  const keysGrid = document.getElementById('keysGrid');
  const categoryTabs = document.getElementById('categoryTabs');
  const numpadContainer = document.getElementById('keyboardNumpad');

  document.querySelectorAll('.layout-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.layout === layout);
  });

  if (layout === 'grid') {
    keyboardContainer.style.display = 'none';
    keysGrid.style.display = 'grid';
    categoryTabs.style.display = 'flex';
  } else {
    keyboardContainer.style.display = 'flex';
    keysGrid.style.display = 'none';
    categoryTabs.style.display = 'none';
    numpadContainer.style.display = layout === 'full' ? 'grid' : 'none';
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
        <p>尚未选择任何按键</p>
        <span>从上方点击按键添加到屏蔽列表</span>
      </div>
    `;
    return;
  }

  let html = '';

  if (keys.length > 0) {
    html += `<div class="keys-section"><div class="keys-section-title">单键 (${keys.length})</div><div class="selected-keys-row">`;
    html += keys
      .sort((a, b) => a - b)
      .map(vk => `
        <div class="selected-key">
          <span>${getKeyName(vk)}</span>
          <button class="remove-btn remove-key-btn" data-vk="${vk}" aria-label="删除按键">×</button>
        </div>
      `).join('');
    html += `</div></div>`;
  }

  if (combos.length > 0) {
    html += `<div class="keys-section"><div class="keys-section-title">组合键 (${combos.length})</div><div class="selected-keys-row">`;
    html += combos
      .map((combo, idx) => `
        <div class="selected-key combo-key">
          <span>${escapeHtml(combo.name || formatComboName(combo))}</span>
          <button class="remove-btn remove-combo-btn" data-combo-index="${idx}" aria-label="删除组合键">×</button>
        </div>
      `).join('');
    html += `</div></div>`;
  }

  container.innerHTML = html;

  container.querySelectorAll('.remove-key-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const vkCode = parseInt(btn.dataset.vk);
      removeKey(vkCode);
    });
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

const COMBO_MODIFIER_KEYS = new Set([
  0x10, 0x11, 0x12, 0x5B, 0x5C,
  0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5
]);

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
  status.textContent = '等待组合键...';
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
  const combo = { modifiers, key: result.key };
  status.textContent = formatComboName(combo);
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
  status.textContent = '等待按键...';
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
  const modifiers = combo.modifiers || {};
  return `${Boolean(modifiers.ctrl)}:${Boolean(modifiers.alt)}:${Boolean(modifiers.shift)}:${Boolean(modifiers.win)}:${Number(combo.key)}`;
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
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateStatus();
  showToast(`已添加 ${combo.name}`, 'success');
}

function removeCombo(index) {
  if (!Number.isInteger(index) || index < 0 || index >= state.blockedCombos.length) return;
  state.blockedCombos = state.blockedCombos.filter((_, itemIndex) => itemIndex !== index);
  markPresetModified();
  debouncedSaveBlockedCombos();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
  updateStatus();
}

function toggleKey(vkCode) {
  if (!ensureEditableConfiguration()) return;
  markPresetModified();
  if (state.blockedKeys.has(vkCode)) {
    state.blockedKeys.delete(vkCode);
  } else {
    state.blockedKeys.add(vkCode);
  }
  debouncedSaveBlockedKeys();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
}

function removeKey(vkCode) {
  if (!ensureEditableConfiguration()) return;
  markPresetModified();
  state.blockedKeys.delete(vkCode);
  debouncedSaveBlockedKeys();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
}

async function saveBlockedKeys() {
  const result = await window.electronAPI.setBlockedKeys(Array.from(state.blockedKeys), state.draftSourcePreset);
  updateStatus();
}

const debouncedSaveBlockedKeys = debounce(() => {
  saveBlockedKeys();
}, 300);

const debouncedSaveBlockedCombos = debounce(() => {
  window.electronAPI.setBlockedCombos(state.blockedCombos, state.draftSourcePreset);
}, 300);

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
    statusText.textContent = '拦截已关闭';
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
    const mode = btn.dataset.mode;
    const isActive = mode === currentMode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });
}

function updateInterceptStatus() {
  const statusEl = document.getElementById('interceptStatus');
  const iconEl = statusEl.querySelector('.intercept-status-icon');
  const textEl = statusEl.querySelector('.intercept-status-text');

  if (state.globalMode && state.hookActive) {
    statusEl.classList.add('running');
    iconEl.textContent = '✓';
    textEl.textContent = '拦截已开启，当前规则立即生效';
  } else if (state.autoMode && state.hookActive) {
    statusEl.classList.add('running');
    iconEl.textContent = '✓';
    textEl.textContent = `已检测到 ${state.detectorStatus.currentProcess || '游戏'}，拦截生效中`;
  } else if (state.autoMode && state.detectorStatus.currentProcess) {
    statusEl.classList.remove('running');
    iconEl.textContent = '!';
    textEl.textContent = '已检测到游戏，但键盘钩子未启动';
  } else if (state.autoMode) {
    statusEl.classList.remove('running');
    if (state.detectorStatus.lastError) {
      iconEl.textContent = '!';
      textEl.textContent = '游戏进程检测失败，当前不会拦截按键';
    } else {
      iconEl.textContent = '…';
      textEl.textContent = state.detectorStatus.targetProcesses?.length
        ? '等待预设游戏进程，当前不会拦截按键'
        : '当前预设未配置游戏进程，自动拦截不会启动';
    }
  } else if (state.globalMode) {
    statusEl.classList.remove('running');
    iconEl.textContent = '!';
    textEl.textContent = '拦截已开启，但键盘钩子未启动';
  } else {
    statusEl.classList.remove('running');
    iconEl.textContent = '○';
    textEl.textContent = '拦截已关闭';
  }
}

function setupStatusListeners() {
  window.electronAPI.onHookStatusChanged((status) => {
    state.hookActive = Boolean(status?.active);
    updateStatus();
    updateInterceptStatus();
  });
  window.electronAPI.onGameDetected((processName) => {
    state.detectorStatus = { ...state.detectorStatus, detecting: true, currentProcess: processName };
    showToast(`检测到游戏：${processName}，按键拦截已启用`, 'success');
    updateStatus();
    updateInterceptStatus();
  });
  window.electronAPI.onGameExited(() => {
    state.detectorStatus = { ...state.detectorStatus, currentProcess: null };
    showToast('游戏已退出，按键拦截已解除', 'success');
    updateStatus();
    updateInterceptStatus();
  });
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
    setTimeout(processToastQueue, 200);
  }, 2500);
}

function bindEvents() {
  const usageToggleBtn = document.getElementById('usageToggleBtn');
  const usageMoreContent = document.getElementById('usageMoreContent');
  usageToggleBtn.addEventListener('click', () => {
    const expanded = usageToggleBtn.getAttribute('aria-expanded') === 'true';
    usageToggleBtn.setAttribute('aria-expanded', String(!expanded));
    usageMoreContent.hidden = expanded;
    usageToggleBtn.querySelector('span:last-child').textContent = expanded ? '更多操作说明' : '收起操作说明';
  });

  document.getElementById('createPresetBtn').addEventListener('click', () => openPresetDialog());

  const presetSearchInput = document.getElementById('presetSearchInput');
  const handlePresetSearch = debounce((e) => {
    state.presetSearchQuery = e.target.value;
    renderPresets();
  }, 150);
  presetSearchInput.addEventListener('input', handlePresetSearch);
  document.getElementById('saveCurrentPresetBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('saveDraftPresetBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('saveKeyConfigBtn').addEventListener('click', saveCurrentRulesToPreset);
  document.getElementById('presetForm').addEventListener('submit', saveUserPreset);
  document.getElementById('presetDialogClose').addEventListener('click', closePresetDialog);
  document.getElementById('presetCancelBtn').addEventListener('click', closePresetDialog);
  document.getElementById('presetDialog').addEventListener('close', handlePresetDialogClosed);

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

  let modeSwitching = false;

  async function switchMode(newMode) {
    if (modeSwitching) return;
    const currentMode = getCurrentMode();
    if (newMode === currentMode) return;

    modeSwitching = true;
    document.querySelectorAll('.mode-option').forEach(btn => {
      btn.disabled = true;
    });

    try {
      let result;
      if (newMode === 'auto') {
        result = await window.electronAPI.toggleAutoMode(true);
      } else if (newMode === 'on') {
        result = await window.electronAPI.toggleGlobalMode(true);
      } else if (currentMode === 'auto') {
        result = await window.electronAPI.toggleAutoMode(false);
      } else {
        result = await window.electronAPI.toggleGlobalMode(false);
      }

      if (result) {
        state.globalMode = result.globalMode;
        state.autoMode = result.autoMode;
        state.hookActive = Boolean(result.hookActive);
        state.detectorStatus = result.detectorStatus || state.detectorStatus;
        updateInterceptStatus();
        updateStatus();
        updateModeSegmented();

        if (newMode === 'on') {
          if (!result.hookActive) {
            showToast('拦截已开启，但键盘钩子安装失败。请检查运行权限后重试。', 'error');
          } else {
            showToast('按键拦截已开启', 'success');
          }
        } else if (newMode === 'auto') {
          if (state.detectorStatus.lastError) {
            showToast('游戏进程检测失败，已保持按键不拦截。请检查运行权限后重试。', 'error');
          } else if (!state.detectorStatus.targetProcesses?.length) {
            showToast('当前预设未配置游戏进程，请选择游戏预设或在自定义预设中填写进程名', 'warning');
          } else if (state.detectorStatus.currentProcess && !result.hookActive) {
            showToast('已检测到游戏，但键盘钩子安装失败。请检查运行权限后重试。', 'error');
          } else if (state.detectorStatus.currentProcess) {
            showToast('已检测到游戏，按键拦截已开启', 'success');
          } else {
            showToast('游戏运行时模式已开启，当前等待游戏进程', 'success');
          }
        } else {
          showToast('按键拦截已关闭', 'success');
        }
      }
    } catch (error) {
      console.error('切换模式失败:', error);
      showToast('切换模式失败', 'error');
    } finally {
      modeSwitching = false;
      document.querySelectorAll('.mode-option').forEach(btn => {
        btn.disabled = false;
      });
    }
  }

  const modeOptions = Array.from(document.querySelectorAll('.mode-option'));
  modeOptions.forEach((btn, index) => {
    btn.addEventListener('click', () => {
      switchMode(btn.dataset.mode);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchMode(btn.dataset.mode);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = (index + 1) % modeOptions.length;
        modeOptions[nextIndex].focus();
        switchMode(modeOptions[nextIndex].dataset.mode);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = (index - 1 + modeOptions.length) % modeOptions.length;
        modeOptions[prevIndex].focus();
        switchMode(modeOptions[prevIndex].dataset.mode);
      }
    });
  });

  const autoStartToggle = document.getElementById('autoStartToggle');
  autoStartToggle.addEventListener('change', async () => {
    const enabled = autoStartToggle.checked;
    autoStartToggle.disabled = true;
    try {
      const result = await window.electronAPI.toggleAutoStart(enabled);
      state.autoStart = Boolean(result.autoStart);
      autoStartToggle.checked = state.autoStart;
      if (!result.success) {
        showToast(result.error || '开机自启设置失败', 'error');
      } else if (state.autoStart) {
        showToast('已设置开机自启', 'success');
      } else {
        showToast('已取消开机自启');
      }
    } catch (error) {
      autoStartToggle.checked = state.autoStart;
      showToast(error.message || '开机自启设置失败', 'error');
    } finally {
      autoStartToggle.disabled = false;
    }
  });

  const overlayEnabledToggle = document.getElementById('overlayEnabledToggle');
  overlayEnabledToggle.addEventListener('change', async () => {
    state.overlayEnabled = overlayEnabledToggle.checked;
    await window.electronAPI.setOverlayEnabled(state.overlayEnabled);
    updateOverlayControls();
    updateOverlayContentMode();
    showToast(state.overlayEnabled ? '悬浮时钟已显示' : '悬浮时钟已隐藏', 'success');
  });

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
    showToast(state.overlayAlwaysOnTop ? '悬浮时钟已置顶' : '已取消始终置顶', 'success');
  });

  document.getElementById('adjustOverlayPositionBtn').addEventListener('click', async () => {
    await window.electronAPI.startOverlayPositioning();
    showToast('请拖动悬浮时钟，完成后点击悬浮窗中的“完成”', 'success');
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

  document.getElementById('exportConfigBtn').addEventListener('click', async () => {
    const btn = document.getElementById('exportConfigBtn');
    btn.disabled = true;
    try {
      const result = await window.electronAPI.exportConfig();
      if (result.success) {
        showToast('配置导出成功', 'success');
      } else if (!result.canceled) {
        showToast('导出失败：' + result.error, 'error');
      }
    } catch (error) {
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
        updateSavedSnapshot();
        allPresets = await window.electronAPI.getAllPresets();
        renderPresets();
        renderKeys();
        updateKeyboardSelection();
        renderSelectedKeys();
        updateStatus();
        updatePresetTag();
        showToast(`配置导入成功（${result.imported} 项）`, 'success');
      } else if (!result.canceled) {
        showToast('导入失败：' + result.error, 'error');
      }
    } catch (error) {
      showToast('导入失败', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  const searchInput = document.getElementById('searchInput');
  const handleSearch = debounce((e) => {
    state.searchQuery = e.target.value;
    renderKeys();
    updateKeyboardSelection();
  }, 150);
  searchInput.addEventListener('input', handleSearch);

  document.querySelectorAll('.layout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      switchLayout(btn.dataset.layout);
    });
  });

  const clearBtn = document.getElementById('clearBtn');
  clearBtn.addEventListener('click', () => {
    if (!ensureEditableConfiguration()) return;
    if (state.blockedKeys.size === 0 && state.blockedCombos.length === 0) {
      showToast('当前没有可清空的屏蔽按键', 'warning');
      return;
    }
    document.getElementById('clearConfigDialog').showModal();
  });

  document.getElementById('clearConfigDialogClose').addEventListener('click', () => {
    document.getElementById('clearConfigDialog').close();
  });
  document.getElementById('clearConfigCancelBtn').addEventListener('click', () => {
    document.getElementById('clearConfigDialog').close();
  });
  document.getElementById('clearConfigConfirmBtn').addEventListener('click', async () => {
    const confirmBtn = document.getElementById('clearConfigConfirmBtn');
    confirmBtn.disabled = true;
    markPresetModified();
    state.blockedKeys = new Set();
    state.blockedCombos = [];
    await saveBlockedKeys();
    await window.electronAPI.setBlockedCombos([], state.draftSourcePreset);
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    renderPresets();
    updatePresetTag();
    updateSaveButtonState();
    document.getElementById('clearConfigDialog').close();
    confirmBtn.disabled = false;
    showToast('已清空所有屏蔽按键');
  });
  document.getElementById('clearConfigDialog').addEventListener('close', () => {
    document.getElementById('clearConfigConfirmBtn').disabled = false;
  });

  // ===== 改枪码模块事件绑定 =====
  const gunCodeSearchInput = document.getElementById('gunCodeSearchInput');
  if (gunCodeSearchInput) {
    const handleGunCodeSearch = debounce((e) => {
      state.gunCodeSearchQuery = e.target.value;
      renderGunCodes();
    }, 200);
    gunCodeSearchInput.addEventListener('input', handleGunCodeSearch);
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

  updatePresetTag();

  // ===== 外链跳转兜底（document级 useCapture 事件委托）—— 4 层兜底保证任意链接都能跳 =====
  (function bindExternalLinksFallback() {
    // 兜底URL字典：如果DOM属性全丢了，根据链接内文本反查真实跳转目标
    const FALLBACK_URLS = {
      '外设编号数据库': 'https://sjz.upx8.com/gqm.html',
      'sjz.upx8': 'https://sjz.upx8.com/gqm.html',
      'sjz': 'https://sjz.upx8.com/gqm.html',
      'deltagamehub': 'https://deltagamehub.com/weapons/build-codes',
      'delta': 'https://deltagamehub.com/weapons/build-codes'
    };

    // 统一的开新标签函数
    // 关键约束：Electron 环境下绝对不能执行 location.href / mainWindow.loadURL，否则主窗口/悬浮窗会被替换且无法返回
    function openInNewTab(url) {
      if (!url || typeof url !== 'string') return;
      const isElectron = typeof window.electronAPI !== 'undefined' && window.electronAPI !== null;

      // ========== 1) Electron 环境：只用 shell.openExternal（系统默认浏览器独立打开，完全不碰 Electron 窗口）==========
      if (isElectron) {
        if (typeof window.electronAPI.openExternalLink === 'function') {
          try {
            const ret = window.electronAPI.openExternalLink(url);
            // 兼容返回 Promise 和同步值两种情况
            if (ret && typeof ret.then === 'function') {
              ret.catch(() => {
                // IPC 失败最后兜底：window.open 开新标签，也绝不碰 location.href
                try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (__) {}
              });
            }
            return;
          } catch (_) {}
        }
        // 旧版打包可能没有 openExternalLink：仍用 window.open 兜底，禁止 location.href
        try { window.open(url, '_blank', 'noopener,noreferrer'); return; } catch (__) { return; }
      }

      // ========== 2) 纯浏览器环境（mock 服务器）：允许 window.open + <a> 点击 + location.href 兜底 ==========
      try {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        document.body.appendChild(a);
        const clickEvt = new MouseEvent('click', {
          bubbles: true, cancelable: true, view: window,
          button: 0, ctrlKey: false, metaKey: false, shiftKey: false
        });
        a.dispatchEvent(clickEvt);
        setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 100);
        if (clickEvt.defaultPrevented) return;
        setTimeout(() => { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (__) {} }, 0);
      } catch (_) {
        try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (__) {}
      }
    }

    function resolveUrl(linkEl) {
      let url = (linkEl && linkEl.dataset && linkEl.dataset.externalLink) || (linkEl && linkEl.getAttribute && linkEl.getAttribute('href'));
      if (url && /^https?:/i.test(url)) return url;
      // 兜底：根据链接内文本查 FALLBACK_URLS
      const text = (linkEl ? (linkEl.innerText || linkEl.textContent || '') : '').toLowerCase();
      for (const key in FALLBACK_URLS) {
        if (text.indexOf(key.toLowerCase()) !== -1) return FALLBACK_URLS[key];
      }
      return null;
    }

    document.addEventListener('click', (ev) => {
      if (!ev || !ev.target) return;
      // 1. 命中.source-link 或 a[data-external-link]
      const linkEl = ev.target.closest && ev.target.closest('.source-link, a.source-link, [data-external-link], a[href^="http"]');
      if (!linkEl) return;
      // 必须是外链（http/https），或者是我们标记的source-link容器
      const url = resolveUrl(linkEl);
      if (!url) return;
      // 2. 阻止所有默认行为和冒泡，交给我们自己处理（确保一致）
      ev.preventDefault();
      try { ev.stopImmediatePropagation(); } catch (_) {}
      try { ev.stopPropagation(); } catch (_) {}
      // 3. 统一跳转
      openInNewTab(url);
    }, true); // useCapture：最优先捕获，不被页面内 stopPropagation 阻止

    // 4. 兜底：直接替换 HTML 内联 onclick 的调用（防止 __openExternalLink 未定义报错）
    try {
      if (typeof window.__openExternalLink !== 'function') {
        window.__openExternalLink = function (url, eventOrIgnored) {
          try { if (eventOrIgnored && eventOrIgnored.preventDefault) eventOrIgnored.preventDefault(); } catch (_) {}
          openInNewTab(url);
        };
      }
    } catch (_) {}
  })();
}

// ================= 改枪码模块 =================

function initGunCodesModule() {
  renderGunCodeStats();
  renderGunCodeCategories();
  renderGunCodeFilters();
  renderGunCodes();
}

function renderGunCodeStats() {
  const totalCodes = state.gunCodes.length;
  const totalWeapons = new Set(state.gunCodes.map(c => c.weapon)).size;
  const totalStreamers = new Set(state.gunCodes.map(c => c.streamer)).size;
  const totalEl = document.getElementById('totalCodesCount');
  const weaponsEl = document.getElementById('totalWeaponsCount');
  const streamersEl = document.getElementById('totalStreamersCount');
  if (totalEl) totalEl.textContent = totalCodes;
  if (weaponsEl) weaponsEl.textContent = totalWeapons;
  if (streamersEl) streamersEl.textContent = totalStreamers;
}

function renderGunCodeCategories() {
  const container = document.getElementById('gunCodeCategories');
  if (!container) return;

  container.innerHTML = state.gunCodeCategories.map(cat => `
    <button class="gun-cat-btn ${state.gunCodeCurrentCategory === cat.id ? 'active' : ''}"
            data-gun-cat="${cat.id}" title="${cat.name}">
      <span class="gun-cat-icon">${cat.icon || '🔫'}</span>
      <span class="gun-cat-name">${escapeHtml(cat.name)}</span>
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
      renderGunCodes();
    });
  });
}

function renderGunCodeFilters() {
  const weaponSelect = document.getElementById('weaponFilterSelect');
  const streamerSelect = document.getElementById('streamerFilterSelect');

  if (weaponSelect && state.weaponList.length > 0) {
    const currentVal = weaponSelect.value;
    weaponSelect.innerHTML = '<option value="">全部武器</option>' +
      state.weaponList.map(w => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('');
    weaponSelect.value = currentVal;
  }

  if (streamerSelect && state.streamerList.length > 0) {
    const currentVal = streamerSelect.value;
    streamerSelect.innerHTML = '<option value="">全部主播</option>' +
      state.streamerList.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
    streamerSelect.value = currentVal;
  }
}

function getFilteredGunCodes() {
  let codes = state.gunCodes;

  // 分类筛选
  if (state.gunCodeCurrentCategory && state.gunCodeCurrentCategory !== 'all') {
    codes = codes.filter(c => c.weaponCategory === state.gunCodeCurrentCategory);
  }

  // 武器筛选
  if (state.gunCodeWeaponFilter) {
    codes = codes.filter(c => c.weapon === state.gunCodeWeaponFilter);
  }

  // 主播筛选
  if (state.gunCodeStreamerFilter) {
    codes = codes.filter(c => c.streamer === state.gunCodeStreamerFilter);
  }

  // 关键词搜索
  const query = state.gunCodeSearchQuery.toLowerCase().trim();
  if (query) {
    codes = codes.filter(c =>
      c.weapon.toLowerCase().includes(query) ||
      c.streamer.toLowerCase().includes(query) ||
      c.code.includes(query) ||
      c.description.toLowerCase().includes(query) ||
      (c.tags && c.tags.some(t => t.toLowerCase().includes(query)))
    );
  }

  return codes;
}

function renderGunCodes() {
  const container = document.getElementById('gunCodesGrid');
  const countBadge = document.getElementById('gunCodesCount');
  if (!container) return;

  const codes = getFilteredGunCodes();

  if (countBadge) {
    countBadge.textContent = codes.length;
  }

  if (codes.length === 0) {
    container.innerHTML = `
      <div class="guncodes-empty" style="grid-column:1/-1;">
        <div class="guncodes-empty-icon">🔍</div>
        <p>没有找到匹配的改枪码</p>
        <span>试试换个关键词或清除筛选条件</span>
      </div>
    `;
    return;
  }

  container.innerHTML = codes.map(code => renderGunCodeCard(code)).join('');

  // 绑定复制按钮事件
  container.querySelectorAll('.copy-gun-code-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const code = btn.dataset.code;
      const id = btn.dataset.id;
      await copyGunCode(code, id);
    });
  });
}

function renderGunCodeCard(code) {
  const platformLabel = state.platformNames[code.platform] || code.platform;
  const platformClass = `platform-${code.platform || 'unknown'}`;
  const tagsHtml = (code.tags && code.tags.length > 0)
    ? code.tags.slice(0, 3).map(tag => `<span class="gun-tag">${escapeHtml(tag)}</span>`).join('')
    : '';

  return `
    <div class="guncode-card" data-gun-id="${code.id}">
      <div class="guncode-card-header">
        <div class="gun-weapon-name">
          <span class="gun-weapon-badge cat-${code.weaponCategory}">${escapeHtml(code.weapon)}</span>
        </div>
        <span class="gun-platform-badge ${platformClass}" title="${escapeHtml(platformLabel)}">${escapeHtml(platformLabel)}</span>
      </div>

      <div class="guncode-streamer">
        <div class="streamer-avatar" aria-hidden="true">${escapeHtml(code.streamer.charAt(0))}</div>
        <div class="streamer-info">
          <strong class="streamer-name">${escapeHtml(code.streamer)}</strong>
          <span class="guncode-date">更新于 ${escapeHtml(code.lastVerified || '未知')}</span>
        </div>
      </div>

      <p class="guncode-desc">${escapeHtml(code.description)}</p>

      ${tagsHtml ? `<div class="gun-tags-row">${tagsHtml}</div>` : ''}

      <div class="guncode-box" title="点击复制按钮一键复制">
        <code class="guncode-text" id="guncode-text-${code.id}">${escapeHtml(code.code)}</code>
        <button type="button" class="copy-gun-code-btn" data-code="${escapeHtml(code.code)}" data-id="${code.id}" aria-label="复制改枪码">
          <svg class="copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg>
          <span>复制</span>
        </button>
      </div>
    </div>
  `;
}

async function copyGunCode(codeString, elementId) {
  try {
    await navigator.clipboard.writeText(codeString);

    // 视觉反馈：更新按钮状态
    const btn = document.querySelector(`.copy-gun-code-btn[data-id="${elementId}"]`);
    if (btn) {
      const originalHtml = btn.innerHTML;
      btn.classList.add('copied');
      btn.innerHTML = `
        <svg class="copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        <span>已复制</span>
      `;
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = originalHtml;
      }, 2000);
    }

    showToast(`改枪码已复制：${codeString}`, 'success');
  } catch (err) {
    // 降级方案：使用 textarea + execCommand
    try {
      const textarea = document.createElement('textarea');
      textarea.value = codeString;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast(`改枪码已复制：${codeString}`, 'success');
    } catch (fallbackErr) {
      showToast('复制失败，请手动复制', 'error');
      console.error('复制失败:', err, fallbackErr);
    }
  }
}
