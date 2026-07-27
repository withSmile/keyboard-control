let state = {
  blockedKeys: new Set(),
  enabled: false,
  currentCategory: '全部',
  searchQuery: ''
};

let allKeys = [];
let CATEGORIES = [];

document.addEventListener('DOMContentLoaded', async () => {
  allKeys = window.electronAPI.getAllKeys();
  CATEGORIES = window.electronAPI.getCategories();
  await loadConfig();
  renderCategoryTabs();
  renderKeys();
  renderSelectedKeys();
  updateStatus();
  bindEvents();
});

async function loadConfig() {
  const config = await window.electronAPI.getConfig();
  state.blockedKeys = new Set(config.blockedKeys);
  state.enabled = config.enabled;
  document.getElementById('enableToggle').checked = config.enabled;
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
  saveBlockedKeys();
  renderKeys();
  renderSelectedKeys();
}

function removeKey(vkCode) {
  state.blockedKeys.delete(vkCode);
  saveBlockedKeys();
  renderKeys();
  renderSelectedKeys();
}

async function saveBlockedKeys() {
  await window.electronAPI.setBlockedKeys(Array.from(state.blockedKeys));
  updateStatus();
}

function updateStatus() {
  const badge = document.getElementById('statusBadge');
  const statusText = badge.querySelector('.status-text');
  const toggle = document.getElementById('enableToggle');

  if (state.enabled && state.blockedKeys.size > 0) {
    badge.classList.add('active');
    statusText.textContent = '运行中';
  } else {
    badge.classList.remove('active');
    if (!state.enabled) {
      statusText.textContent = '未启用';
    } else {
      statusText.textContent = '无按键';
    }
  }
}

function bindEvents() {
  const toggle = document.getElementById('enableToggle');
  toggle.addEventListener('change', async () => {
    state.enabled = toggle.checked;
    await window.electronAPI.toggleEnabled(state.enabled);
    updateStatus();
  });

  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderKeys();
  });

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      applyPreset(btn.dataset.preset);
    });
  });
}

function applyPreset(preset) {
  switch (preset) {
    case 'win':
      state.blockedKeys = new Set([0x5B, 0x5C]);
      break;
    case 'fkeys':
      state.blockedKeys = new Set();
      for (let i = 0x70; i <= 0x7B; i++) {
        state.blockedKeys.add(i);
      }
      break;
    case 'modifiers':
      state.blockedKeys = new Set([0x5B, 0x5C, 0x12, 0xA4, 0xA5]);
      break;
    case 'clear':
      state.blockedKeys = new Set();
      break;
  }
  saveBlockedKeys();
  renderKeys();
  renderSelectedKeys();
}
