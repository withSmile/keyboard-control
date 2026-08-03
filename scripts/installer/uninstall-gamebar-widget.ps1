param(
  [switch]$RemoveMachineCertificateOnly
)

$ErrorActionPreference = 'Stop'
$packageName = 'KeyboardControl.GameBarWidget'
$certificatePath = Join-Path $PSScriptRoot 'KeyboardControl-GameBar.cer'
$logDir = Join-Path $env:LOCALAPPDATA 'SentinelAssistant'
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

function Remove-CertificateTrust {
  param(
    [Parameter(Mandatory = $true)][string]$Thumbprint,
    [Parameter(Mandatory = $true)][string[]]$Stores
  )

  foreach ($store in $Stores) {
    Get-ChildItem $store -ErrorAction SilentlyContinue |
      Where-Object Thumbprint -eq $Thumbprint |
      Remove-Item -Force -ErrorAction SilentlyContinue
  }
}

function Start-ElevatedMachineCertificateRemoval {
  $arguments = @(
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', "`"$PSCommandPath`"",
    '-RemoveMachineCertificateOnly'
  )
  $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
  if ($process.ExitCode -ne 0) {
    throw "Machine certificate removal failed with exit code $($process.ExitCode)."
  }
}

try {
  $certificate = $null
  if (Test-Path $certificatePath) {
    $certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certificatePath)
  }

  $machineStores = @('Cert:\LocalMachine\Root', 'Cert:\LocalMachine\TrustedPeople')
  $userStores = @('Cert:\CurrentUser\Root', 'Cert:\CurrentUser\TrustedPeople')
  if ($RemoveMachineCertificateOnly) {
    if (-not (Test-Administrator)) {
      throw 'Machine certificate removal requires administrator rights.'
    }
    if ($certificate) {
      Remove-CertificateTrust -Thumbprint $certificate.Thumbprint -Stores $machineStores
      Write-UninstallLog "Removed machine Widget certificate: $($certificate.Thumbprint)."
    }
    exit 0
  }

  Write-UninstallLog 'Starting Daily Password Game Bar Widget removal.'
  Get-Process GameBar, GameBarFTServer, GameBarWidgets -ErrorAction SilentlyContinue |
    Stop-Process -Force -ErrorAction SilentlyContinue

  Get-AppxPackage -Name $packageName -ErrorAction SilentlyContinue | ForEach-Object {
    Remove-AppxPackage -Package $_.PackageFullName
    Write-UninstallLog "Removed package: $($_.PackageFullName)."
  }

  if ($certificate) {
    Remove-CertificateTrust -Thumbprint $certificate.Thumbprint -Stores $userStores
    if (Test-Administrator) {
      Remove-CertificateTrust -Thumbprint $certificate.Thumbprint -Stores $machineStores
    } else {
      $machineCertificateExists = $machineStores | Where-Object {
        Get-ChildItem $_ -ErrorAction SilentlyContinue |
          Where-Object Thumbprint -eq $certificate.Thumbprint |
          Select-Object -First 1
      }
      if ($machineCertificateExists) {
        Start-ElevatedMachineCertificateRemoval
      }
    }
    Write-UninstallLog "Removed dedicated Widget certificate: $($certificate.Thumbprint)."
  }

  Write-UninstallLog 'Daily Password Game Bar Widget removal completed.'
  exit 0
} catch {
  Write-UninstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
