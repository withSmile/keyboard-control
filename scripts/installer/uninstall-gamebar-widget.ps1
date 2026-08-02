$ErrorActionPreference = 'Stop'
$packageName = 'KeyboardControl.GameBarWidget'
$certificatePath = Join-Path $PSScriptRoot 'KeyboardControl-GameBar.cer'
$logDir = Join-Path $env:ProgramData 'SentinelAssistant'
$logPath = Join-Path $logDir 'gamebar-widget-uninstall.log'

function Write-UninstallLog {
  param([string]$Message)
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
  Add-Content -Path $logPath -Value $line -Encoding UTF8
  Write-Host $line
}

function Test-Administrator {
  $principal = New-Object Security.Principal.WindowsPrincipal(
    [Security.Principal.WindowsIdentity]::GetCurrent()
  )
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

try {
  if (-not (Test-Administrator)) {
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"")
    $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
    exit $process.ExitCode
  }

  Write-UninstallLog 'Starting Daily Password Game Bar Widget removal.'
  Get-Process GameBar, GameBarFTServer, GameBarWidgets -ErrorAction SilentlyContinue |
    Stop-Process -Force -ErrorAction SilentlyContinue

  Get-AppxPackage -Name $packageName -ErrorAction SilentlyContinue | ForEach-Object {
    Remove-AppxPackage -Package $_.PackageFullName
    Write-UninstallLog "Removed package: $($_.PackageFullName)."
  }

  if (Test-Path $certificatePath) {
    $certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certificatePath)
    foreach ($store in @(
      'Cert:\LocalMachine\Root',
      'Cert:\LocalMachine\TrustedPeople',
      'Cert:\CurrentUser\Root',
      'Cert:\CurrentUser\TrustedPeople'
    )) {
      Get-ChildItem $store -ErrorAction SilentlyContinue |
        Where-Object Thumbprint -eq $certificate.Thumbprint |
        Remove-Item -Force -ErrorAction SilentlyContinue
    }
    Write-UninstallLog "Removed dedicated Widget certificate: $($certificate.Thumbprint)."
  }

  Write-UninstallLog 'Daily Password Game Bar Widget removal completed.'
  exit 0
} catch {
  Write-UninstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
