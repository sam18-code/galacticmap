# Turns the cached Wookieepedia pages in data\raw into web\data.js (map and names) and web\text\part-*.js (long texts).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
New-Item -ItemType Directory -Force (Join-Path $root 'web') | Out-Null
$src = Get-Content (Join-Path $PSScriptRoot 'Builder.cs') -Raw -Encoding UTF8
Add-Type -ReferencedAssemblies System.Web.Extensions, System.Web, System.Core -TypeDefinition $src
[Builder]::Run((Join-Path $root 'data\raw'), (Join-Path $root 'web\data.js'), (Get-Date -Format 'yyyy-MM-dd'))
