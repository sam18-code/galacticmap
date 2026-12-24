# Builds web\lore.js (war, species and region pages) from data\raw. Run after fetch.ps1; independent of build.ps1.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$main = Get-Content (Join-Path $PSScriptRoot 'Builder.cs') -Raw -Encoding UTF8
$lore = Get-Content (Join-Path $PSScriptRoot 'LoreBuilder.cs') -Raw -Encoding UTF8
$src = ($main -replace 'public static (partial )?class Builder', 'public static partial class Builder') + "`n" + $lore
Add-Type -ReferencedAssemblies System.Web.Extensions, System.Web, System.Core -TypeDefinition $src
[Builder]::RunLore((Join-Path $root 'data\raw'), (Join-Path $root 'web\lore.js'))
