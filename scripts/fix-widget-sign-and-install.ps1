$ErrorActionPreference = 'Stop'

$thumbprint = '9D7C8FAAE7B15FB541B252ED3ACB2B50EA4B19C4'

# --- Locate cert with private key (CurrentUser MY preferred: no admin) ---
Write-Host '====== 1. Find signing certificate ======'
$cert = Get-ChildItem Cert:\LocalMachine\My -ErrorAction SilentlyContinue |
          Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey } |
          Select-Object -First 1
if (-not $cert) {
  $cert = Get-ChildItem Cert:\CurrentUser\My -ErrorAction SilentlyContinue |
            Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey } |
            Select-Object -First 1
}
if (-not $cert) {
  throw "Certificate thumbprint=$thumbprint with HasPrivateKey=True not found in LocalMachine\My or CurrentUser\My."
}
Write-Host "Using certificate: $($cert.Subject)  Store=$($cert.PSParentPath)  PrivateKey=$($cert.HasPrivateKey)"

# --- Find signtool.exe x64 (latest Windows SDK) ---
$signTool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin' -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
              Sort-Object FullName -Descending |
              Where-Object { $_.FullName -match 'x64' } |
              Select-Object -First 1 -ExpandProperty FullName
if (-not $signTool -or -not (Test-Path $signTool)) {
  throw 'signtool.exe (Windows SDK x64) not found.'
}
Write-Host "Using signtool: $signTool"

$targets = @(
  'C:\Users\hushu\AppData\Local\Programs\keyboard-control\resources\gamebar-widget\KeyboardControl.GameBarWidget_1.3.0.0_x64.msix',
  'D:\App\trae_key\keyboard-control\release-assets\KeyboardControl.GameBarWidget_1.3.0.0_x64.msix',
  'D:\App\trae_key\keyboard-control\dist\win-unpacked\resources\gamebar-widget\KeyboardControl.GameBarWidget_1.3.0.0_x64.msix',
  'D:\App\trae_key\keyboard-control\src\gamebar-widget\AppPackages\KeyboardControl.GameBarWidget_1.3.0.0_x64_Test\KeyboardControl.GameBarWidget_1.3.0.0_x64.msix'
)

Write-Host ''
Write-Host '====== 2. Sign msix files ======'
foreach ($msix in $targets) {
  if (-not (Test-Path $msix)) {
    Write-Host "Skip (not found): $msix"
    continue
  }
  & $signTool sign /fd SHA256 /sha1 $thumbprint $msix
  if ($LASTEXITCODE -ne 0) {
    throw "signtool exit code $LASTEXITCODE on: $msix"
  }
  Write-Host "Sign OK: $msix"
}

Write-Host ''
Write-Host '====== 3. Install Game Bar Widget ======'
$installScript = 'C:\Users\hushu\AppData\Local\Programs\keyboard-control\resources\gamebar-widget\install-gamebar-widget.ps1'
if (Test-Path $installScript) {
  & $installScript -CertificateConsentAccepted -OpenGameBar
} else {
  Write-Host "Install script not found: $installScript"
  Write-Host 'Please re-trigger widget install from the main app.'
}
