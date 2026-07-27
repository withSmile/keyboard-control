let state = {
  blockedKeys: new Set(),
  enabled: false,
  autoMode: false,
  autoStart: false,
  currentPreset: null,
  currentCategory: '全部',
  searchQuery: ''
};

let allKeys = [];
let CATEGORIES = [];
let allPresets = [];
let gameRunning = false;
let currentGameProcess = null;

document.addEventListener('DOMContentLoaded', async () => {
  allKeys = window.electronAPI.getAllKeys();
  CATEGORIES = window.electronAPI.getCategories();
  allPresets = await window.electronAPI.getAllPresets();

  await loadConfig();
  setupTabs();
  renderPresets();
  renderCategoryTabs();
  renderKeys();
  renderSelectedKeys();
  updateStatus();
  bindEvents();
  setupGameListeners();
});

async function loadConfig() {
  const config = await window.electronAPI.getConfig();
  state.blockedKeys = new Set(config.blockedKeys);
  state.enabled = config.enabled;
  state.autoMode = config.autoMode;
  state.autoStart = config.autoStart;
  state.currentPreset = config.currentPreset;

  document.getElementById('enableToggle').checked = config.enabled;
  document.getElementById('autoModeToggle').checked = config.autoMode;
  document.getElementById('autoModeToggle2').checked = config.autoMode;
  document.getElementById('autoStartToggle').checked = config.autoStart;

  updateAutoStatus(config.detectorStatus);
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
        <span>${preset.blockedKeys.length} 键锁定</span>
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
    state.currentPreset = result.preset.id;
    state.enabled = result.hookActive;
    document.getElementById('enableToggle').checked = result.hookActive;

    renderPresets();
    renderKeys();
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

function renderSelectedKeys() {
  const container = document.getElementById('selectedKeys');
  const countEl = document.getElementById('selectedCount');
  const keys = Array.from(state.blockedKeys);

  countEl.textContent = keys.length;

  if (keys.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>尚未选择任何按键</p>
        <span>从上方点击按键添加到屏蔽列表</span>
      </div>
    `;
    return;
  }

  container.innerHTML = keys
    .sort((a, b) => a - b)
    .map(vk => `
      <div class="selected-key">
        <span>${window.electronAPI.getKeyName(vk)}</span>
        <button class="remove-btn" data-vk="${vk}">×</button>
      </div>
    `).join('');

  container.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const vkCode = parseInt(btn.dataset.vk);
      removeKey(vkCode);
    });
  });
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
  renderSelectedKeys();
  renderPresets();
  updatePresetTag();
}

function removeKey(vkCode) {
  state.blockedKeys.delete(vkCode);
  state.currentPreset = null;
  saveBlockedKeys();
  renderKeys();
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
  const toggle = document.getElementById('enableToggle');

  badge.classList.remove('active', 'auto-active');

  if (state.autoMode && gameRunning) {
    badge.classList.add('auto-active');
    statusText.textContent = '作战中';
  } else if (state.enabled && state.blockedKeys.size > 0) {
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

  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderKeys();
  });

  const clearBtn = document.getElementById('clearBtn');
  clearBtn.addEventListener('click', () => {
    state.blockedKeys = new Set();
    state.currentPreset = null;
    saveBlockedKeys();
    renderKeys();
    renderSelectedKeys();
    renderPresets();
    updatePresetTag();
    showToast('已清空所有屏蔽按键');
  });

  updatePresetTag();
}
