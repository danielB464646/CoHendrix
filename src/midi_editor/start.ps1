param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 5174
)
$ErrorActionPreference = 'Stop'
$nodePath = (Get-Command node -CommandType Application -ErrorAction Stop).Source
$serverPath = Join-Path $PSScriptRoot 'server.ts'
Write-Host "Starting MIDI Workspace at http://127.0.0.1:$Port"
Write-Host 'Keep this terminal open; press Ctrl+C to stop. If the port is occupied, stop the existing editor first.'
$previousPort = $env:PORT
try {
    $env:PORT = [string]$Port
    & $nodePath $serverPath
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 130 -and $LASTEXITCODE -ne -1073741510) {
        throw "MIDI Workspace exited with code $LASTEXITCODE. See the server error above."
    }
}
finally {
    $env:PORT = $previousPort
}
