let state = {
  blockedKeys: new Set(),
  blockedCombos: [],
  enabled: false,
  autoMode: false,
  autoStart: false,
  globalMode: false,
  currentPreset: null,
  currentCategory: '全部',
  searchQuery: ''
};

let allKeys = [];
let keyNameMap = {};
let CATEGORIES = [];
let allPresets = [];
let keyboardLayout = [];
let numpadLayout = [];
let currentLayout = 'tkl';
let gameRunning = false;
let currentGameProcess = null;

function getKeyName(vkCode) {
  return keyNameMap[vkCode] || `VK(${vkCode})`;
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
    setupGameListeners();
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
  state.enabled = config.enabled;
  state.autoMode = config.autoMode;
  state.autoStart = config.autoStart;
  state.globalMode = config.globalMode || false;
  state.currentPreset = config.currentPreset;

  document.getElementById('enableToggle').checked = config.enabled;
  document.getElementById('autoModeToggle').checked = config.autoMode;
  document.getElementById('autoModeToggle2').checked = config.autoMode;
  document.getElementById('autoStartToggle').checked = config.autoStart;
  document.getElementById('globalModeToggle').checked = state.globalMode;

  updateAutoStatus(config.detectorStatus);
  updateStatus();
}

function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget;
      const tabId = target.dataset.tab;
      if (!tabId) return;
      
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      target.classList.add('active');
      const content = document.getElementById('tab-' + tabId);
      if (content) {
        content.classList.add('active');
      }
    });
  });
}

function renderPresets() {
  const container = document.getElementById('presetsGrid');
  container.innerHTML = allPresets.map(preset => `
    <div class="preset-card ${state.currentPreset === preset.id ? 'selected' : ''} ${preset.recommended ? 'recommended' : ''} ${preset.id === 'delta_force' ? 'delta-force' : ''}"
         data-preset="${preset.id}">
      <div class="preset-icon">${preset.icon}</div>
      <h4>${preset.name}</h4>
      <p>${preset.description}</p>
      <div class="preset-meta">
        <span>${preset.blockedKeys.length} 单键 + ${(preset.blockedCombos || []).length} 组合</span>
        <span class="${preset.processNames && preset.processNames.length > 0 ? 'auto-detect' : ''}">
          ${preset.processNames && preset.processNames.length > 0 ? '● 自动检测' : '○ 手动'}
        </span>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.preset-card').forEach(card => {
    card.addEventListener('click', async () => {
      const presetId = card.dataset.preset;
      await applyPreset(presetId);
    });
  });
}

async function applyPreset(presetId) {
  const result = await window.electronAPI.applyPreset(presetId);
  if (result.success) {
    state.blockedKeys = new Set(result.keys);
    state.blockedCombos = result.combos || [];
    state.currentPreset = result.preset.id;
    state.enabled = result.hookActive;
    document.getElementById('enableToggle').checked = result.hookActive;

    renderPresets();
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    updateStatus();
    updatePresetTag();
    showToast(`已应用「${result.preset.name}」预设`, 'success');
  }
}

function updatePresetTag() {
  const tag = document.getElementById('currentPresetTag');
  if (state.currentPreset) {
    const preset = allPresets.find(p => p.id === state.currentPreset);
    if (preset) {
      tag.textContent = preset.name + ' 预设';
      tag.style.display = 'inline-block';
      return;
    }
  }
  tag.style.display = 'none';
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

function renderKeyboard() {
  const mainContainer = document.getElementById('keyboardMain');
  const numpadContainer = document.getElementById('keyboardNumpad');

  let mainHtml = '';
  keyboardLayout.forEach(row => {
    mainHtml += '<div class="keyboard-row">';
    row.keys.forEach(key => {
      if (key.spacer) {
        mainHtml += `<div class="key-spacer" style="width: ${key.width * 40}px;"></div>`;
      } else {
        const isSelected = state.blockedKeys.has(key.vk);
        const isDimmed = state.searchQuery && !matchesSearch(key.vk, key.label);
        mainHtml += `
          <button class="kb-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                  data-vk="${key.vk}"
                  style="width: ${key.width * 40}px; ${key.height ? `height: ${key.height * 40}px;` : ''}"
                  title="${getKeyName(key.vk)}">
            ${key.label}
          </button>
        `;
      }
    });
    mainHtml += '</div>';
  });
  mainContainer.innerHTML = mainHtml;

  let numpadHtml = '';
  numpadLayout.forEach(row => {
    numpadHtml += '<div class="keyboard-row">';
    row.keys.forEach(key => {
      if (key.spacer) {
        numpadHtml += `<div class="key-spacer" style="width: ${key.width * 40}px;"></div>`;
      } else {
        const isSelected = state.blockedKeys.has(key.vk);
        const isDimmed = state.searchQuery && !matchesSearch(key.vk, key.label);
        numpadHtml += `
          <button class="kb-key ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}"
                  data-vk="${key.vk}"
                  style="width: ${key.width * 40}px; ${key.height ? `height: ${key.height * 40}px;` : ''}"
                  title="${getKeyName(key.vk)}">
            ${key.label}
          </button>
        `;
      }
    });
    numpadHtml += '</div>';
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
    numpadContainer.style.display = layout === 'full' ? 'block' : 'none';
  }
}

function renderSelectedKeys() {
  const container = document.getElementById('selectedKeys');
  const countEl = document.getElementById('selectedCount');
  const keys = Array.from(state.blockedKeys);
  const combos = state.blockedCombos || [];
  const totalCount = keys.length + combos.length;

  countEl.textContent = totalCount;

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
          <button class="remove-btn" data-vk="${vk}">×</button>
        </div>
      `).join('');
    html += `</div></div>`;
  }

  if (combos.length > 0) {
    html += `<div class="keys-section"><div class="keys-section-title">组合键 (${combos.length})</div><div class="selected-keys-row">`;
    html += combos
      .map((combo, idx) => `
        <div class="selected-key combo-key">
          <span>${combo.name || formatComboName(combo)}</span>
        </div>
      `).join('');
    html += `</div></div>`;
  }

  container.innerHTML = html;

  container.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const vkCode = parseInt(btn.dataset.vk);
      removeKey(vkCode);
    });
  });
}

