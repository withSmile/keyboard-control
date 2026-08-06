const VALID_MODES = new Set(['off', 'on', 'auto']);

function normalizeInterceptionMode(config = {}) {
  const mode = VALID_MODES.has(config.interceptionMode)
    ? config.interceptionMode
    : config.globalMode
      ? 'on'
      : 'off';
  const normalized = {
    ...config,
    interceptionMode: mode,
    autoMode: mode === 'auto',
    globalMode: mode === 'on'
  };

  return {
    config: normalized,
    changed: config.interceptionMode !== mode ||
      config.autoMode !== normalized.autoMode ||
      config.globalMode !== normalized.globalMode
  };
}

function shouldActivateHook({ mode, inputDialogActive, gameRunning, hasBlocking }) {
  if (inputDialogActive || !hasBlocking) return false;
  if (mode === 'on') return true;
  return mode === 'auto' && Boolean(gameRunning);
}

module.exports = { normalizeInterceptionMode, shouldActivateHook };
