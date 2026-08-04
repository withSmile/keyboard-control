param(
  [switch]$OpenGameBar,
  [switch]$CertificateConsentAccepted,
  [switch]$InstallMachineCertificateOnly
)

$ErrorActionPreference = 'Stop'
$packageName = 'KeyboardControl.GameBarWidget'
$resourceDir = $PSScriptRoot
$certificatePath = Join-Path $resourceDir 'KeyboardControl-GameBar.cer'
$packagePath = Join-Path $resourceDir 'KeyboardControl.GameBarWidget_1.1.0.0_x64.msix'
$dependencyDir = Join-Path $resourceDir 'Dependencies'
$logDir = Join-Path $env:LOCALAPPDATA 'SentinelAssistant'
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

function Start-ElevatedMachineCertificateInstall {
  $arguments = @(
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', "`"$PSCommandPath`"",
    '-CertificateConsentAccepted',
    '-InstallMachineCertificateOnly'
  )
  $process = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList $arguments
  if ($process.ExitCode -ne 0) {
    throw "Machine certificate trust update failed with exit code $($process.ExitCode)."
  }
}

function Assert-PackageCertificate {
  $certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certificatePath)
  $signature = Get-AuthenticodeSignature -FilePath $packagePath
  if (-not $signature.SignerCertificate) {
    throw 'Widget package does not contain a readable Authenticode signature.'
  }
  if ($signature.Status -in @('HashMismatch', 'NotSigned')) {
    throw "Widget package signature is invalid: $($signature.Status)."
  }
  if ($signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint) {
    throw 'Widget package signer does not match the bundled certificate.'
  }
  if ($certificate.NotBefore -gt (Get-Date) -or $certificate.NotAfter -le (Get-Date)) {
    throw 'The bundled Widget signing certificate is not currently valid.'
  }

  Write-InstallLog "Verified package signer certificate: $($certificate.Thumbprint)."
  return $certificate
}

function Test-CertificateTrust {
  param(
    [Parameter(Mandatory = $true)][string]$Store,
    [Parameter(Mandatory = $true)][string]$Thumbprint
  )

  return [bool](Get-ChildItem $Store -ErrorAction SilentlyContinue |
    Where-Object Thumbprint -eq $Thumbprint |
    Select-Object -First 1)
}

function Ensure-CertificateTrust {
  param(
    [Parameter(Mandatory = $true)]
    [System.Security.Cryptography.X509Certificates.X509Certificate2]$Certificate,
    [Parameter(Mandatory = $true)]
    [string[]]$Stores
  )

  if (-not $CertificateConsentAccepted) {
    throw 'Certificate trust consent was not provided by the installer.'
  }

  foreach ($store in $Stores) {
    if (-not (Test-CertificateTrust -Store $store -Thumbprint $Certificate.Thumbprint)) {
      Import-Certificate -FilePath $certificatePath -CertStoreLocation $store | Out-Null
      Write-InstallLog "Trusted certificate in $store."
    }
  }
}

function Remove-LegacyRootTrust {
  param(
    [Parameter(Mandatory = $true)][string]$Thumbprint,
    [Parameter(Mandatory = $true)][string[]]$Stores
  )

  foreach ($store in $Stores) {
    $legacyCertificates = Get-ChildItem $store -ErrorAction SilentlyContinue |
      Where-Object Thumbprint -eq $Thumbprint
    if ($legacyCertificates) {
      $legacyCertificates | Remove-Item -Force
      Write-InstallLog "Removed legacy root trust from $store."
    }
  }
}

function Open-DailyPasswordWidget {
  param([Parameter(Mandatory = $true)]$InstalledPackage)

  $gameBar = Get-AppxPackage -Name 'Microsoft.XboxGamingOverlay' -ErrorAction SilentlyContinue
  if (-not $gameBar) {
    Write-InstallLog 'Xbox Game Bar is not installed; Widget is ready and will appear after Game Bar is installed.'
    return
  }

  $widgetId = "$($InstalledPackage.PackageFamilyName)_App_DailyPassword"
  $activationUri = "ms-gamebar://launch/activate/$widgetId"
  Write-InstallLog "Opening Widget with Game Bar URI: $activationUri"
  Start-Process $activationUri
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
  if (-not (Test-Path $certificatePath)) {
    throw "Certificate not found: $certificatePath"
  }
  if (-not (Test-Path $packagePath)) {
    throw "Widget package not found: $packagePath"
  }

  Write-InstallLog 'Starting Daily Password Game Bar Widget installation.'
  $certificate = Assert-PackageCertificate

  # A leaf code-signing certificate belongs in TrustedPeople. Trusting it as a
  # root CA would grant broader certificate-authority trust than this test build needs.
  $machineStores = @('Cert:\LocalMachine\TrustedPeople')
  $userStores = @('Cert:\CurrentUser\TrustedPeople')
  if ($InstallMachineCertificateOnly) {
    if (-not (Test-Administrator)) {
      throw 'Machine certificate installation requires administrator rights.'
    }
    Ensure-CertificateTrust -Certificate $certificate -Stores $machineStores
    Remove-LegacyRootTrust -Thumbprint $certificate.Thumbprint -Stores @('Cert:\LocalMachine\Root')
    Write-InstallLog 'Machine certificate trust update completed.'
    exit 0
  }

  if (-not $CertificateConsentAccepted) {
    throw 'Certificate trust consent was not provided by the installer.'
  }

  $missingMachineTrust = $machineStores |
    Where-Object { -not (Test-CertificateTrust -Store $_ -Thumbprint $certificate.Thumbprint) }
  if ($missingMachineTrust) {
    if (Test-Administrator) {
      Ensure-CertificateTrust -Certificate $certificate -Stores $machineStores
    } else {
      Start-ElevatedMachineCertificateInstall
    }
  }
  Ensure-CertificateTrust -Certificate $certificate -Stores $userStores
  Remove-LegacyRootTrust -Thumbprint $certificate.Thumbprint -Stores @('Cert:\CurrentUser\Root')
  if (Test-Administrator) {
    Remove-LegacyRootTrust -Thumbprint $certificate.Thumbprint -Stores @('Cert:\LocalMachine\Root')
  }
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

  Write-InstallLog "Installed successfully: $($installed.PackageFullName), signature $($installed.SignatureKind)."

  if ($OpenGameBar) {
    Open-DailyPasswordWidget -InstalledPackage $installed
  }
  exit 0
} catch {
  Write-InstallLog "ERROR: $($_.Exception.Message)"
  exit 1
}
