$ErrorActionPreference = 'Stop'
$ff = "C:\Users\hushu\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.1.1-full_build\bin\ffmpeg.exe"
$ra = "d:\App\trae_key\keyboard-control\release-assets"
$tmp = "$ra\_tmp"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

Write-Host "=== seg1: AI片头 15s ==="
& $ff -y -i "$ra\sentinel-intro-ai.mp4" `
  -vf "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,setsar=1" `
  -r 30 -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg1.mp4"

Write-Host "=== seg2: demo-v3 24s (pad 1080p) ==="
& $ff -y -i "$ra\sentinel-bilibili-demo-v3.mp4" -t 24 `
  -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1" `
  -r 30 -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg2.mp4"

Write-Host "=== seg3: key-config.png 7s (zoompan) ==="
& $ff -y -loop 1 -i "$ra\key-config.png" -t 7 -r 30 `
  -vf "scale=2400:-2,zoompan=z='min(zoom+0.001,1.12)':d=210:s=1920x1080:fps=30,setsar=1" `
  -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg3.mp4"

Write-Host "=== seg4: app-main.png 7s (zoompan) ==="
& $ff -y -loop 1 -i "$ra\app-main.png" -t 7 -r 30 `
  -vf "scale=2400:-2,zoompan=z='min(zoom+0.001,1.12)':d=210:s=1920x1080:fps=30,setsar=1" `
  -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg4.mp4"

Write-Host "=== seg5: settings.png 7s (zoompan) ==="
& $ff -y -loop 1 -i "$ra\settings.png" -t 7 -r 30 `
  -vf "scale=2400:-2,zoompan=z='min(zoom+0.001,1.12)':d=210:s=1920x1080:fps=30,setsar=1" `
  -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg5.mp4"

Write-Host "=== seg6: verify-v3.png 9s (zoompan) ==="
& $ff -y -loop 1 -i "$ra\verify-v3.png" -t 9 -r 30 `
  -vf "scale=2400:-2,zoompan=z='min(zoom+0.0008,1.1)':d=270:s=1920x1080:fps=30,setsar=1" `
  -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg6.mp4"

Write-Host "=== seg7: 结尾黑底 10s ==="
& $ff -y -f lavfi -i color=c=black:s=1920x1080:d=10:r=30 `
  -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -an "$tmp\seg7.mp4"

Write-Host "=== concat 拼接 7 段 ==="
@"
file 'seg1.mp4'
file 'seg2.mp4'
file 'seg3.mp4'
file 'seg4.mp4'
file 'seg5.mp4'
file 'seg6.mp4'
file 'seg7.mp4'
"@ | Set-Content -Path "$tmp\list.txt" -Encoding ASCII

& $ff -y -f concat -safe 0 -i "$tmp\list.txt" -c copy "$tmp\merged.mp4"

Write-Host "=== 烧录 ass 字幕 ==="
Push-Location $ra
& $ff -y -i "$tmp\merged.mp4" `
  -vf "subtitles=promo-v3.ass" `
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -an `
  "$ra\sentinel-promo-v1.6.8.mp4"
Pop-Location

Write-Host "=== 清理 ==="
Remove-Item $tmp -Recurse -Force
Write-Host "=== 完成! ==="
