# Builds web\lore.js (war, species and region pages) and web\people.js (characters) from data\raw.
# Run after fetch.ps1; independent of build.ps1.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$read = { param($n) Get-Content (Join-Path $PSScriptRoot $n) -Raw -Encoding UTF8 }
$src = ((& $read 'Builder.cs') -replace 'public static (partial )?class Builder', 'public static partial class Builder') + "`n" + (& $read 'LoreBuilder.cs') + "`n" + (& $read 'PeopleBuilder.cs')
Add-Type -ReferencedAssemblies System.Web.Extensions, System.Web, System.Core -TypeDefinition $src
$raw = Join-Path $root 'data\raw'
[Builder]::RunLore($raw, (Join-Path $root 'web\lore.js'))
[Builder]::RunPeople($raw, (Join-Path $root 'web\people.js'))
