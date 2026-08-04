function isStartupCommand(commandLine) {
  return Array.isArray(commandLine) && commandLine.includes('--startup');
}

function shouldShowWindowForSecondInstance(commandLine) {
  return !isStartupCommand(commandLine);
}

module.exports = { isStartupCommand, shouldShowWindowForSecondInstance };
