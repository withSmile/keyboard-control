const GAME_PRESETS = {
  'win_only': {
    id: 'win_only',
    name: '基础Win键锁定',
    icon: '🔒',
    description: '最基础配置，仅锁定左右Win键',
    processNames: [],
    blockedKeys: [0x5B, 0x5C],
    blockedCombos: [],
    recommended: false
  },
  'delta_force': {
    id: 'delta_force',
    name: '三角洲行动',
    icon: '🎯',
    description: '三角洲行动专用配置，屏蔽易误触的系统按键',
    processNames: ['DeltaForceClient-Win64-Shipping.exe', 'delta_force_launcher.exe'],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x7A,
      0x2C
    ],
    blockedCombos: [
      { modifiers: { alt: true }, key: 0x09, name: 'Alt+Tab' },
      { modifiers: { alt: true }, key: 0x1B, name: 'Alt+Esc' },
      { modifiers: { win: true }, key: 0x44, name: 'Win+D' },
      { modifiers: { win: true }, key: 0x45, name: 'Win+E' },
      { modifiers: { win: true }, key: 0x52, name: 'Win+R' },
      { modifiers: { win: true }, key: 0x09, name: 'Win+Tab' },
      { modifiers: { ctrl: true, shift: true }, key: 0x1B, name: 'Ctrl+Shift+Esc' }
    ],
    recommended: true
  },
  'fps_general': {
    id: 'fps_general',
    name: 'FPS战术通用',
    icon: '🔫',
    description: 'FPS射击游戏通用防误触配置',
    processNames: [],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x2C
    ],
    blockedCombos: [
      { modifiers: { alt: true }, key: 0x09, name: 'Alt+Tab' },
      { modifiers: { alt: true }, key: 0x1B, name: 'Alt+Esc' },
      { modifiers: { win: true }, key: 0x44, name: 'Win+D' }
    ],
    recommended: false
  },
  'moba_general': {
    id: 'moba_general',
    name: 'MOBA竞技通用',
    icon: '⚔️',
    description: '适用于英雄联盟等MOBA竞技游戏',
    processNames: ['LeagueClient.exe', 'League of Legends.exe'],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x70,
      0x2C
    ],
    blockedCombos: [
      { modifiers: { alt: true }, key: 0x09, name: 'Alt+Tab' },
      { modifiers: { win: true }, key: 0x44, name: 'Win+D' }
    ],
    recommended: false
  },
  'fullscreen_immersion': {
    id: 'fullscreen_immersion',
    name: '全屏沉浸模式',
    icon: '🛡️',
    description: '全面屏蔽系统干扰，最大程度保持沉浸',
    processNames: [],
    blockedKeys: [
      0x5B,
      0x5C,
      0x12,
      0xA4,
      0xA5,
      0x7B,
      0x7A,
      0x70,
      0x71,
      0x72,
      0x73,
      0x74,
      0x75,
      0x76,
      0x77,
      0x78,
      0x79,
      0x2C,
      0x1B
    ],
    blockedCombos: [
      { modifiers: { alt: true }, key: 0x09, name: 'Alt+Tab' },
      { modifiers: { alt: true }, key: 0x1B, name: 'Alt+Esc' },
      { modifiers: { alt: true }, key: 0x73, name: 'Alt+F4' },
      { modifiers: { ctrl: true }, key: 0x1B, name: 'Ctrl+Esc' },
      { modifiers: { ctrl: true, shift: true }, key: 0x1B, name: 'Ctrl+Shift+Esc' },
      { modifiers: { win: true }, key: 0x44, name: 'Win+D' },
      { modifiers: { win: true }, key: 0x45, name: 'Win+E' },
      { modifiers: { win: true }, key: 0x52, name: 'Win+R' },
      { modifiers: { win: true }, key: 0x09, name: 'Win+Tab' },
      { modifiers: { win: true }, key: 0x4C, name: 'Win+L' }
    ],
    recommended: false
  }
};

const PRESET_CATEGORIES = [
  { id: 'recommended', name: '推荐', presetIds: ['delta_force', 'fps_general'] },
  { id: 'all', name: '全部', presetIds: Object.keys(GAME_PRESETS) }
];

function getPreset(presetId) {
  return GAME_PRESETS[presetId] || null;
}

function getAllPresets() {
  return Object.values(GAME_PRESETS);
}

function getPresetsByCategory(categoryId) {
  const category = PRESET_CATEGORIES.find(c => c.id === categoryId);
  if (!category) return getAllPresets();
  return category.presetIds.map(id => GAME_PRESETS[id]).filter(Boolean);
}

module.exports = {
  GAME_PRESETS,
  PRESET_CATEGORIES,
  getPreset,
  getAllPresets,
  getPresetsByCategory
};
