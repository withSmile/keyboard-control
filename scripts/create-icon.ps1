Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $projectRoot 'assets\app-icon-source.png'
$pngPath = Join-Path $projectRoot 'assets\app-icon.png'
$icoPath = Join-Path $projectRoot 'assets\app-icon.ico'
$pngOutputSize = 512
$sizes = @(256, 128, 64, 48, 32, 16)

function New-RoundedRectanglePath {
  param(
    [System.Drawing.RectangleF]$Rectangle,
    [float]$Radius
  )

  $diameter = $Radius * 2
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc($Rectangle.X, $Rectangle.Y, $diameter, $diameter, 180, 90)
  $path.AddArc($Rectangle.Right - $diameter, $Rectangle.Y, $diameter, $diameter, 270, 90)
  $path.AddArc($Rectangle.Right - $diameter, $Rectangle.Bottom - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($Rectangle.X, $Rectangle.Bottom - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

if (-not (Test-Path -LiteralPath $sourcePath)) {
  throw "Source icon was not found: $sourcePath"
}

$source = [System.Drawing.Image]::FromFile($sourcePath)
$cropSize = [Math]::Min($source.Width, $source.Height)
$cropX = [int](($source.Width - $cropSize) / 2)
$cropY = [int](($source.Height - $cropSize) / 2)
$sourceRect = [System.Drawing.Rectangle]::new($cropX, $cropY, $cropSize, $cropSize)

$canvas = New-Object System.Drawing.Bitmap($pngOutputSize, $pngOutputSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($canvas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

$margin = [float]($pngOutputSize * 0.03)
$borderWidth = [float][Math]::Max(1.5, $pngOutputSize * 0.004)
$contentSize = [float]($pngOutputSize - 2 * $margin)
$bounds = [System.Drawing.RectangleF]::new($margin, $margin, $contentSize, $contentSize)
$radius = [float]($pngOutputSize * 0.22)
$roundedPath = New-RoundedRectanglePath -Rectangle $bounds -Radius $radius

$graphics.SetClip($roundedPath)
$graphics.DrawImage($source, $bounds, $sourceRect, [System.Drawing.GraphicsUnit]::Pixel)
$graphics.ResetClip()

# 克制的半透明玻璃高光细边，适配深色与浅色背景
$borderColor = [System.Drawing.Color]::FromArgb(46, 255, 255, 255)
$borderPen = New-Object System.Drawing.Pen($borderColor, $borderWidth)
$borderPen.Alignment = [System.Drawing.Drawing2D.PenAlignment]::Inset
$graphics.DrawPath($borderPen, $roundedPath)

$canvas.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
$borderPen.Dispose()
$roundedPath.Dispose()
$graphics.Dispose()
$canvas.Dispose()
$source.Dispose()

$images = @()
$finalPng = [System.Drawing.Image]::FromFile($pngPath)
foreach ($size in $sizes) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $resizer = [System.Drawing.Graphics]::FromImage($bitmap)
  $resizer.Clear([System.Drawing.Color]::Transparent)
  $resizer.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $resizer.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $resizer.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $resizer.DrawImage($finalPng, 0, 0, $size, $size)
  $resizer.Dispose()
  $images += $bitmap
}
$finalPng.Dispose()

$stream = New-Object System.IO.MemoryStream
$writer = New-Object System.IO.BinaryWriter($stream)
$writer.Write([Int16]0)
$writer.Write([Int16]1)
$writer.Write([Int16]$images.Count)

$imageData = @()
foreach ($image in $images) {
  $imageStream = New-Object System.IO.MemoryStream
  $image.Save($imageStream, [System.Drawing.Imaging.ImageFormat]::Png)
  $imageData += ,$imageStream.ToArray()
  $imageStream.Dispose()
}

$offset = 6 + 16 * $images.Count
for ($index = 0; $index -lt $images.Count; $index++) {
  $width = $images[$index].Width
  $height = $images[$index].Height
  if ($width -ge 256) { $width = 0 }
  if ($height -ge 256) { $height = 0 }
  $writer.Write([Byte]$width)
  $writer.Write([Byte]$height)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Int16]1)
  $writer.Write([Int16]32)
  $writer.Write([Int32]$imageData[$index].Length)
  $writer.Write([Int32]$offset)
  $offset += $imageData[$index].Length
}

foreach ($data in $imageData) {
  $writer.Write($data)
}

$writer.Flush()
[System.IO.File]::WriteAllBytes($icoPath, $stream.ToArray())
$writer.Dispose()
$stream.Dispose()
foreach ($image in $images) { $image.Dispose() }

Write-Host "Rounded 512px PNG created: $pngPath"
Write-Host "Multi-size ICO created: $icoPath"
Write-Host "Sizes included: $($sizes -join ', ')"
