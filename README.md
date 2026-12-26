

# 键控 (KeyControl)

## 简介

键控是一款专为 Windows 平台设计的键盘屏蔽工具。该工具主要面向游戏玩家，能够有效屏蔽系统级快捷键（如 `Win` 键、`Alt+Tab` 等），防止在激战过程中因误触导致游戏窗口最小化或操作系统干预，从而提供沉浸式的游戏体验。

程序提供游戏预设和自定义按键规则，并支持“开启拦截 / 游戏运行时 / 关闭拦截”三种模式。游戏运行时模式仅在完整匹配当前预设的游戏进程后启用拦截，游戏退出后自动解除。

## 主要功能

- **🎮 游戏预设支持**：内置针对热门游戏的优化配置（如 Delta Force），无需复杂设置，一键应用。
- **⚡ 三种拦截模式**：支持始终拦截、仅在检测到预设游戏进程时拦截，以及完全关闭。
- **🛡️ 组合键屏蔽**：不仅支持屏蔽单键，还支持自定义复杂的组合键（支持 Ctrl, Alt, Shift, Win 修饰符）。
- **🖥️ 可视化键盘布局**：提供直观的图形化界面，通过点击键盘即可轻松选择要屏蔽的按键。
- **🟢 轻量级托盘运行**：程序常驻系统托盘，不占用任务栏空间，内存占用极低，后台静默工作。

## 技术架构 (v2.0.0)

- **桌面壳层**：基于 **Tauri 2**（复用 Windows 系统自带 Edge WebView2），安装包仅约 **8.5 MB**（含完整 Xbox Game Bar 小组件离线依赖），较原 Electron 版缩小约 11 倍。
- **核心拦截与进程检测**：纯 **Rust** 原生调用 Windows API（SetWindowsHookExW 低级键盘钩子 + CreateToolhelp32Snapshot 内存进程快照 + WinHTTP 每日密码同步），零外部子进程、零 .NET 运行时依赖。
- **前端 UI**：Keynote Dark 极简深色主题，2×2 机械键帽锁定主图标，自适应虚拟键盘、常用快捷键一键开关与运行中游戏进程拾取器。
- **本地配置**：完全兼容旧版配置路径（%APPDATA%\\keyboard-control\\config.json），预设、规则、收藏与托盘状态无缝继承。

## 安装与运行

### 环境要求
- 操作系统：Windows 10 / Windows 11
- 依赖组件：.NET Runtime (通常随程序打包或自动安装)

### 快速开始

1. **获取程序**：
   请前往项目的 [Gitee Releases](https://gitee.com/withsmile_1/keyboard-control/releases) 页面下载最新的安装包。

2. **安装**：
   运行下载的安装程序，按照安装向导提示完成安装。安装完成后，程序将自动启动并在右下角系统托盘区域显示图标。

3. **配置**：
   - 点击托盘图标打开主窗口。
   - 在 **预设** 标签页选择游戏预设，或切换到 **按键** 标签页自定义屏蔽规则。
   - 回到 **预设** 标签页，选择 **游戏运行时** 可随游戏自动启停，或选择 **开启拦截 / 关闭拦截** 手动控制。

## 使用指南

### 1. 屏蔽按键 (按键管理)
- 切换到 **按键** 标签页。
- 您可以通过点击界面上的虚拟键盘来选择按键，或者在下方输入框手动输入。
- 支持 **组合键** 捕获：点击“添加组合键”，按下您想要屏蔽的组合键（如 `Alt+Tab`），程序将自动识别并添加。

### 2. 使用预设 (Presets)
- 在 **预设** 标签页中，浏览系统预置的游戏配置。
- 点击任意预设卡片即可立即应用该预设的屏蔽规则。

### 3. 手动控制拦截
- 选择带进程名的游戏预设后，点击 **游戏运行时**，只有游戏实际运行时当前规则才会生效。
- 需要规则始终生效时点击 **开启拦截**；完全不需要屏蔽按键时点击 **关闭拦截**。
- “游戏运行时”模式会精确匹配当前预设中的进程名；检测失败时保持不拦截，避免在桌面误生效。

## 常见问题 (FAQ)

**Q: 为什么需要管理员权限？**
A: 拦截系统级键盘事件（尤其是低级别全局钩子）需要较高的系统权限，因此请确保程序在运行时具有足够的权限。

**Q: 屏蔽规则对桌面有效吗？**
A: “开启拦截”会让当前规则全局生效；希望只在游戏内生效时，请选择带进程名的游戏预设并切换到“游戏运行时”。

## Xbox Game Bar「今日密码」小组件

### 安装方式

使用安装版 `键控-*-setup.exe` 时，安装器会同时安装签名的「今日密码」小组件，无需单独运行 PowerShell。首次安装需要允许一次 Windows 管理员权限和证书信任操作。

portable 免安装版不会自动安装小组件。如需使用，请在管理员 PowerShell 中运行 portable 目录内的：

```powershell
powershell -ExecutionPolicy Bypass -File ".\resources\gamebar-widget\install-gamebar-widget.ps1" -OpenGameBar
```

安装日志：`C:\ProgramData\SentinelAssistant\gamebar-widget-install.log`。

### 具体使用方法

1. 启动键控，并保持主程序在后台运行。
2. 在主程序的悬浮窗设置中选择密码内容模式，并开启密码显示。
3. 按 `Win + G` 打开 Xbox Game Bar。
4. 点击顶部的「小组件菜单」。该菜单通常没有搜索框。
5. 在列表中找到「今日密码」，点击打开，并使用星标将其加入常用列表。
6. 将小组件拖到合适位置，点击 Game Bar 顶部的图钉，使其在关闭 Game Bar 后继续显示。
7. 拖动小组件窗口边缘可调整宽高，最低可缩到 `64px`。需要调低透明度时，在键控主界面的“悬浮窗设置”中降低“背景透明度”；小组件会同步该值，字体保持白色。
8. 主程序会自动同步零号大坝、长弓溪谷和巴克什的今日密码；未获取到数据时会显示等待同步。

如果刚安装后列表中没有显示，请重启 Game Bar：

```powershell
Get-Process GameBar,GameBarFTServer,GameBarWidgets -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Process "ms-gamebar:"
```

### 卸载方式

在 Windows「设置 → 应用 → 已安装的应用」中卸载键控，安装器会同步完成以下清理：

- 移除 `KeyboardControl.GameBarWidget` 小组件包；
- 移除仅供该小组件使用的 `CN=KeyboardControl` 自签名证书；
- 保留 Windows 自带的 .NET Native、VCLibs 和 Xbox Game Bar，不删除系统共享组件。

卸载日志：`C:\ProgramData\SentinelAssistant\gamebar-widget-uninstall.log`。

如果主程序目录已被手动删除，可在 PowerShell 中手动移除 Widget：

```powershell
Get-AppxPackage -Name "KeyboardControl.GameBarWidget" | Remove-AppxPackage
```

## 参与贡献

如果您发现了 Bug 或者有好的功能建议，欢迎在 [Issue 页面](https://gitee.com/withsmile_1/keyboard-control/issues) 提交反馈。

## 开源协议

本项目源码遵循 [MIT License](https://opensource.org/licenses/MIT)，详情请参阅项目根目录下的 LICENSE 文件。
