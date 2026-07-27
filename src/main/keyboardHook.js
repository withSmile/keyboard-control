const koffi = require('koffi');

const user32 = koffi.load('user32.dll');

const WH_KEYBOARD_LL = 13;
const HC_ACTION = 0;
const WM_KEYDOWN = 0x0100;
const WM_KEYUP = 0x0101;
const WM_SYSKEYDOWN = 0x0104;
const WM_SYSKEYUP = 0x0105;

const KBDLLHOOKSTRUCT = koffi.struct('KBDLLHOOKSTRUCT', {
  vkCode: 'unsigned int',
  scanCode: 'unsigned int',
  flags: 'unsigned int',
  time: 'unsigned int',
  dwExtraInfo: 'uint64_t'
});

const LowLevelKeyboardProc = koffi.proto(
  '__stdcall',
  'LowLevelKeyboardProc',
  'long',
  ['int', 'uintptr_t', 'void *']
);

const SetWindowsHookExW = user32.func(
  'SetWindowsHookExW',
  'long',
  ['int', koffi.pointer(LowLevelKeyboardProc), 'long', 'unsigned int']
);

const CallNextHookEx = user32.func(
  'CallNextHookEx',
  'long',
  ['long', 'int', 'uintptr_t', 'long']
);

const UnhookWindowsHookEx = user32.func(
  'UnhookWindowsHookEx',
  'int',
  ['long']
);

let hookHandle = 0;
let registeredCb = null;
let blockedKeys = new Set();
let isHookActive = false;

function setBlockedKeys(keys) {
  blockedKeys = new Set(keys);
}

function addBlockedKey(vkCode) {
  blockedKeys.add(vkCode);
}

function removeBlockedKey(vkCode) {
  blockedKeys.delete(vkCode);
}

function isKeyBlocked(vkCode) {
  return blockedKeys.has(vkCode);
}

function keyboardHookProc(nCode, wParam, lParam) {
  try {
    if (nCode === HC_ACTION) {
      const kbStruct = koffi.as(lParam, KBDLLHOOKSTRUCT);
      const vkCode = kbStruct.vkCode;

      if (blockedKeys.has(vkCode)) {
        if (wParam === WM_KEYDOWN || wParam === WM_SYSKEYDOWN ||
            wParam === WM_KEYUP || wParam === WM_SYSKEYUP) {
          return 1;
        }
      }
    }
  } catch (e) {
    console.error('Hook error:', e);
  }
  return CallNextHookEx(hookHandle, nCode, wParam, lParam);
}

function installHook() {
  if (isHookActive) return true;

  registeredCb = koffi.register(keyboardHookProc, koffi.pointer(LowLevelKeyboardProc));

  hookHandle = SetWindowsHookExW(WH_KEYBOARD_LL, registeredCb, 0, 0);

  if (hookHandle === 0) {
    isHookActive = false;
    koffi.unregister(registeredCb);
    registeredCb = null;
    return false;
  }

  isHookActive = true;
  return true;
}

function uninstallHook() {
  if (!isHookActive) return true;

  const result = UnhookWindowsHookEx(hookHandle);
  hookHandle = 0;
  isHookActive = false;

  if (registeredCb) {
    koffi.unregister(registeredCb);
    registeredCb = null;
  }

  return result !== 0;
}

function getHookStatus() {
  return {
    active: isHookActive,
    blockedKeys: Array.from(blockedKeys)
  };
}

module.exports = {
  installHook,
  uninstallHook,
  setBlockedKeys,
  addBlockedKey,
  removeBlockedKey,
  isKeyBlocked,
  getHookStatus
};
