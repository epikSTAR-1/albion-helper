# Builds the shareable folder F:\CreateGame\tools\albion\AlbionHelper (exe + market tool) and a zip for friends.
param([string]$Out) # optional build folder (default tools\albion\AlbionHelper; another one keeps the running copy for a self-update)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$out  = if ($Out) { $Out } else { Join-Path $root 'AlbionHelper' }
$dotnet = Join-Path $env:ProgramFiles 'dotnet\dotnet.exe'

& $dotnet publish (Join-Path $PSScriptRoot 'AlbionHelper.csproj') -c Release -r win-x64 --self-contained true `
    -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true `
    -p:DebugType=none -o $out -nologo -v q
if ($LASTEXITCODE -ne 0) { throw "publish failed" }

foreach ($f in 'market.html', 'weights.js', 'recipes.js', 'destiny_nodes.js', 'donate.js', 'i18n.js',
    'trust.js', 'chart.js', 'trips.js', 'capital.js', 'gamedata.js', 'industry.js',
    'advice.js', 'servers.js', 'share.js', 'phone.js', 'masteries.js', 'melding.js', 'pricecache.js', 'preload.js', 'lang_en.js', 'lang_pl.js', 'lang_es.js', 'lang_pt.js') { Copy-Item (Join-Path $root $f) $out -Force }
Copy-Item (Join-Path $PSScriptRoot 'LICENSE') $out -Force
Copy-Item (Join-Path $PSScriptRoot 'README.txt') $out -Force
Copy-Item (Join-Path $PSScriptRoot 'NOTICE.md') $out -Force

# zip without personal data (bank, live prices, orders, journal)
$zip = Join-Path $root 'AlbionHelper.zip'
$stage = Join-Path $env:TEMP 'AlbionHelper_zip'
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory $stage | Out-Null
Get-ChildItem $out -File | Where-Object { $_.Name -notmatch '^(vaults|live|orders|journal|debug|state|settings|destiny\.json|achievements)' } | Copy-Item -Destination $stage
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -Force
Remove-Item $stage -Recurse -Force
Get-ChildItem $out -File | ForEach-Object { '{0,-22} {1,10:N0} KB' -f $_.Name, ($_.Length / 1KB) }
'zip: {0:N1} MB' -f ((Get-Item $zip).Length / 1MB)
