$ErrorActionPreference = 'Stop'

$project = Split-Path -Parent $PSScriptRoot
$output = Join-Path $project 'dist/Cordas.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
}

$assets = Get-ChildItem -LiteralPath (Join-Path $project 'cordas') -File
$resources = foreach ($asset in $assets) {
    "/resource:$($asset.FullName),$($asset.Name)"
}

New-Item -ItemType Directory -Path (Split-Path -Parent $output) -Force | Out-Null
if (Get-Process -Name 'Cordas' -ErrorAction SilentlyContinue | Where-Object Path -eq $output) {
    throw 'Feche a janela do Cordas antes de atualizar o executavel.'
}
& $compiler /nologo /target:winexe /optimize+ /codepage:65001 "/out:$output" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $resources (Join-Path $PSScriptRoot 'CordasLauncher.cs')
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao compilar o Cordas (código $LASTEXITCODE)."
}
Get-Item -LiteralPath $output
