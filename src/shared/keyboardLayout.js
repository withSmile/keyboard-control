const TKL_LAYOUT = [
  {
    row: 0,
    keys: [
      { vk: 0x1B, label: 'Esc', width: 1 },
      { vk: null, label: '', width: 0.5, spacer: true },
      { vk: 0x70, label: 'F1', width: 1 },
      { vk: 0x71, label: 'F2', width: 1 },
      { vk: 0x72, label: 'F3', width: 1 },
      { vk: 0x73, label: 'F4', width: 1 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x74, label: 'F5', width: 1 },
      { vk: 0x75, label: 'F6', width: 1 },
      { vk: 0x76, label: 'F7', width: 1 },
      { vk: 0x77, label: 'F8', width: 1 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x78, label: 'F9', width: 1 },
      { vk: 0x79, label: 'F10', width: 1 },
      { vk: 0x7A, label: 'F11', width: 1 },
      { vk: 0x7B, label: 'F12', width: 1 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x2C, label: 'PrtSc', width: 1 },
      { vk: 0x91, label: 'ScrLk', width: 1 },
      { vk: 0x13, label: 'Pause', width: 1 }
    ]
  },
  {
    row: 1,
    keys: [
      { vk: 0xC0, label: '` ~', width: 1 },
      { vk: 0x31, label: '1 !', width: 1 },
      { vk: 0x32, label: '2 @', width: 1 },
      { vk: 0x33, label: '3 #', width: 1 },
      { vk: 0x34, label: '4 $', width: 1 },
      { vk: 0x35, label: '5 %', width: 1 },
      { vk: 0x36, label: '6 ^', width: 1 },
      { vk: 0x37, label: '7 &', width: 1 },
      { vk: 0x38, label: '8 *', width: 1 },
      { vk: 0x39, label: '9 (', width: 1 },
      { vk: 0x30, label: '0 )', width: 1 },
      { vk: 0xBD, label: '- _', width: 1 },
      { vk: 0xBB, label: '= +', width: 1 },
      { vk: 0x08, label: 'Backspace', width: 2 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x2D, label: 'Ins', width: 1 },
      { vk: 0x24, label: 'Home', width: 1 },
      { vk: 0x21, label: 'PgUp', width: 1 }
    ]
  },
  {
    row: 2,
    keys: [
      { vk: 0x09, label: 'Tab', width: 1.5 },
      { vk: 0x51, label: 'Q', width: 1 },
      { vk: 0x57, label: 'W', width: 1 },
      { vk: 0x45, label: 'E', width: 1 },
      { vk: 0x52, label: 'R', width: 1 },
      { vk: 0x54, label: 'T', width: 1 },
      { vk: 0x59, label: 'Y', width: 1 },
      { vk: 0x55, label: 'U', width: 1 },
      { vk: 0x49, label: 'I', width: 1 },
      { vk: 0x4F, label: 'O', width: 1 },
      { vk: 0x50, label: 'P', width: 1 },
      { vk: 0xDB, label: '[ {', width: 1 },
      { vk: 0xDD, label: '] }', width: 1 },
      { vk: 0xDC, label: '\\ |', width: 1.5 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x2E, label: 'Del', width: 1 },
      { vk: 0x23, label: 'End', width: 1 },
      { vk: 0x22, label: 'PgDn', width: 1 }
    ]
  },
  {
    row: 3,
    keys: [
      { vk: 0x14, label: 'Caps', width: 1.75 },
      { vk: 0x41, label: 'A', width: 1 },
      { vk: 0x53, label: 'S', width: 1 },
      { vk: 0x44, label: 'D', width: 1 },
      { vk: 0x46, label: 'F', width: 1 },
      { vk: 0x47, label: 'G', width: 1 },
      { vk: 0x48, label: 'H', width: 1 },
      { vk: 0x4A, label: 'J', width: 1 },
      { vk: 0x4B, label: 'K', width: 1 },
      { vk: 0x4C, label: 'L', width: 1 },
      { vk: 0xBA, label: '; :', width: 1 },
      { vk: 0xDE, label: '\' "', width: 1 },
      { vk: 0x0D, label: 'Enter', width: 2.25 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: null, label: '', width: 3, spacer: true }
    ]
  },
  {
    row: 4,
    keys: [
      { vk: 0xA0, label: 'Shift', width: 2.25 },
      { vk: 0x5A, label: 'Z', width: 1 },
      { vk: 0x58, label: 'X', width: 1 },
      { vk: 0x43, label: 'C', width: 1 },
      { vk: 0x56, label: 'V', width: 1 },
      { vk: 0x42, label: 'B', width: 1 },
      { vk: 0x4E, label: 'N', width: 1 },
      { vk: 0x4D, label: 'M', width: 1 },
      { vk: 0xBC, label: ', <', width: 1 },
      { vk: 0xBE, label: '. >', width: 1 },
      { vk: 0xBF, label: '/ ?', width: 1 },
      { vk: 0xA1, label: 'Shift', width: 2.75 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: null, label: '', width: 1, spacer: true },
      { vk: 0x26, label: '↑', width: 1 },
      { vk: null, label: '', width: 1, spacer: true }
    ]
  },
  {
    row: 5,
    keys: [
      { vk: 0xA2, label: 'Ctrl', width: 1.25 },
      { vk: 0x5B, label: 'Win', width: 1.25 },
      { vk: 0xA4, label: 'Alt', width: 1.25 },
      { vk: 0x20, label: 'Space', width: 6.25 },
      { vk: 0xA5, label: 'Alt', width: 1.25 },
      { vk: 0x5C, label: 'Win', width: 1.25 },
      { vk: 0x29, label: 'Menu', width: 1.25 },
      { vk: 0xA3, label: 'Ctrl', width: 1.25 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x25, label: '←', width: 1 },
      { vk: 0x28, label: '↓', width: 1 },
      { vk: 0x27, label: '→', width: 1 }
    ]
  }
];

