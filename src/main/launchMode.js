const STARTUP_SWITCH = '--startup';

function isStartupInvocation(argv) {
  return Array.isArray(argv) && argv.some(argument =>
    String(argument || '').trim().replace(/^['"]|['"]$/g, '') === STARTUP_SWITCH
  );
}

module.exports = {
  STARTUP_SWITCH,
  isStartupInvocation
};
