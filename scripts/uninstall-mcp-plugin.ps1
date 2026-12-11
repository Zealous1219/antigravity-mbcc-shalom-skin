<#
.SYNOPSIS
    Cleanly uninstalls the MBCC × Shalom MCP App plugin from Antigravity
    (~/.gemini/config/plugins/mbcc-shalom-console) with zero residual files.
#>

[CmdletBinding()]
param(
    [switch]$DryRun,
    [string]$PluginsRoot = (Join-Path $env:USERPROFILE '.gemini\config\plugins')
)

$ErrorActionPreference = 'Stop'
$TargetDir = Join-Path $PluginsRoot 'mbcc-shalom-console'

if ($DryRun) {
    $exists = Test-Path $TargetDir
    Write-Host '[DRY-RUN] Uninstall preview (no files removed):' -ForegroundColor Cyan
    Write-Host "  Target : $TargetDir (currently exists=$exists)"
    exit 0
}

if (Test-Path $TargetDir) {
    Remove-Item -Path $TargetDir -Recurse -Force
    Write-Host "[OK] Removed plugin directory: $TargetDir" -ForegroundColor Green
}
else {
    Write-Host "[INFO] Plugin directory does not exist (already clean): $TargetDir" -ForegroundColor Yellow
}