const NUMPAD_LAYOUT = [
  {
    row: 0,
    keys: [
      { vk: 0x90, label: 'Num', width: 1 },
      { vk: null, label: '', width: 0.25, spacer: true },
      { vk: 0x6F, label: '/', width: 1 },
      { vk: 0x6A, label: '*', width: 1 },
      { vk: 0x6D, label: '-', width: 1 }
    ]
  },
  {
    row: 1,
    keys: [
      { vk: 0x67, label: '7', width: 1 },
      { vk: 0x68, label: '8', width: 1 },
      { vk: 0x69, label: '9', width: 1 },
      { vk: 0x6B, label: '+', width: 1, height: 2 }
    ]
  },
  {
    row: 2,
    keys: [
      { vk: 0x64, label: '4', width: 1 },
      { vk: 0x65, label: '5', width: 1 },
      { vk: 0x66, label: '6', width: 1 }
    ]
  },
  {
    row: 3,
    keys: [
      { vk: 0x61, label: '1', width: 1 },
      { vk: 0x62, label: '2', width: 1 },
      { vk: 0x63, label: '3', width: 1 },
      { vk: 0x0D, label: 'Enter', width: 1, height: 2 }
    ]
  },
  {
    row: 4,
    keys: [
      { vk: 0x60, label: '0', width: 2 },
      { vk: 0x6E, label: '.', width: 1 }
    ]
  }
];

const LAYOUT_PRESETS = {
  tkl: {
    id: 'tkl',
    name: 'TKL (87键)',
    description: '无小键盘，游戏玩家首选'
  },
  full: {
    id: 'full',
    name: '全尺寸 (104键)',
    description: '包含小键盘'
  },
  compact: {
    id: 'compact',
    name: '紧凑 (60%)',
    description: '仅主键盘区，极简布局'
  }
};

function getLayoutPresets() {
  return Object.values(LAYOUT_PRESETS);
}

function getTklLayout() {
  return TKL_LAYOUT;
}

function getNumpadLayout() {
  return NUMPAD_LAYOUT;
}

function getFullLayout() {
  return {
    main: TKL_LAYOUT,
    numpad: NUMPAD_LAYOUT
  };
}

module.exports = {
  TKL_LAYOUT,
  NUMPAD_LAYOUT,
  LAYOUT_PRESETS,
  getLayoutPresets,
  getTklLayout,
  getNumpadLayout,
  getFullLayout
};
