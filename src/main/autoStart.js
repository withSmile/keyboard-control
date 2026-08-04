function getLaunchPath() {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

function getLoginItemOptions(openAtLogin) {
  return {
    openAtLogin,
    path: getLaunchPath(),
    args: ['--startup'],
    name: 'SentinelAssistant'
  };
}

async function isAutoStartEnabled(app) {
  return Boolean(app.getLoginItemSettings(getLoginItemOptions(false)).openAtLogin);
}

async function enableAutoStart(app) {
  app.setLoginItemSettings(getLoginItemOptions(true));
  return isAutoStartEnabled(app);
}

async function disableAutoStart(app) {
  app.setLoginItemSettings(getLoginItemOptions(false));
  return isAutoStartEnabled(app);
}

module.exports = {
  getLaunchPath,
  getLoginItemOptions,
  isAutoStartEnabled,
  enableAutoStart,
  disableAutoStart
};
