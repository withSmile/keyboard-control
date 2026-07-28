Add-Type -AssemblyName System.Drawing

$srcPath = "d:\App\trae_key\keyboard-control\assets\app-icon.png"
$outPath = "d:\App\trae_key\keyboard-control\assets\app-icon.ico"

$sizes = @(256, 128, 64, 48, 32, 16)
$images = @()

foreach ($size in $sizes) {
  $src = [System.Drawing.Image]::FromFile($srcPath)
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($src, 0, 0, $size, $size)
  $g.Dispose()
  $src.Dispose()
  $images += $bmp
}

$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ms)

$bw.Write([Int16]0)
$bw.Write([Int16]1)
$bw.Write([Int16]$images.Count)

$imageData = @()
foreach ($img in $images) {
  $imgMs = New-Object System.IO.MemoryStream
  $img.Save($imgMs, [System.Drawing.Imaging.ImageFormat]::Png)
  $bytes = $imgMs.ToArray()
  $imgMs.Dispose()
  $imageData += ,$bytes
}

$offset = 6 + (16 * $images.Count)
for ($i = 0; $i -lt $images.Count; $i++) {
  $w = $images[$i].Width
  $h = $images[$i].Height
  if ($w -ge 256) { $w = 0 }
  if ($h -ge 256) { $h = 0 }
  $bw.Write([Byte]$w)
  $bw.Write([Byte]$h)
  $bw.Write([Byte]0)
  $bw.Write([Byte]0)
  $bw.Write([Int16]1)
  $bw.Write([Int16]32)
  $bw.Write([Int32]$imageData[$i].Length)
  $bw.Write([Int32]$offset)
  $offset += $imageData[$i].Length
}

foreach ($data in $imageData) {
  $bw.Write($data)
}

$bw.Flush()
[System.IO.File]::WriteAllBytes($outPath, $ms.ToArray())

$bw.Dispose()
$ms.Dispose()
foreach ($img in $images) { $img.Dispose() }

$icoSize = (Get-Item $outPath).Length
Write-Host "ICO file created: $outPath"
Write-Host "Size: $([math]::Round($icoSize/1KB, 2)) KB"
Write-Host "Sizes included: $($sizes -join ', ')"
