# Starts the Hono API and the Angular dev server in two windows.
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root "backend"
$web = Join-Path $root "ImportGuard.Web"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js 22.13+ is required. Install it first (see README)."
    exit 1
}

if (-not (Test-Path (Join-Path $api "node_modules"))) {
    Write-Host "Installing API dependencies..."
    Push-Location $api
    try { npm install --no-audit --no-fund } finally { Pop-Location }
}

if (-not (Test-Path (Join-Path $web "node_modules"))) {
    Write-Host "Installing web dependencies..."
    Push-Location $web
    try { npm install --legacy-peer-deps --no-audit --no-fund } finally { Pop-Location }
}

Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "Set-Location '$api'; npm start"
)

Start-Sleep -Seconds 2

Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "Set-Location '$web'; npm start"
)

Write-Host "API: http://localhost:5080"
Write-Host "Web: http://localhost:4200"
Write-Host "Close the two windows to stop both servers."
