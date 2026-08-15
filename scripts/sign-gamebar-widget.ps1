param(
  [ValidateSet('Debug', 'Release')]
  [string]$Configuration = 'Release',
  [ValidateSet('x64', 'x86', 'ARM64')]
  [string]$Platform = 'x64'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$widgetVersion = '1.3.0.0'
$thumbprint = '9D7C8FAAE7B15FB541B252ED3ACB2B50EA4B19C4'
$widgetName = "KeyboardControl.GameBarWidget_${widgetVersion}_${Platform}"
$srcMsix = Join-Path $projectRoot "src\gamebar-widget\AppPackages\${widgetName}_Test\${widgetName}.msix"
$dstMsix = Join-Path $projectRoot "release-assets\${widgetName}.msix"

if (-not (Test-Path $srcMsix)) {
  throw "Source package not found: $srcMsix`nRun: npm run build:gamebar first."
}

# --- Locate signing cert with private key (CurrentUser\My is preferred: no admin needed) ---
Write-Host "Looking up signing certificate (thumbprint $thumbprint) ..."
$cert = Get-ChildItem Cert:\LocalMachine\My -ErrorAction SilentlyContinue |
          Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey } |
          Select-Object -First 1
if (-not $cert) {
  $cert = Get-ChildItem Cert:\CurrentUser\My -ErrorAction SilentlyContinue |
            Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey } |
            Select-Object -First 1
}
if (-not $cert) {
  throw "Certificate (thumbprint $thumbprint) with HasPrivateKey=True not found in LocalMachine\My or CurrentUser\My."
}
Write-Host "Using certificate: $($cert.Subject)  Store=$($cert.PSParentPath)  Valid until $($cert.NotAfter)"

# --- Find Windows SDK signtool.exe (required for .msix / APPX packages) ---
$signTool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin' -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
              Sort-Object FullName -Descending |
              Where-Object { $_.FullName -match 'x64' } |
              Select-Object -First 1 -ExpandProperty FullName
if (-not $signTool -or -not (Test-Path $signTool)) {
  throw 'signtool.exe (Windows SDK x64) not found. Install the Windows SDK from the Visual Studio Installer.'
}
Write-Host "Using signtool: $signTool"

# --- Sign the source msix ---
Write-Host "Signing package (SHA256) ..."
& $signTool sign /fd SHA256 /sha1 $thumbprint $srcMsix
if ($LASTEXITCODE -ne 0) {
  throw "signtool exit code $LASTEXITCODE on: $srcMsix"
}

# --- Copy to release-assets ---
Copy-Item -Force $srcMsix $dstMsix
Write-Host "Copied signed package to: $dstMsix"

# --- Verify both copies ---
foreach ($f in @($srcMsix, $dstMsix)) {
  $verify = Get-AuthenticodeSignature -FilePath $f
  if ($verify.Status -ne 'Valid') {
    throw "Signature verification failed on $f : $($verify.Status) $($verify.StatusMessage)"
  }
  Write-Host "Verified: $($f)  Subject=$($verify.SignerCertificate.Subject)"
}
Write-Host 'Done.'
