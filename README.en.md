# Keyboard Control

## Introduction

Keyboard Control is a keyboard blocking tool specifically designed for the Windows platform. Primarily targeting gamers, this tool effectively blocks system-level shortcuts (such as the `Win` key, `Alt+Tab`, etc.), preventing accidental presses from minimizing the game window or triggering operating system interventions during intense gameplay, thereby providing an immersive gaming experience.

The program supports "Preset Mode" and "Manual Mode," and features process detection capabilities to enable automatic starting and stopping.

## Key Features

- **🎮 Game Preset Support**: Includes optimized configurations for popular games (such as Delta Force), requiring no complex setup for one-click application.
- **⚡ Smart Auto Detection**: Monitors specified game processes. Blocking rules are automatically enabled when the game starts and the system is automatically restored after the game exits.
- **🛡️ Combo Key Blocking**: Supports not only single-key blocking but also custom complex combination keys (supporting Ctrl, Alt, Shift, Win modifiers).
- **🖥️ Visual Keyboard Layout**: Provides an intuitive graphical interface where blocked keys can be easily selected by clicking on the keyboard.
- **🟢 Lightweight Tray Operation**: The program resides in the system tray, does not occupy taskbar space, has extremely low memory usage, and operates silently in the background.

## Technical Architecture

- **Frontend UI**: Built based on the [Electron](https://www.electronjs.org/) framework, using native HTML/CSS/JS to render the interface.
- **Core Interception**: Utilizes a native Hook host (`KeyboardHookHost`) written in C#, leveraging Windows APIs (`Low-Level Keyboard Hook`) for low-level keyboard event interception, ensuring the timeliness and stability of blocking.
- **Process Monitoring**: Features an independent built-in process detection module to monitor the running status of target games in real-time.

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
   - Enable the **Auto Detect** function on the **Settings** tab and select the game processes to associate.

## User Guide

### 1. Block Keys (Key Management)
- Switch to the **Keys** tab.
- You can select keys by clicking on the virtual keyboard in the interface, or manually enter them in the input box below.
- Supports **Combo Key** capture: Click "Add Combo Key," press the combination key you want to block (such as `Alt+Tab`), and the program will automatically identify and add it.

### 2. Use Presets
- Browse the system-preconfigured game configurations in the **Presets** tab.
- Click any preset card to immediately apply the preset's blocking rules.

### 3. Auto Mode
- Enable "Auto Detect" in **Settings**.
- Select the target game process.
- After configuration, when the target game is running, the status bar will display "Auto Activated," and the blocking rules will take effect automatically; they will recover automatically after the game exits.

## Frequently Asked Questions (FAQ)

**Q: Why are administrator permissions required?**
A: Intercepting system-level keyboard events (especially low-level global hooks) requires high system privileges, so please ensure the program has sufficient permissions while running.

**Q: Are blocking rules effective on the desktop?**
A: By default, all rules are effective globally. If you enable "Auto Detect" and select a specific game, the rules will only take effect when that game window is active.

## Contributing

If you discover bugs or have suggestions for new features, welcome to submit feedback on the [Issue Page](https://gitee.com/withsmile_1/keyboard-control/issues).

## Open Source License

This project's source code follows the [MIT License](https://opensource.org/licenses/MIT). For details, please refer to the LICENSE file in the root directory of the project.