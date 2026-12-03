param(
    [string]$ApiBase = "http://localhost:5080"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js 22.13+ is required. Install it first (see README)."
}
if (-not (Test-Path (Join-Path $backend "node_modules"))) {
    Push-Location $backend
    try { npm install --no-audit --no-fund } finally { Pop-Location }
}

$env:API_BASE = $ApiBase
Push-Location $backend
try {
    node scripts/smoke.mjs
    if ($LASTEXITCODE -ne 0) { throw "Smoke test failed with exit code $LASTEXITCODE." }
} finally {
    Pop-Location
    Remove-Item Env:API_BASE -ErrorAction SilentlyContinue
}
