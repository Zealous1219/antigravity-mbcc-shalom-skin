<#
.SYNOPSIS
    MBCC × Shalom (MBCC-S-017) Antigravity Skin Suite CLI (Windows PowerShell 5.1)

.DESCRIPTION
    Unified, opt-in local CLI for building, testing, previewing, dry-running,
    applying, toggling, restoring, and diagnosing the skin kit.
    NEVER modifies Antigravity binaries or app.asar.
#>

[CmdletBinding()]
param(
    [ValidateSet('build', 'test', 'preview', 'dry-run', 'apply', 'toggle', 'restore', 'diagnose')]
    [string]$Action = 'dry-run',

    [int]$Port = 9222,

    [string]$TargetHost = '127.0.0.1',

    [switch]$PlayBoot
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot

Push-Location $ProjectRoot
try {
    switch ($Action) {
        'build' {
            Write-Host '[MBCC-CLI] Building CDP Skin Kit & MCP Sidecar App...' -ForegroundColor Magenta
            node packages/cdp-skin-kit/cdp/build-bundle.mjs
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            node packages/mcp-sidecar-app/ui/build-ui.mjs
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            Write-Host '[MBCC-CLI] Build completed.' -ForegroundColor Green
        }
        'test' {
            Write-Host '[MBCC-CLI] Running automated verification suite...' -ForegroundColor Magenta
            node --test tests/*.mjs
            exit $LASTEXITCODE
        }
        'preview' {
            $protoPath = Join-Path $ProjectRoot 'prototypes\antigravity_shalom_console.html'
            $mcpUiPath = Join-Path $ProjectRoot 'packages\mcp-sidecar-app\ui\dist\app.html'
            Write-Host '[MBCC-CLI] Standalone preview files (open directly in browser):' -ForegroundColor Cyan
            Write-Host "  - Full Console Prototype : $protoPath"
            Write-Host "  - Official MCP App UI    : $mcpUiPath"
        }
        'dry-run' {
            node packages/cdp-skin-kit/cdp/cdp-controller.mjs --dry-run --host $TargetHost --port $Port
            exit $LASTEXITCODE
        }
        'apply' {
            Write-Host "[MBCC-CLI] Applying skin via local loopback CDP ($TargetHost`:$Port)..." -ForegroundColor Yellow
            Write-Host '[MBCC-CLI] Note: Client must be explicitly launched by you with --remote-debugging-port.' -ForegroundColor DarkGray
            $argsList = @('packages/cdp-skin-kit/cdp/cdp-controller.mjs', '--apply', '--host', $TargetHost, '--port', "$Port")
            if ($PlayBoot) { $argsList += '--play-boot' }
            & node @argsList
            exit $LASTEXITCODE
        }
        'toggle' {
            node packages/cdp-skin-kit/cdp/cdp-controller.mjs --toggle --host $TargetHost --port $Port
            exit $LASTEXITCODE
        }
        'restore' {
            Write-Host '[MBCC-CLI] Restoring 100% vanilla Antigravity UI (zero-leak dispose)...' -ForegroundColor Cyan
            node packages/cdp-skin-kit/cdp/cdp-controller.mjs --restore --host $TargetHost --port $Port
            exit $LASTEXITCODE
        }
        'diagnose' {
            node packages/cdp-skin-kit/cdp/cdp-controller.mjs --diagnose --host $TargetHost --port $Port
            exit $LASTEXITCODE
        }
    }
}
finally {
    Pop-Location
}
