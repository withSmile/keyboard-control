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
function updateClock() {
  const now = new Date();
  timeElement.textContent = timeFormatter.format(now);
  dateElement.textContent = dateFormatter.format(now);
  clearTimeout(timer);
  timer = setTimeout(updateClock, 1000 - now.getMilliseconds());
}

window.electronAPI.onOverlayEditMode((enabled) => {
  clock.classList.toggle('editing', enabled);
});

window.electronAPI.onDailyPasswords(data => {
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  passwordState.textContent = entries.length > 0
    ? (data.stale ? '缓存数据' : '已同步')
    : '待更新';

  if (entries.length === 0) {
    passwordGrid.innerHTML = '<div class="password-empty">今日密码待数据源更新</div>';
    return;
  }

  const shortNames = {
    '零号大坝': '大坝',
    '长弓溪谷': '溪谷',
    '巴克什': '巴克什',
    '航天基地': '航天',
    '潮汐监狱': '监狱'
  };
  passwordGrid.replaceChildren(...entries.map(item => {
    const container = document.createElement('div');
    const name = document.createElement('span');
    const secret = document.createElement('strong');
    container.className = 'password-item';
    name.textContent = shortNames[item.mapName] || item.mapName;
    secret.textContent = item.secret;
    container.append(name, secret);
    return container;
  }));
});

window.electronAPI.onOverlayAppearance(appearance => {
  const lightness = Math.max(8, Math.min(52, Number(appearance?.lightness) || 27));
  const opacity = Math.max(35, Math.min(95, Number(appearance?.opacity) || 78)) / 100;
  document.documentElement.style.setProperty('--surface-lightness', lightness);
  document.documentElement.style.setProperty('--surface-opacity', opacity);
});

window.electronAPI.onOverlayContext(context => {
  const showPasswords = Boolean(context?.showPasswords);
  clock.classList.toggle('clock-only', !showPasswords);
  passwordPanel.classList.toggle('clock-only', !showPasswords);
  overlayLabel.textContent = showPasswords ? '今日密码' : '当前时间';
  passwordState.textContent = showPasswords ? passwordState.textContent : '通用悬浮';
});

finishButton.addEventListener('click', () => {
  window.electronAPI.finishOverlayPositioning();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateClock();
});

updateClock();
