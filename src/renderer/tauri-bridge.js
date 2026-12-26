/**
 * Tauri 2 -> window.electronAPI 兼容桥接层
 * 复用现有 Keynote Dark 前端代码，无需改动业务逻辑；
 * 在 Electron 环境或纯浏览器预览环境下自动保持静默不介入。
 */
(function initTauriBridge() {
  if (window.electronAPI || !window.__TAURI__) return;

  const { core, event } = window.__TAURI__;
  const invoke = core.invoke;
  const listen = event.listen;
  const S = window.__KEYCONTROL_STATIC__ || {
    allKeys: [],
    categories: [],
    tklLayout: [],
    numpadLayout: [],
    layoutPresets: [],
    gunCodes: [],
    gunCodeCategories: [],
    weaponList: [],
    streamerList: [],
    platformNames: {}
  };

  const keyNameMap = {};
  (S.allKeys || []).forEach(item => {
    keyNameMap[item.vkCode] = item.name;
  });

  function bindEvent(eventName, callback) {
    if (typeof callback !== 'function') return;
    listen(eventName, (ev) => callback(ev.payload));
  }

  window.electronAPI = {
    // ===== 应用与基础静态数据 =====
    getAppInfo: () => invoke('get_app_info'),
    getAllKeys: async () => S.allKeys,
    getCategories: async () => S.categories,
    getKeyboardLayout: async (type) => (type === 'numpad' ? S.numpadLayout : S.tklLayout),
    getLayoutPresets: async () => S.layoutPresets,
    getKeyName: async (vkCode) => keyNameMap[vkCode] || `VK(${vkCode})`,

    // ===== 配置与状态 =====
    getConfig: () => invoke('get_config'),
    getHookStatus: () => invoke('get_hook_status'),
    getDetectorStatus: () => invoke('get_detector_status'),
    getRunningProcesses: () => invoke('get_running_processes'),

    // ===== 屏蔽规则与按键捕获 =====
    setBlockedKeys: (keys, draftSourcePreset) =>
      invoke('set_blocked_keys', { keys, draftSourcePreset: draftSourcePreset ?? null }),
    setBlockedCombos: (combos, draftSourcePreset) =>
      invoke('set_blocked_combos', { combos, draftSourcePreset: draftSourcePreset ?? null }),
    captureKeyInput: (kind) => invoke('capture_key_input', { kind }),
    cancelKeyCapture: () => invoke('cancel_key_capture'),
    setInputDialogActive: (active) => invoke('set_input_dialog_active', { active: Boolean(active) }),

    // ===== 预设 CRUD =====
    getAllPresets: () => invoke('get_all_presets'),
    applyPreset: (presetId) => invoke('apply_preset', { presetId }),
    createUserPreset: (payload) => invoke('create_user_preset', { payload }),
    updateUserPreset: (presetId, payload) => invoke('update_user_preset', { presetId, payload }),
    deleteUserPreset: (presetId) => invoke('delete_user_preset', { presetId }),

    // ===== 拦截模式与系统设置 =====
    toggleAutoMode: (enabled) => invoke('toggle_auto_mode', { enabled: Boolean(enabled) }),
    toggleGlobalMode: (enabled) => invoke('toggle_global_mode', { enabled: Boolean(enabled) }),
    toggleAutoStart: (enabled) => invoke('toggle_auto_start', { enabled: Boolean(enabled) }),
    setCloseToTray: (enabled) => invoke('set_close_to_tray', { enabled: Boolean(enabled) }),
    setDeltaToolsEnabled: (enabled) => invoke('set_delta_tools_enabled', { enabled: Boolean(enabled) }),
    setFavoriteGunCodes: (ids) => invoke('set_favorite_gun_codes', { ids: Array.isArray(ids) ? ids : [] }),

    // ===== 桌面悬浮窗 =====
    setOverlayEnabled: (enabled) => invoke('set_overlay_enabled', { enabled: Boolean(enabled) }),
    setOverlayAlwaysOnTop: (enabled) => invoke('set_overlay_always_on_top', { enabled: Boolean(enabled) }),
    setOverlayShowStatus: (enabled) => invoke('set_overlay_show_status', { enabled: Boolean(enabled) }),
    setOverlayPosition: (position) => invoke('set_overlay_position', { position }),
    setOverlayAppearance: (appearance) => invoke('set_overlay_appearance', { appearance }),
    setOverlayContentMode: (mode) => invoke('set_overlay_content_mode', { mode }),
    startOverlayPositioning: () => invoke('start_overlay_positioning'),
    finishOverlayPositioning: () => invoke('finish_overlay_positioning'),
    startOverlayDrag: () => window.__TAURI__.window.getCurrentWindow().startDragging(),
    notifyOverlayReady: () => invoke('overlay_ready'),

    // ===== 导入导出 & 外链 =====
    exportConfig: () => invoke('export_config'),
    importConfig: () => invoke('import_config'),
    openExternalLink: (url) => invoke('open_external_link', { url: String(url || '') }),

    // ===== 改枪码静态数据 =====
    getAllGunCodes: async () => S.gunCodes,
    getGunCodeCategories: async () => S.gunCodeCategories,
    getGunCodesByCategory: async (categoryId) =>
      categoryId === 'all' ? S.gunCodes : S.gunCodes.filter(c => c.weaponCategory === categoryId),
    getGunCodesByWeapon: async (weaponName) => S.gunCodes.filter(c => c.weapon === weaponName),
    getGunCodesByStreamer: async (streamerName) => S.gunCodes.filter(c => c.streamer === streamerName),
    searchGunCodes: async (keyword) => {
      const q = String(keyword || '').toLowerCase().trim();
      if (!q) return S.gunCodes;
      return S.gunCodes.filter(c =>
        (c.weapon || '').toLowerCase().includes(q) ||
        (c.streamer || '').toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.tags && c.tags.some(t => t.toLowerCase().includes(q)))
      );
    },
    getWeaponList: async () => S.weaponList,
    getStreamerList: async () => S.streamerList,
    getPlatformNames: async () => S.platformNames,

    // ===== 后端推送事件监听 =====
    onHookStatusChanged: (cb) => bindEvent('hook-status-changed', cb),
    onGameDetected: (cb) => bindEvent('game-detected', cb),
    onGameExited: (cb) => bindEvent('game-exited', cb),
    onStateSynced: (cb) => bindEvent('state-synced', cb),
    onOverlayContext: (cb) => bindEvent('overlay-context', cb),
    onOverlayAppearance: (cb) => bindEvent('overlay-appearance', cb),
    onOverlayEditMode: (cb) => bindEvent('overlay-edit-mode', cb),
    onDailyPasswords: (cb) => bindEvent('daily-passwords', cb)
  };
})();
