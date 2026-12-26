# KeyControl

## Introduction

KeyControl is a keyboard blocking tool specifically designed for Windows. Primarily targeting gamers, it blocks system-level shortcuts such as the `Win` key and `Alt+Tab`, preventing accidental presses from minimizing the game window or triggering operating system actions during gameplay.

The program provides game presets and custom key rules with three modes: Enable Interception, While Game Is Running, and Disable Interception. Game detection uses an exact executable-name match and releases interception when the game exits.

## Key Features

- **🎮 Game Preset Support**: Includes optimized configurations for popular games (such as Delta Force), requiring no complex setup for one-click application.
- **⚡ Three Interception Modes**: Keep interception always on, enable it only while a configured game process is running, or turn it off completely.
- **🛡️ Combo Key Blocking**: Supports not only single-key blocking but also custom complex combination keys (supporting Ctrl, Alt, Shift, Win modifiers).
- **🖥️ Visual Keyboard Layout**: Provides an intuitive graphical interface where blocked keys can be easily selected by clicking on the keyboard.
- **🟢 Lightweight Tray Operation**: The program resides in the system tray, does not occupy taskbar space, has extremely low memory usage, and operates silently in the background.

## Technical Architecture (v2.0.0)

- **Desktop Shell**: Built on **Tauri 2** with the system WebView2 runtime, reducing the installer (including full Xbox Game Bar widget offline dependencies) to **~8.5 MB**.
- **Native Core**: Pure **Rust** using Win32 APIs (SetWindowsHookExW low-level keyboard hook, CreateToolhelp32Snapshot process snapshot detection, and WinHTTP daily password sync) with zero child-process spawning.
- **UI**: Keynote Dark minimalist interface with a 2×2 mechanical keycap icon, responsive virtual keyboard, process picker, and tray quick controls.
- **Local Configuration**: Fully compatible with %APPDATA%\\keyboard-control\\config.json.

## Installation & Running

### Environment Requirements
- Operating System: Windows 10 / Windows 11
- Dependencies: .NET Runtime (Usually packaged with the program or installed automatically)

### Quick Start

1. **Get the Program**:
   Please visit the project's [Gitee Releases](https://gitee.com/withsmile_1/keyboard-control/releases) page to download the latest installation package.

2. **Install**:
   Run the downloaded installer and follow the installation wizard prompts to complete the installation. Once installed, the program will start automatically and display an icon in the bottom-right system tray area.

3. **Configure**:
   - Click the tray icon to open the main window.
   - Select a game preset on the **Presets** tab, or switch to the **Keys** tab to customize blocking rules.
   - Return to the **Presets** tab and click **Enable Interception**. Click **Disable Interception** after playing.

## User Guide

### 1. Block Keys (Key Management)
- Switch to the **Keys** tab.
- You can select keys by clicking on the virtual keyboard in the interface, or manually enter them in the input box below.
- Supports **Combo Key** capture: Click "Add Combo Key," press the combination key you want to block (such as `Alt+Tab`), and the program will automatically identify and add it.

### 2. Use Presets
- Browse the system-preconfigured game configurations in the **Presets** tab.
- Click any preset card to immediately apply the preset's blocking rules.

### 3. Manual Interception Control
- Select a preset and save the blocking rules, then click **Enable Interception** to apply them immediately.
- Click **Disable Interception** whenever key blocking is no longer needed.
- KeyControl supports both manual interception and automatic game-process detection.

## Frequently Asked Questions (FAQ)

**Q: Why are administrator permissions required?**
A: Intercepting system-level keyboard events (especially low-level global hooks) requires high system privileges, so please ensure the program has sufficient permissions while running.

**Q: Are blocking rules effective on the desktop?**
A: Yes. After Enable Interception is selected, the current rules apply globally, including on the desktop. Select Disable Interception when blocking is no longer needed.

## Contributing

If you discover bugs or have suggestions for new features, welcome to submit feedback on the [Issue Page](https://gitee.com/withsmile_1/keyboard-control/issues).

## Open Source License

This project's source code follows the [MIT License](https://opensource.org/licenses/MIT). For details, please refer to the LICENSE file in the root directory of the project.
