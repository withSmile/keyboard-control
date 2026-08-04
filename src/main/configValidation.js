const path = require('path');
const crypto = require('crypto');
const { getKeyName } = require('../shared/keyCodes');

const DEFAULT_CONFIG = Object.freeze({
  blockedKeys: [0x5B, 0x5C],
  blockedCombos: [],
  autoMode: false,
  autoStart: false,
  globalMode: false,
  currentPreset: 'win_only',
  draftSourcePreset: null,
  userPresets: [],
  minimizeToTray: true,
  overlayEnabled: true,
  overlayAlwaysOnTop: true,
  overlayPosition: null,
  overlayAppearance: { lightness: 27, opacity: 78 },
  overlayContentMode: 'auto'
});

function cleanPresetText(value, maxLength) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLength);
}

function cleanProcessNames(value) {
  const entries = Array.isArray(value) ? value : String(value ?? '').split(/[,，;；\n]+/);
  const names = entries
    .map(item => path.win32.basename(String(item).trim()).slice(0, 80))
    .filter(name => /^[^<>:"/\\|?*\u0000-\u001f]+\.exe$/i.test(name));
  return [...new Set(names.map(name => name.toLowerCase()))].slice(0, 10);
}

function normalizeBlockedKeys(value) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map(Number)
    .filter(key => Number.isInteger(key) && key >= 1 && key <= 255)
  )].slice(0, 255);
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
    const parts = Object.entries(modifiers)
      .filter(([, enabled]) => enabled)
      .map(([name]) => name === 'win' ? 'Win' : name[0].toUpperCase() + name.slice(1));
    parts.push(getKeyName(key));
    combos.push({ modifiers, key, name: parts.join(' + ') });
  }
  return combos.slice(0, 64);
}

function cleanPresetId(value, idFactory = () => `user_${crypto.randomUUID()}`) {
  const id = String(value ?? '');
  return /^user_[a-zA-Z0-9_-]{1,80}$/.test(id) ? id : idFactory();
}

function normalizeUserPreset(value, idFactory) {
  const preset = value && typeof value === 'object' ? value : {};
  return {
    id: cleanPresetId(preset.id, idFactory),
    name: cleanPresetText(preset.name, 40) || '未命名预设',
    description: cleanPresetText(preset.description, 120),
    icon: cleanPresetText(preset.icon, 8) || '🎮',
    isUser: true,
    processNames: cleanProcessNames(preset.processNames),
    blockedKeys: normalizeBlockedKeys(preset.blockedKeys),
    blockedCombos: normalizeBlockedCombos(preset.blockedCombos)
  };
}

function normalizeAppearance(value) {
  const appearance = value && typeof value === 'object' ? value : {};
  const lightness = Number(appearance.lightness);
  const opacity = Number(appearance.opacity);
  return {
    lightness: Number.isFinite(lightness) ? Math.min(80, Math.max(10, lightness)) : 27,
    opacity: Number.isFinite(opacity) ? Math.min(100, Math.max(20, opacity)) : 78
  };
}

function normalizeConfig(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const currentPreset = cleanPresetText(input.currentPreset, 96) || DEFAULT_CONFIG.currentPreset;
  const draftSourcePreset = input.draftSourcePreset == null ? null : cleanPresetText(input.draftSourcePreset, 96) || null;
  const overlayPosition = input.overlayPosition && typeof input.overlayPosition === 'object'
    ? {
        x: Math.round(Number(input.overlayPosition.x) || 0),
        y: Math.round(Number(input.overlayPosition.y) || 0)
      }
    : null;

  return {
    ...DEFAULT_CONFIG,
    blockedKeys: normalizeBlockedKeys(input.blockedKeys ?? DEFAULT_CONFIG.blockedKeys),
    blockedCombos: normalizeBlockedCombos(input.blockedCombos),
    autoMode: Boolean(input.autoMode),
    autoStart: Boolean(input.autoStart),
    globalMode: Boolean(input.globalMode),
    currentPreset,
    draftSourcePreset,
    userPresets: (Array.isArray(input.userPresets) ? input.userPresets : []).slice(0, 50).map(preset => normalizeUserPreset(preset)),
    minimizeToTray: input.minimizeToTray !== false,
    overlayEnabled: input.overlayEnabled !== false,
    overlayAlwaysOnTop: input.overlayAlwaysOnTop !== false,
    overlayPosition,
    overlayAppearance: normalizeAppearance(input.overlayAppearance),
    overlayContentMode: ['auto', 'clock', 'delta'].includes(input.overlayContentMode) ? input.overlayContentMode : 'auto',
    dailyPasswords: input.dailyPasswords && typeof input.dailyPasswords === 'object' ? input.dailyPasswords : undefined
  };
}

function normalizeImportedConfig(value, idFactory) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('配置文件格式无效');
  }
  return {
    blockedKeys: Array.isArray(value.blockedKeys) ? normalizeBlockedKeys(value.blockedKeys) : undefined,
    blockedCombos: Array.isArray(value.blockedCombos) ? normalizeBlockedCombos(value.blockedCombos) : undefined,
    userPresets: Array.isArray(value.userPresets)
      ? value.userPresets.slice(0, 50).map(preset => normalizeUserPreset(preset, idFactory))
      : undefined,
    minimizeToTray: typeof value.settings?.minimizeToTray === 'boolean'
      ? value.settings.minimizeToTray
      : undefined
  };
}

module.exports = {
  DEFAULT_CONFIG,
  cleanPresetText,
  cleanProcessNames,
  normalizeBlockedKeys,
  normalizeBlockedCombos,
  normalizeConfig,
  normalizeImportedConfig,
  normalizeUserPreset
};
