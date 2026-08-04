!macro customInstall
  ; Remove files and shortcuts left by versions released as "哨兵助手".
  Delete "$INSTDIR\哨兵助手.exe"
  Delete "$DESKTOP\哨兵助手.lnk"
  Delete "$SMPROGRAMS\哨兵助手.lnk"

  DetailPrint "正在安装高权限键盘服务..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\hook-broker\install-hook-broker.ps1"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "主程序已安装，但高权限键盘服务安装失败。管理员权限运行的游戏可能无法屏蔽按键。$\r$\n$\r$\n请将日志反馈给发布者：$\r$\n$LOCALAPPDATA\SentinelAssistant\hook-broker-install.log"
  ${EndIf}

  MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "这是测试版：Xbox Game Bar 小组件使用自签名代码证书。$\r$\n$\r$\n继续后，安装器只会将该证书加入当前用户及本机的 TrustedPeople，不会加入 Root；随后自动安装“今日密码”小组件。Windows 会信任以后使用同一私钥签名的软件包，因此请仅安装来自可信来源、发布者为 KeyboardControl 的版本。$\r$\n$\r$\n卸载哨兵会移除该专用证书。正式公开发布前将更换为受信任的商业代码签名。$\r$\n$\r$\n是否同意并自动安装小组件？" IDNO skip_gamebar_widget

  DetailPrint "正在安装 Xbox Game Bar 今日密码小组件..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\gamebar-widget\install-gamebar-widget.ps1" -CertificateConsentAccepted -OpenGameBar'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "主程序已安装，但 Xbox Game Bar 今日密码小组件自动安装失败。$\r$\n$\r$\n请确认系统已安装 Xbox Game Bar，或将日志反馈给发布者：$\r$\n$LOCALAPPDATA\SentinelAssistant\gamebar-widget-install.log"
  ${EndIf}
  Goto gamebar_widget_done

  skip_gamebar_widget:
  DetailPrint "用户未同意证书信任变更，已跳过 Xbox Game Bar 小组件。"

  gamebar_widget_done:
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    DetailPrint "正在卸载高权限键盘服务..."
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\hook-broker\uninstall-hook-broker.ps1"'
    Pop $0
    DetailPrint "正在卸载 Xbox Game Bar 今日密码小组件..."
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\gamebar-widget\uninstall-gamebar-widget.ps1"'
    Pop $0
  ${EndIf}
!macroend
