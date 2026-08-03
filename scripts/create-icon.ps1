Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $projectRoot 'assets\app-icon-source.png'
$pngPath = Join-Path $projectRoot 'assets\app-icon.png'
$icoPath = Join-Path $projectRoot 'assets\app-icon.ico'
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
$canvasSize = [Math]::Min($source.Width, $source.Height)
$canvas = New-Object System.Drawing.Bitmap($canvasSize, $canvasSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($canvas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

$margin = [float]($canvasSize * 0.038)
$borderWidth = [float][Math]::Max(2, $canvasSize * 0.014)
$contentSize = [float]($canvasSize - 2 * $margin)
$bounds = [System.Drawing.RectangleF]::new($margin, $margin, $contentSize, $contentSize)
$radius = [float]($canvasSize * 0.18)
$roundedPath = New-RoundedRectanglePath -Rectangle $bounds -Radius $radius

$graphics.SetClip($roundedPath)
$graphics.DrawImage($source, $bounds)
$graphics.ResetClip()

$borderColor = [System.Drawing.Color]::FromArgb(255, 251, 122, 27)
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

Write-Host "Rounded PNG created: $pngPath"
Write-Host "Multi-size ICO created: $icoPath"
Write-Host "Sizes included: $($sizes -join ', ')"
