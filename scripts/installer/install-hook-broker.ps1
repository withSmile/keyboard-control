param([switch]$Elevated)

$ErrorActionPreference = 'Stop'
$taskName = 'SentinelAssistant_HookBroker'
$legacyTaskName = 'SentinelAssistant_AutoStart'
$resourceRoot = Split-Path $PSScriptRoot -Parent
$sourcePath = Join-Path $resourceRoot 'KeyboardHookHost.exe'
$installDir = Join-Path $env:ProgramFiles 'SentinelAssistant'
$destinationPath = Join-Path $installDir 'KeyboardHookBroker.exe'
$logDir = Join-Path $env:LOCALAPPDATA 'SentinelAssistant'
$logPath = Join-Path $logDir 'hook-broker-install.log'

function Write-InstallLog {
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

function Start-ElevatedInstall {
  $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Elevated')
  $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
  exit $process.ExitCode
}

try {
  if (-not (Test-Administrator)) {
    if ($Elevated) { throw 'Broker installation requires administrator rights.' }
    Start-ElevatedInstall
  }
  if (-not (Test-Path -LiteralPath $sourcePath)) { throw "Keyboard Hook Broker source was not found: $sourcePath" }

  Write-InstallLog 'Starting elevated Keyboard Hook Broker installation.'
  Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 300
  $brokerProcesses = @(Get-Process -Name 'KeyboardHookBroker' -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $destinationPath })
  $brokerProcesses | Stop-Process -Force -ErrorAction SilentlyContinue
  $brokerProcesses | Wait-Process -Timeout 5 -ErrorAction SilentlyContinue

  New-Item -ItemType Directory -Force -Path $installDir | Out-Null
  Copy-Item -LiteralPath $sourcePath -Destination $destinationPath -Force
  $sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash
  $destinationHash = (Get-FileHash -LiteralPath $destinationPath -Algorithm SHA256).Hash
  if ($sourceHash -ne $destinationHash) { throw 'Broker file hash verification failed after installation.' }

  $userName = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action = New-ScheduledTaskAction -Execute $destinationPath -Argument '--server'
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $userName
  $trigger.Delay = 'PT5S'
  $principal = New-ScheduledTaskPrincipal -UserId $userName -LogonType Interactive -RunLevel Highest
  $settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan) `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null

  Unregister-ScheduledTask -TaskName $legacyTaskName -Confirm:$false -ErrorAction SilentlyContinue
  Start-ScheduledTask -TaskName $taskName
  Start-Sleep -Seconds 1
  if ((Get-ScheduledTask -TaskName $taskName).State -ne 'Running') {
    Start-ScheduledTask -TaskName $taskName
    Start-Sleep -Seconds 1
  }
  if ((Get-ScheduledTask -TaskName $taskName).State -ne 'Running') {
    throw 'Broker task did not remain running after installation.'
  }

  Write-InstallLog "Installed Broker task for $userName at $destinationPath."
  exit 0
} catch {
  Write-InstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
