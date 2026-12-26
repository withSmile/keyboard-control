const clock = document.getElementById('clock');
const timeElement = document.getElementById('clockTime');
const dateElement = document.getElementById('clockDate');
const finishButton = document.getElementById('finishButton');
const passwordGrid = document.getElementById('passwordGrid');
const passwordState = document.getElementById('passwordState');
const passwordPanel = document.querySelector('.password-panel');
const overlayLabel = document.getElementById('overlayLabel');

const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'long'
});

let timer = null;
let lastPasswordStatus = '正在同步';
let lastContext = null;

function updateClock() {
  const now = new Date();
  timeElement.textContent = timeFormatter.format(now);
  dateElement.textContent = dateFormatter.format(now);
  clearTimeout(timer);
  timer = setTimeout(updateClock, 1000 - now.getMilliseconds());
}

function renderStatusLine() {
  const showPasswords = Boolean(lastContext?.showPasswords);
  const hookActive = Boolean(lastContext?.hookActive);
  clock.classList.toggle('intercept-active', hookActive);

  if (showPasswords) {
    passwordState.textContent = lastPasswordStatus;
    passwordState.classList.toggle('active', hookActive);
    return;
  }

  if (lastContext?.showStatus === false) {
    passwordState.style.display = 'none';
    return;
  }

  passwordState.style.display = 'inline-block';
  const presetName = lastContext?.presetName || '自定义规则';
  const mode = lastContext?.interceptionMode || 'off';
  if (hookActive) {
    passwordState.textContent = `拦截中 · ${presetName}`;
    passwordState.classList.add('active');
  } else if (mode === 'auto') {
    passwordState.textContent = `等待游戏 · ${presetName}`;
    passwordState.classList.remove('active');
  } else {
    passwordState.textContent = '拦截已关闭';
    passwordState.classList.remove('active');
  }
}

window.electronAPI.onOverlayEditMode((enabled) => {
  clock.classList.toggle('editing', enabled);
});

window.electronAPI.onDailyPasswords(data => {
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  lastPasswordStatus = entries.length > 0
    ? (data.stale ? '缓存数据' : '已同步')
    : '待更新';

  renderStatusLine();

  if (entries.length === 0) {
    passwordGrid.innerHTML = '<div class="password-empty">今日密码待数据源更新</div>';
    return;
  }

  const shortNames = {
    '零号大坝': '大坝',
    '长弓溪谷': '溪谷',
    '巴克什': '巴克什',
    '航天基地': '航天',
    '潮汐监狱': '监狱',
    'AZ3': 'AZ3'
  };
  passwordGrid.innerHTML = entries.map(item => `
    <div class="password-item">
      <span>${shortNames[item.mapName] || item.mapName}</span>
      <strong>${item.secret}</strong>
    </div>
  `).join('');
});

window.electronAPI.onOverlayAppearance(appearance => {
  const lightness = Math.max(8, Math.min(52, Number(appearance?.lightness) || 27));
  const opacity = Math.max(35, Math.min(95, Number(appearance?.opacity) || 78)) / 100;
  document.documentElement.style.setProperty('--surface-lightness', lightness);
  document.documentElement.style.setProperty('--surface-opacity', opacity);
});

window.electronAPI.onOverlayContext(context => {
  lastContext = context || null;
  const showPasswords = Boolean(context?.showPasswords);
  clock.classList.toggle('clock-only', !showPasswords);
  passwordPanel.classList.toggle('clock-only', !showPasswords);
  overlayLabel.textContent = showPasswords ? '今日密码' : '当前时间';
  if (showPasswords) {
    passwordState.style.display = 'inline-block';
  }
  renderStatusLine();
});

finishButton.addEventListener('click', () => {
  window.electronAPI.finishOverlayPositioning();
});

// 兼容 Tauri 2 (WebView2) 原生窗口拖动：编辑态下按住悬浮窗任意非按钮区域即可拖动
function handleOverlayDragStart(event) {
  if (event.button !== 0) return;
  if (!clock.classList.contains('editing')) return;
  if (event.target.closest('#finishButton')) return;
  if (typeof window.electronAPI.startOverlayDrag === 'function') {
    event.preventDefault();
    Promise.resolve(window.electronAPI.startOverlayDrag()).catch(() => {});
  }
}

passwordPanel.addEventListener('mousedown', handleOverlayDragStart);
const editToolbar = document.querySelector('.edit-toolbar');
if (editToolbar) {
  editToolbar.addEventListener('mousedown', handleOverlayDragStart);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateClock();
});

updateClock();
if (typeof window.electronAPI.notifyOverlayReady === 'function') {
  Promise.resolve(window.electronAPI.notifyOverlayReady()).catch(() => {});
}
