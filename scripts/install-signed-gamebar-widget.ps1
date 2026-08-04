param(
  [ValidateSet('Debug', 'Release')]
  [string]$Configuration = 'Release',
  [ValidateSet('x64')]
  [string]$Platform = 'x64',
  [switch]$OpenGameBar
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$projectDir = Join-Path $projectRoot 'src\gamebar-widget'
$buildScript = Join-Path $PSScriptRoot 'build-gamebar-widget.ps1'
$releaseDir = Join-Path $projectRoot 'release-assets'
$certificatePath = Join-Path $releaseDir 'KeyboardControl-GameBar.cer'
$packagePath = Join-Path $releaseDir 'KeyboardControl.GameBarWidget_1.1.0.0_x64.msix'
$publisher = 'CN=KeyboardControl'

function Find-WindowsSdkTool {
  param([Parameter(Mandatory = $true)][string]$Name)

  $sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
  $tool = Get-ChildItem $sdkBin -Filter $Name -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match '\\x64\\' } |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1 -ExpandProperty FullName

  if (-not $tool) {
    throw "$Name was not found. Install the Windows 10 or Windows 11 SDK."
  }

  return $tool
}

function Get-OrCreateSigningCertificate {
  $now = Get-Date
  $certificate = Get-ChildItem Cert:\CurrentUser\My |
    Where-Object {
      $_.Subject -eq $publisher -and
      $_.HasPrivateKey -and
      $_.NotBefore -le $now -and
      $_.NotAfter -gt $now.AddDays(30) -and
      ($_.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3')
    } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1

  if (-not $certificate) {
    Write-Host 'Creating a self-signed MSIX code-signing certificate...'
    $certificate = New-SelfSignedCertificate `
      -Type Custom `
      -Subject $publisher `
      -KeyUsage DigitalSignature `
      -KeyAlgorithm RSA `
      -KeyLength 2048 `
      -HashAlgorithm SHA256 `
      -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3') `
      -CertStoreLocation 'Cert:\CurrentUser\My' `
      -NotAfter $now.AddYears(5)
  }

  New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
  Export-Certificate -Cert $certificate -FilePath $certificatePath -Force | Out-Null

  foreach ($store in @('Cert:\CurrentUser\TrustedPeople')) {
    $alreadyTrusted = Get-ChildItem $store |
      Where-Object Thumbprint -eq $certificate.Thumbprint |
      Select-Object -First 1
    if (-not $alreadyTrusted) {
      Import-Certificate -FilePath $certificatePath -CertStoreLocation $store | Out-Null
    }
  }

  Get-ChildItem 'Cert:\CurrentUser\Root' -ErrorAction SilentlyContinue |
    Where-Object Thumbprint -eq $certificate.Thumbprint |
    Remove-Item -Force

  $isAdministrator = (New-Object Security.Principal.WindowsPrincipal(
    [Security.Principal.WindowsIdentity]::GetCurrent()
  )).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

  $machineTrust = Get-ChildItem 'Cert:\LocalMachine\TrustedPeople' |
    Where-Object Thumbprint -eq $certificate.Thumbprint |
    Select-Object -First 1
  if (-not $machineTrust) {
    if (-not $isAdministrator) {
      throw "Windows requires this test MSIX certificate in LocalMachine\TrustedPeople. Re-run this script from an Administrator PowerShell. Certificate exported to: $certificatePath"
    }

    Import-Certificate -FilePath $certificatePath -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
  }

  if ($isAdministrator) {
    Get-ChildItem 'Cert:\LocalMachine\Root' -ErrorAction SilentlyContinue |
      Where-Object Thumbprint -eq $certificate.Thumbprint |
      Remove-Item -Force
  }

  return $certificate
}

if (-not (Test-Path $buildScript)) {
  throw "Build script was not found: $buildScript"
}

& $buildScript -Configuration $Configuration -Platform $Platform
if ($LASTEXITCODE -ne 0) {
  throw "Widget build failed with exit code $LASTEXITCODE."
}

$buildOutput = Join-Path $projectDir "bin\$Platform\$Configuration"
$manifestPath = Get-ChildItem $buildOutput -Filter AppxManifest.xml -Recurse |
  Where-Object { $_.FullName -notmatch '\\ilc\\in\\' } |
  Sort-Object { if ($_.Directory.Name -eq 'AppX') { 0 } else { 1 } } |
  Select-Object -First 1 -ExpandProperty FullName
if (-not $manifestPath) {
  throw "Compiled AppxManifest.xml was not found under: $buildOutput"
}
$appxLayout = Split-Path $manifestPath -Parent

$makeAppx = Find-WindowsSdkTool 'makeappx.exe'
$signTool = Find-WindowsSdkTool 'signtool.exe'
$certificate = Get-OrCreateSigningCertificate

if (Test-Path $packagePath) {
  Remove-Item $packagePath -Force
}

Write-Host "Packing signed-install layout from: $appxLayout"
& $makeAppx pack /d $appxLayout /p $packagePath /o
if ($LASTEXITCODE -ne 0) {
  throw "MakeAppx failed with exit code $LASTEXITCODE."
}

Write-Host "Signing MSIX with certificate: $($certificate.Thumbprint)"
& $signTool sign /fd SHA256 /sha1 $certificate.Thumbprint /s My $packagePath
if ($LASTEXITCODE -ne 0) {
  throw "SignTool failed with exit code $LASTEXITCODE."
}

& $signTool verify /pa /v $packagePath
if ($LASTEXITCODE -ne 0) {
  throw "Signed package verification failed with exit code $LASTEXITCODE."
}

$existing = Get-AppxPackage -Name 'KeyboardControl.GameBarWidget' -ErrorAction SilentlyContinue
if ($existing) {
  Remove-AppxPackage -Package $existing.PackageFullName
}

Write-Host 'Installing the trusted signed MSIX...'
Write-Host 'Using the Microsoft framework dependencies already installed on Windows.'
Add-AppxPackage -Path $packagePath

$installed = Get-AppxPackage -Name 'KeyboardControl.GameBarWidget'
if (-not $installed -or $installed.Status -ne 'Ok') {
  throw 'The signed package was not installed successfully.'
}

Write-Host ''
Write-Host 'Signed Game Bar Widget installed successfully.'
Write-Host "Package: $packagePath"
Write-Host "Certificate: $certificatePath"
Write-Host "Signature kind: $($installed.SignatureKind)"

if ($OpenGameBar) {
  Get-Process GameBar, GameBarFTServer, GameBarWidgets -ErrorAction SilentlyContinue |
    Stop-Process -Force
  Start-Sleep -Seconds 2
  Start-Process 'ms-gamebar:'
}
