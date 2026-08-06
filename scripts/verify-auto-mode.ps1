param(
  [Parameter(Mandatory = $true)]
  [string]$AppPath,
  [string]$ProjectPath,
  [string]$ResultPath
)

$ErrorActionPreference = 'Stop'
if (!$ResultPath) {
  $ResultPath = Join-Path $PSScriptRoot '..\dist\auto-mode-verification.json'
}
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$temporaryRoot = Join-Path $projectRoot '.tmp-auto-mode-verification'
$expectedRoot = Join-Path $projectRoot '.tmp-auto-mode-verification'
if ($temporaryRoot -ne $expectedRoot) { throw "Unexpected test path: $temporaryRoot" }

$appProcess = $null
$gameProcess = $null
$result = [ordered]@{
  passed = $false
  noGameHookCount = $null
  gameRunningHookCount = $null
  afterGameHookCount = $null
  gameProcessVisible = $null
  appOutput = $null
  appError = $null
  error = $null
}

function Get-ProcessesAtPath([string]$ExecutablePath) {
  $processName = [System.IO.Path]::GetFileNameWithoutExtension($ExecutablePath)
  return @(Get-Process -Name $processName -ErrorAction SilentlyContinue | Where-Object {
    try { $_.Path -eq $ExecutablePath } catch { $false }
  })
}

function Get-HookCount([string]$HookPath) {
  return @(Get-ProcessesAtPath $HookPath).Count
}

function Stop-TestProcessesAtPath([string]$ExecutablePath) {
  $matches = @(Get-ProcessesAtPath $ExecutablePath)
  foreach ($match in $matches) {
    $match.Kill()
    $match.WaitForExit(5000) | Out-Null
  }
  $remaining = @(Get-ProcessesAtPath $ExecutablePath)
  if ($remaining.Count -gt 0) {
    throw "Test process did not exit: $($remaining.ProcessId -join ',')"
  }
}

try {
  if (Test-Path -LiteralPath $temporaryRoot) {
    Remove-Item -LiteralPath $temporaryRoot -Recurse -Force
  }
  $userDataPath = Join-Path $temporaryRoot 'UserData'
  New-Item -ItemType Directory -Path $userDataPath -Force | Out-Null

  $config = @{
    interceptionMode = 'auto'
    autoMode = $true
    globalMode = $false
    autoStart = $false
    currentPreset = 'auto_mode_test'
    draftSourcePreset = $null
    blockedKeys = @(135)
    blockedCombos = @()
    userPresets = @(
      @{
        id = 'auto_mode_test'
        name = 'Auto mode integration test'
        processNames = @('SentinelAutoModeTest.exe')
        blockedKeys = @(135)
        blockedCombos = @()
      }
    )
    overlayEnabled = $false
    minimizeToTray = $true
  } | ConvertTo-Json -Depth 5
  $utf8WithoutBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Join-Path $userDataPath 'config.json'), $config, $utf8WithoutBom)

  $dummyGamePath = Join-Path $temporaryRoot 'SentinelAutoModeTest.exe'
  $hookPath = if ($ProjectPath) {
    Join-Path $ProjectPath 'src\native\KeyboardHookHost.exe'
  } else {
    Join-Path (Split-Path $AppPath -Parent) 'resources\KeyboardHookHost.exe'
  }
  $dummyGameSource = @'
using System;
using System.Threading;

public static class DummyGame
{
    [STAThread]
    public static void Main()
    {
        Thread.Sleep(TimeSpan.FromMinutes(2));
    }
}
'@
  Add-Type -TypeDefinition $dummyGameSource -Language CSharp -OutputAssembly $dummyGamePath -OutputType WindowsApplication

  $appArguments = @("--user-data-dir=$userDataPath")
  if ($ProjectPath) { $appArguments += $ProjectPath }
  $appArguments += '--startup'
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = (Resolve-Path $AppPath).Path
  $startInfo.Arguments = ($appArguments | ForEach-Object {
    if ($_ -match '\s') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
  }) -join ' '
  $startInfo.WorkingDirectory = $projectRoot
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $appProcess = New-Object System.Diagnostics.Process
  $appProcess.StartInfo = $startInfo
  if (!$appProcess.Start()) { throw 'Failed to start application process' }
  Start-Sleep -Seconds 5

  $result.noGameHookCount = Get-HookCount $hookPath

  $gameProcess = Start-Process -FilePath $dummyGamePath -PassThru
  Start-Sleep -Seconds 5
  $result.gameProcessVisible = @(Get-ProcessesAtPath $dummyGamePath).Count
  $result.gameRunningHookCount = Get-HookCount $hookPath

  Stop-TestProcessesAtPath $dummyGamePath
  $gameProcess = $null
  Start-Sleep -Seconds 5
  $result.afterGameHookCount = Get-HookCount $hookPath

  $result.passed = $result.noGameHookCount -eq 0 -and
    $result.gameRunningHookCount -eq 1 -and
    $result.afterGameHookCount -eq 0
} catch {
  $result.error = $_.Exception.Message
} finally {
  if ($gameProcess) { Stop-TestProcessesAtPath $dummyGamePath }
  if ($appProcess -and !$appProcess.HasExited) {
    $appProcess.Kill()
    $appProcess.WaitForExit(5000) | Out-Null
  }
  if ($appProcess) {
    $result.appOutput = $appProcess.StandardOutput.ReadToEnd()
    $result.appError = $appProcess.StandardError.ReadToEnd()
  }
  $result | ConvertTo-Json | Set-Content -LiteralPath $ResultPath -Encoding UTF8
  Start-Sleep -Milliseconds 500
  if (Test-Path -LiteralPath $temporaryRoot) {
    Remove-Item -LiteralPath $temporaryRoot -Recurse -Force
  }
}

if (!$result.passed) { exit 1 }
