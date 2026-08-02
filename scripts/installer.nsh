!macro customInstall
  DetailPrint "正在安装 Xbox Game Bar 今日密码小组件..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\gamebar-widget\install-gamebar-widget.ps1"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "主程序已安装，但 Xbox Game Bar 今日密码小组件安装失败。$\r$\n$\r$\n可稍后以管理员身份运行：$\r$\n$INSTDIR\resources\gamebar-widget\install-gamebar-widget.ps1$\r$\n$\r$\n日志：C:\ProgramData\SentinelAssistant\gamebar-widget-install.log"
  ${EndIf}
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    DetailPrint "正在卸载 Xbox Game Bar 今日密码小组件..."
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\gamebar-widget\uninstall-gamebar-widget.ps1"'
    Pop $0
  ${EndIf}
!macroend
