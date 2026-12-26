const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RENDERER_DIR = path.join(ROOT, 'src', 'renderer');
const OUT_DIR = path.join(ROOT, 'frontend-dist');
const TAURI_DATA_DIR = path.join(ROOT, 'src-tauri', 'data');

const keyCodesModule = require(path.join(ROOT, 'src', 'shared', 'keyCodes.js'));
const layoutModule = require(path.join(ROOT, 'src', 'shared', 'keyboardLayout.js'));
const presetsModule = require(path.join(ROOT, 'src', 'shared', 'gamePresets.js'));
const gunModule = require(path.join(ROOT, 'src', 'shared', 'gunBuildCodes.js'));

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

// 1. 导出共享数据给 Rust 编译期读取（单一事实源）
ensureDir(TAURI_DATA_DIR);
fs.writeFileSync(
  path.join(TAURI_DATA_DIR, 'presets.json'),
  JSON.stringify(presetsModule.getAllPresets(), null, 2),
  'utf8'
);
fs.writeFileSync(
  path.join(TAURI_DATA_DIR, 'keycodes.json'),
  JSON.stringify(keyCodesModule.getAllKeys(), null, 2),
  'utf8'
);

// 2. 重建 frontend-dist/
cleanDir(OUT_DIR);

// 复制样式、脚本与桥接层
for (const file of ['styles.css', 'renderer.js', 'overlay.css', 'overlay.js', 'tauri-bridge.js']) {
  copyFile(path.join(RENDERER_DIR, file), path.join(OUT_DIR, file));
}

// 复制应用图标资源
copyFile(path.join(ROOT, 'assets', 'app-icon.png'), path.join(OUT_DIR, 'assets', 'app-icon.png'));

// 3. 写入前端静态只读数据模块（避免大段只读数组反复走 IPC）
const staticData = {
  allKeys: keyCodesModule.getAllKeys(),
  categories: keyCodesModule.CATEGORIES,
  tklLayout: layoutModule.getTklLayout(),
  numpadLayout: layoutModule.getNumpadLayout(),
  layoutPresets: layoutModule.getLayoutPresets(),
  gunCodes: gunModule.GUN_BUILD_CODES,
  gunCodeCategories: gunModule.WEAPON_CATEGORIES,
  weaponList: gunModule.getWeaponList(),
  streamerList: gunModule.getStreamerList(),
  platformNames: gunModule.PLATFORM_NAMES
};
ensureDir(path.join(OUT_DIR, 'data'));
fs.writeFileSync(
  path.join(OUT_DIR, 'data', 'static-data.js'),
  `window.__KEYCONTROL_STATIC__ = ${JSON.stringify(staticData)};\n`,
  'utf8'
);

// 4. 处理 index.html 与 overlay.html，修正图标路径并注入静态数据与 Tauri 桥接层
const indexInject = `<script src="./data/static-data.js"></script>\n  <script src="./tauri-bridge.js"></script>\n  <script src="renderer.js"></script>`;
const indexHtml = fs.readFileSync(path.join(RENDERER_DIR, 'index.html'), 'utf8')
  .replaceAll('../../assets/app-icon.png', './assets/app-icon.png')
  .replace('<script src="renderer.js"></script>', indexInject);
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), indexHtml, 'utf8');

const overlayInject = `<script src="./data/static-data.js"></script>\n  <script src="./tauri-bridge.js"></script>\n  <script src="overlay.js"></script>`;
const overlayHtml = fs.readFileSync(path.join(RENDERER_DIR, 'overlay.html'), 'utf8')
  .replace('<script src="overlay.js"></script>', overlayInject);
fs.writeFileSync(path.join(OUT_DIR, 'overlay.html'), overlayHtml, 'utf8');

console.log(`Prepared frontend-dist and src-tauri/data (${presetsModule.getAllPresets().length} presets, ${keyCodesModule.getAllKeys().length} keys, ${gunModule.GUN_BUILD_CODES.length} gun codes).`);