function formatComboName(combo) {
  const parts = [];
  if (combo.modifiers?.ctrl) parts.push('Ctrl');
  if (combo.modifiers?.alt) parts.push('Alt');
  if (combo.modifiers?.shift) parts.push('Shift');
  if (combo.modifiers?.win) parts.push('Win');
  parts.push(`VK(${combo.key})`);
  return parts.join(' + ');
}

function toggleKey(vkCode) {
  if (state.blockedKeys.has(vkCode)) {
    state.blockedKeys.delete(vkCode);
  } else {
    state.blockedKeys.add(vkCode);
  }
  state.currentPreset = null;
  saveBlockedKeys();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
}

function removeKey(vkCode) {
  state.blockedKeys.delete(vkCode);
  state.currentPreset = null;
  saveBlockedKeys();
  renderKeys();
  updateKeyboardSelection();
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
}

async function saveBlockedKeys() {
  const result = await window.electronAPI.setBlockedKeys(Array.from(state.blockedKeys));
  state.enabled = result.hookActive;
  document.getElementById('enableToggle').checked = result.hookActive;
  updateStatus();
}

function updateStatus() {
  const badge = document.getElementById('statusBadge');
  const statusText = badge.querySelector('.status-text');

  badge.classList.remove('active', 'auto-active');

  const hasBlocking = state.blockedKeys.size > 0 || (state.blockedCombos && state.blockedCombos.length > 0);

  if (state.globalMode && hasBlocking) {
    badge.classList.add('active');
    statusText.textContent = '全局防护';
  } else if (state.autoMode && gameRunning) {
    badge.classList.add('auto-active');
    statusText.textContent = '作战中';
  } else if (state.enabled && hasBlocking) {
    badge.classList.add('active');
    statusText.textContent = '已激活';
  } else {
    statusText.textContent = '待机中';
  }
}

