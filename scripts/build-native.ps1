$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$source = Join-Path $projectRoot 'src\native\KeyboardHookHost.cs'
$output = Join-Path $projectRoot 'src\native\KeyboardHookHost.exe'
$compiler = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path -LiteralPath $compiler)) {
  throw "64-bit C# compiler not found: $compiler"
}

& $compiler /nologo /optimize+ /platform:x64 /target:exe /reference:System.Windows.Forms.dll "/out:$output" $source
if ($LASTEXITCODE -ne 0) {
  throw "Native keyboard hook build failed with exit code $LASTEXITCODE"
}

Write-Output "Built $output"
