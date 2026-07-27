const GAME_PRESETS = {
  'delta_force': {
    id: 'delta_force',
    name: '三角洲行动',
    icon: '🎯',
    description: '专为三角洲行动优化，屏蔽游戏中容易误触的系统按键',
    processNames: ['DeltaForce.exe'],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x7A,
      0x2C
    ],
    recommended: true
  },
  'fps_general': {
    id: 'fps_general',
    name: 'FPS游戏通用',
    icon: '🔫',
    description: '通用FPS游戏防误触配置，屏蔽常用误触系统键',
    processNames: [],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x2C
    ],
    recommended: false
  },
  'moba_general': {
    id: 'moba_general',
    name: 'MOBA游戏通用',
    icon: '⚔️',
    description: '适用于英雄联盟、DOTA2等MOBA游戏',
    processNames: ['LeagueClient.exe', 'League of Legends.exe'],
    blockedKeys: [
      0x5B,
      0x5C,
      0x7B,
      0x70,
      0x2C
    ],
    recommended: false
  },
  'fullscreen_immersion': {
    id: 'fullscreen_immersion',
    name: '全屏沉浸模式',
    icon: '🎮',
    description: '全面屏蔽系统干扰键，最大程度保持游戏沉浸',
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
    recommended: false
  },
  'win_only': {
    id: 'win_only',
    name: '仅屏蔽Win键',
    icon: '⌨️',
    description: '最基础的防误触，仅屏蔽左右Win键',
    processNames: [],
    blockedKeys: [0x5B, 0x5C],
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