function updateAutoStatus(detectorStatus) {
  const statusEl = document.getElementById('autoStatus');
  const iconEl = statusEl.querySelector('.auto-status-icon');
  const textEl = statusEl.querySelector('.auto-status-text');

  if (!state.autoMode) {
    statusEl.classList.remove('running');
    iconEl.textContent = '⏸';
    textEl.textContent = '自动模式未启用';
    return;
  }

  if (detectorStatus && detectorStatus.currentProcess) {
    statusEl.classList.add('running');
    iconEl.textContent = '✓';
    textEl.textContent = `已检测到：${detectorStatus.currentProcess}`;
    gameRunning = true;
    currentGameProcess = detectorStatus.currentProcess;
  } else {
    statusEl.classList.remove('running');
    iconEl.textContent = '◎';
    textEl.textContent = '正在扫描游戏进程...';
    gameRunning = false;
    currentGameProcess = null;
  }

  updateStatus();
}

function setupGameListeners() {
  window.electronAPI.onGameDetected((processName) => {
    gameRunning = true;
    currentGameProcess = processName;
    showToast(`检测到游戏：${processName}，已自动启用屏蔽`, 'success');
    updateStatus();
    updateAutoStatus({ currentProcess: processName });
  });

  window.electronAPI.onGameExited((processName) => {
    gameRunning = false;
    currentGameProcess = null;
    showToast(`游戏已退出，屏蔽已关闭`, 'success');
    updateStatus();
    updateAutoStatus({ currentProcess: null });
  });

  window.electronAPI.onHookStatusChanged((status) => {
    updateStatus();
  });
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}

function bindEvents() {
  const enableToggle = document.getElementById('enableToggle');
  enableToggle.addEventListener('change', async () => {
    const enabled = enableToggle.checked;
    const result = await window.electronAPI.toggleEnabled(enabled);
    state.enabled = enabled;
    updateStatus();
    if (enabled && result.hookActive) {
      showToast('按键屏蔽已启用', 'success');
    } else {
      showToast('按键屏蔽已关闭');
    }
  });

  const autoModeToggle = document.getElementById('autoModeToggle');
  const autoModeToggle2 = document.getElementById('autoModeToggle2');

  async function handleAutoModeChange(checked) {
    autoModeToggle.checked = checked;
    autoModeToggle2.checked = checked;
    state.autoMode = checked;
    const result = await window.electronAPI.toggleAutoMode(checked);
    updateAutoStatus(result.detectorStatus);
    updateStatus();
    if (checked) {
      showToast('自动模式已开启', 'success');
    } else {
      showToast('自动模式已关闭');
    }
  }

  autoModeToggle.addEventListener('change', () => {
    handleAutoModeChange(autoModeToggle.checked);
  });

  autoModeToggle2.addEventListener('change', () => {
    handleAutoModeChange(autoModeToggle2.checked);
  });

  const autoStartToggle = document.getElementById('autoStartToggle');
  autoStartToggle.addEventListener('change', async () => {
    const enabled = autoStartToggle.checked;
    await window.electronAPI.toggleAutoStart(enabled);
    state.autoStart = enabled;
    if (enabled) {
      showToast('已设置开机自启', 'success');
    } else {
      showToast('已取消开机自启');
    }
  });

  const globalModeToggle = document.getElementById('globalModeToggle');
  globalModeToggle.addEventListener('change', async () => {
    const enabled = globalModeToggle.checked;
    const result = await window.electronAPI.toggleGlobalMode(enabled);
    state.globalMode = enabled;
    state.enabled = result.hookActive;
    document.getElementById('enableToggle').checked = result.hookActive;
    updateStatus();
    if (enabled) {
      showToast('全局模式已开启', 'success');
    } else {
      showToast('全局模式已关闭');
    }
  });

  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderKeys();
    updateKeyboardSelection();
  });

  document.querySelectorAll('.layout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      switchLayout(btn.dataset.layout);
    });
  });

  const clearBtn = document.getElementById('clearBtn');
  clearBtn.addEventListener('click', async () => {
    state.blockedKeys = new Set();
    state.blockedCombos = [];
    state.currentPreset = null;
    await saveBlockedKeys();
    await window.electronAPI.setBlockedCombos([]);
    renderKeys();
    updateKeyboardSelection();
    renderSelectedKeys();
    renderPresets();
    updatePresetTag();
    showToast('已清空所有屏蔽按键');
  });

  updatePresetTag();
}
