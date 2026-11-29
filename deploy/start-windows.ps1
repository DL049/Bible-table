# Run the server on a Windows machine. From the project folder:
#   powershell -ExecutionPolicy Bypass -File deploy\start-windows.ps1
param([int]$Port = 8080, [string]$Data = "$env:LOCALAPPDATA\bible-table")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Install Node.js 18 or newer first (https://nodejs.org)." }
New-Item -ItemType Directory -Force $Data | Out-Null
$codeFile = Join-Path $Data "invite.txt"
if (-not (Test-Path $codeFile)) {
    $bytes = New-Object byte[] 12
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $_.ToString("x2") }) | Out-File -Encoding ascii $codeFile
}
$env:INVITE_CODE = (Get-Content $codeFile -TotalCount 1).Trim()
Write-Host "Invite code (also in $codeFile): $env:INVITE_CODE"
Write-Host "Open http://localhost:$Port  -  press Ctrl+C to stop."
& node "$root\server\server.js" --port $Port --data $Data
