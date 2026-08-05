function migrateToManualMode(config = {}) {
  const normalized = {
    ...config,
    autoMode: false,
    globalMode: Boolean(config.globalMode)
  };

  return {
    config: normalized,
    changed: config.autoMode !== false || config.globalMode !== normalized.globalMode
  };
}

module.exports = { migrateToManualMode };
