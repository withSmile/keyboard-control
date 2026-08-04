param([switch]$Elevated)

$ErrorActionPreference = 'Stop'
$taskName = 'SentinelAssistant_HookBroker'
$installDir = Join-Path $env:ProgramFiles 'SentinelAssistant'
$destinationPath = Join-Path $installDir 'KeyboardHookBroker.exe'
$logDir = Join-Path $env:LOCALAPPDATA 'SentinelAssistant'
$logPath = Join-Path $logDir 'hook-broker-uninstall.log'

function Write-UninstallLog {
  param([string]$Message)
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
  Add-Content -Path $logPath -Value $line -Encoding UTF8
  Write-Host $line
}

function Test-Administrator {
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Start-ElevatedUninstall {
  $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Elevated')
  $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
  exit $process.ExitCode
}

try {
  if (-not (Test-Administrator)) {
    if ($Elevated) { throw 'Broker removal requires administrator rights.' }
    Start-ElevatedUninstall
  }

  Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 300
  Get-Process -Name 'KeyboardHookBroker' -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $destinationPath } |
    Stop-Process -Force -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $destinationPath) { Remove-Item -LiteralPath $destinationPath -Force }
  if ((Test-Path -LiteralPath $installDir) -and -not (Get-ChildItem -LiteralPath $installDir -Force)) {
    Remove-Item -LiteralPath $installDir -Force
  }
  Write-UninstallLog 'Removed elevated Keyboard Hook Broker and scheduled task.'
  exit 0
} catch {
  Write-UninstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
