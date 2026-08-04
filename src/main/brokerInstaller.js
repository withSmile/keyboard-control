const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function getBrokerInstallerPath(resourcesPath = process.resourcesPath) {
  return path.join(resourcesPath, 'hook-broker', 'install-hook-broker.ps1');
}

function installBroker(resourcesPath) {
  const scriptPath = getBrokerInstallerPath(resourcesPath);
  if (!fs.existsSync(scriptPath)) {
    return Promise.resolve({ success: false, error: '高权限键盘服务安装脚本不存在' });
  }

  return new Promise(resolve => {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath
    ], {
      windowsHide: true,
      stdio: 'ignore'
    });
    child.once('error', error => resolve({ success: false, error: error.message }));
    child.once('exit', code => resolve(code === 0
      ? { success: true }
      : { success: false, error: `高权限键盘服务安装失败 (${code})` }));
  });
}

module.exports = { getBrokerInstallerPath, installBroker };
