param(
  [ValidateSet('Debug', 'Release')]
  [string]$Configuration = 'Release',
  [ValidateSet('x64', 'x86', 'ARM64')]
  [string]$Platform = 'x64',
  [switch]$Install,
  [switch]$OpenGameBar
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$projectDir = Join-Path $projectRoot 'src\gamebar-widget'
$projectFile = Join-Path $projectDir 'KeyboardControl.GameBarWidget.csproj'
$assetsDir = Join-Path $projectDir 'Assets'
$sourceIcon = Join-Path $projectRoot 'assets\app-icon.png'

$vswhereCandidates = @(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft Visual Studio\Installer\vswhere.exe')
)
$vswhere = $vswhereCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

$msbuild = $null
if ($vswhere) {
  $msbuild = & $vswhere -latest -products * -requires Microsoft.Component.MSBuild -find 'MSBuild\**\Bin\MSBuild.exe' | Select-Object -First 1
}
if (-not $msbuild) {
  $msbuild = Get-ChildItem @(
    (Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio'),
    (Join-Path $env:ProgramFiles 'Microsoft Visual Studio')
  ) -Filter MSBuild.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $msbuild) {
  throw 'MSBuild was not found. Install Visual Studio 2022 with the Universal Windows Platform development workload and Windows 10 SDK 10.0.19041.'
}

if (-not (Test-Path $sourceIcon)) {
  throw "Source icon was not found: $sourceIcon"
}

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null

function Write-PngAsset {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][int]$Width,
    [Parameter(Mandatory = $true)][int]$Height
  )

  $source = [System.Drawing.Image]::FromFile($sourceIcon)
  try {
    $bitmap = New-Object System.Drawing.Bitmap($Width, $Height)
    try {
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.Clear([System.Drawing.Color]::Transparent)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.DrawImage($source, 0, 0, $Width, $Height)
      } finally {
        $graphics.Dispose()
      }
      $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $bitmap.Dispose()
    }
  } finally {
    $source.Dispose()
  }
}

Write-PngAsset (Join-Path $assetsDir 'StoreLogo.png') 50 50
Write-PngAsset (Join-Path $assetsDir 'Square44x44Logo.png') 44 44
Write-PngAsset (Join-Path $assetsDir 'Square150x150Logo.png') 150 150
Write-PngAsset (Join-Path $assetsDir 'Wide310x150Logo.png') 310 150

Write-Host "Building Xbox Game Bar Widget ($Configuration|$Platform)..."
& $msbuild $projectFile /restore /t:Build /p:Configuration=$Configuration /p:Platform=$Platform /p:AppxBundle=Never /p:AppxPackageSigningEnabled=false /m
if ($LASTEXITCODE -ne 0) {
  throw "Widget build failed with exit code $LASTEXITCODE."
}

$buildOutput = Join-Path $projectDir "bin\$Platform\$Configuration"
$appxLayout = Join-Path $buildOutput 'AppX'
$manifestPath = @(
  (Join-Path $appxLayout 'AppxManifest.xml'),
  (Join-Path $buildOutput 'AppxManifest.xml')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $manifestPath) {
  $manifestPath = Get-ChildItem (Join-Path $projectDir 'bin') -Filter AppxManifest.xml -Recurse |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $manifestPath) {
  throw "Build completed but AppxManifest.xml was not found under: $buildOutput"
}
$appxLayout = Split-Path $manifestPath -Parent

Write-Host "Build completed. AppX layout: $appxLayout"

if ($Install) {
  if (-not $manifestPath -or -not (Test-Path $manifestPath)) {
    throw 'Compiled AppxManifest.xml was not found. Build the project in Visual Studio once and retry.'
  }

  $existing = Get-AppxPackage -Name 'KeyboardControl.GameBarWidget' -ErrorAction SilentlyContinue
  if ($existing) {
    Remove-AppxPackage -Package $existing.PackageFullName
  }
  Add-AppxPackage -Register $manifestPath
  Write-Host 'Widget registered for the current Windows user.'
}

if ($OpenGameBar) {
  Start-Process 'ms-gamebar:'
  Write-Host 'Xbox Game Bar opened. Open the Widget menu, find "今日密码", and pin it.'
}
