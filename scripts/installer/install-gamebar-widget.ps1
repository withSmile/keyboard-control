param(
  [switch]$OpenGameBar
)

$ErrorActionPreference = 'Stop'
$packageName = 'KeyboardControl.GameBarWidget'
$resourceDir = $PSScriptRoot
$certificatePath = Join-Path $resourceDir 'KeyboardControl-GameBar.cer'
$packagePath = Join-Path $resourceDir 'KeyboardControl.GameBarWidget_1.1.0.0_x64.msix'
$dependencyDir = Join-Path $resourceDir 'Dependencies'
$logDir = Join-Path $env:ProgramData 'SentinelAssistant'
$logPath = Join-Path $logDir 'gamebar-widget-install.log'

function Write-InstallLog {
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

function Restart-Elevated {
  $arguments = @(
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', "`"$PSCommandPath`""
  )
  if ($OpenGameBar) {
    $arguments += '-OpenGameBar'
  }
  $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
  exit $process.ExitCode
}

function Ensure-CertificateTrust {
  $certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certificatePath)
  foreach ($store in @(
    'Cert:\LocalMachine\Root',
    'Cert:\LocalMachine\TrustedPeople',
    'Cert:\CurrentUser\Root',
    'Cert:\CurrentUser\TrustedPeople'
  )) {
    $existing = Get-ChildItem $store -ErrorAction SilentlyContinue |
      Where-Object Thumbprint -eq $certificate.Thumbprint |
      Select-Object -First 1
    if (-not $existing) {
      Import-Certificate -FilePath $certificatePath -CertStoreLocation $store | Out-Null
      Write-InstallLog "Trusted certificate in $store."
    }
  }
}

function Ensure-FrameworkDependencies {
  $requirements = @(
    @{ Name = 'Microsoft.NET.Native.Framework.2.2'; Minimum = [version]'2.2.27912.0'; File = 'Microsoft.NET.Native.Framework.2.2.appx' },
    @{ Name = 'Microsoft.NET.Native.Runtime.2.2'; Minimum = [version]'2.2.27328.0'; File = 'Microsoft.NET.Native.Runtime.2.2.appx' },
    @{ Name = 'Microsoft.VCLibs.140.00'; Minimum = [version]'14.0.33519.0'; File = 'Microsoft.VCLibs.x64.14.00.appx' }
  )

  foreach ($requirement in $requirements) {
    $installed = Get-AppxPackage -Name $requirement.Name -ErrorAction SilentlyContinue |
      Where-Object Architecture -eq 'X64' |
      Sort-Object Version -Descending |
      Select-Object -First 1
    if ($installed -and [version]$installed.Version -ge $requirement.Minimum) {
      Write-InstallLog "Dependency already available: $($requirement.Name) $($installed.Version)."
      continue
    }

    $dependencyPath = Join-Path $dependencyDir $requirement.File
    if (-not (Test-Path $dependencyPath)) {
      throw "Missing framework dependency: $dependencyPath"
    }
    Write-InstallLog "Installing missing dependency: $($requirement.Name)."
    Add-AppxPackage -Path $dependencyPath
  }
}

try {
  if (-not (Test-Administrator)) {
    Restart-Elevated
  }
  if (-not (Test-Path $certificatePath)) {
    throw "Certificate not found: $certificatePath"
  }
  if (-not (Test-Path $packagePath)) {
    throw "Widget package not found: $packagePath"
  }

  Write-InstallLog 'Starting Daily Password Game Bar Widget installation.'
  Ensure-CertificateTrust
  Ensure-FrameworkDependencies

  Get-Process GameBar, GameBarFTServer, GameBarWidgets -ErrorAction SilentlyContinue |
    Stop-Process -Force -ErrorAction SilentlyContinue

  $existing = Get-AppxPackage -Name $packageName -ErrorAction SilentlyContinue
  if ($existing) {
    Remove-AppxPackage -Package $existing.PackageFullName
    Write-InstallLog "Removed previous package: $($existing.PackageFullName)."
  }

  Add-AppxPackage -Path $packagePath
  $installed = Get-AppxPackage -Name $packageName -ErrorAction Stop
  if ($installed.Status -ne 'Ok') {
    throw "Installed package status is $($installed.Status)."
  }

  New-Item -Path 'HKCU:\Software\Microsoft\GameBar' -Force | Out-Null
  New-ItemProperty -Path 'HKCU:\Software\Microsoft\GameBar' -Name EnableDevMode -PropertyType DWord -Value 1 -Force | Out-Null
  Write-InstallLog "Installed successfully: $($installed.PackageFullName), signature $($installed.SignatureKind)."

  if ($OpenGameBar) {
    Start-Process 'ms-gamebar:'
  }
  exit 0
} catch {
  Write-InstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
