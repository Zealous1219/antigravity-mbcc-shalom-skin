<#
.SYNOPSIS
    Installs the official-standard MBCC × Shalom MCP App plugin into Antigravity's
    local plugins directory (~/.gemini/config/plugins/mbcc-shalom-console).

.DESCRIPTION
    Opt-in installer with -DryRun support. Run -DryRun first to inspect exactly
    what will be copied without touching ~/.gemini/config/.
#>

[CmdletBinding()]
param(
    [switch]$DryRun,
    [string]$PluginsRoot = (Join-Path $env:USERPROFILE '.gemini\config\plugins')
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$SourceDir = Join-Path $ProjectRoot 'packages\mcp-sidecar-app'
$TargetDir = Join-Path $PluginsRoot 'mbcc-shalom-console'
$UiDistFile = Join-Path $SourceDir 'ui\dist\app.html'

if (-not (Test-Path $UiDistFile)) {
    throw "MCP App UI bundle not found at $UiDistFile. Please run 'npm run build:mcp' first."
}

$FilesToCopy = @(
    'plugin.json',
    'mcp_config.json',
    'README.md',
    'assets\logo.svg',
    'server\index.mjs',
    'ui\dist\app.html'
)

if ($DryRun) {
    Write-Host '[DRY-RUN] No files will be written or modified.' -ForegroundColor Cyan
    Write-Host "  Source : $SourceDir"
    Write-Host "  Target : $TargetDir"
    Write-Host '  Files  :'
    foreach ($rel in $FilesToCopy) {
        $src = Join-Path $SourceDir $rel
        $exists = Test-Path $src
        Write-Host "    - $rel (exists=$exists)"
    }
    exit 0
}

if (-not (Test-Path $PluginsRoot)) {
    New-Item -ItemType Directory -Path $PluginsRoot -Force | Out-Null
}
if (Test-Path $TargetDir) {
    Remove-Item -Path $TargetDir -Recurse -Force
}
New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

foreach ($rel in $FilesToCopy) {
    $src = Join-Path $SourceDir $rel
    $dst = Join-Path $TargetDir $rel
    $dstParent = Split-Path -Parent $dst
    if (-not (Test-Path $dstParent)) {
        New-Item -ItemType Directory -Path $dstParent -Force | Out-Null
    }
    Copy-Item -Path $src -Destination $dst -Force
}

Write-Host "[OK] Installed official MCP App plugin to: $TargetDir" -ForegroundColor Green
Write-Host 'Restart Antigravity or reload plugins in Plugins Manager to enable "MBCC × Shalom 协同终端".' -ForegroundColor Gray
