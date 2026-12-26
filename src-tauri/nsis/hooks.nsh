!macro NSIS_HOOK_PREINSTALL
  DetailPrint "正在关闭运行中的旧版本..."
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM "哨兵助手.exe"'
  Pop $0
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM "哨兵.exe"'
  Pop $0
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM "键控.exe"'
  Pop $0
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM "keycontrol.exe"'
  Pop $0
!macroend

!macro NSIS_HOOK_POSTINSTALL
  IfSilent skip_gamebar_widget 0
  MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "Xbox Game Bar 小组件使用自签名证书。$\r$\n$\r$\n继续后，安装器会将专用证书加入当前用户及本机的 Root/TrustedPeople 证书存储，并自动安装“今日密码”小组件。信任该证书意味着 Windows 也会信任以后使用同一私钥签名的软件包。$\r$\n$\r$\n请仅在安装包来自可信来源且发布者为 KeyboardControl 时继续。卸载键控会移除此专用证书。$\r$\n$\r$\n是否同意并自动安装小组件？" IDNO skip_gamebar_widget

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

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "正在卸载 Xbox Game Bar 今日密码小组件..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\gamebar-widget\uninstall-gamebar-widget.ps1"'
  Pop $0
!macroend
