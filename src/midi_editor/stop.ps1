[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 5174
)

$ErrorActionPreference = 'Stop'
$owners = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)
if (-not $owners.Count) {
    Write-Host "MIDI Workspace is already stopped (port $Port)."
    return
}
if ($owners.Count -ne 1) { throw "Multiple listeners found on port $Port; no processes were stopped." }
$ownerId = $owners[0]
$process = Get-Process -Id $ownerId
$null = $process.Handle
$info = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerId"
$server = [regex]::Escape((Join-Path $PSScriptRoot 'server.ts'))
if ($info.Name -ne 'node.exe' -or $info.CommandLine -notmatch "\s(?:`"$server`"|$server)(?:\s|$)") {
    throw "Port $Port is held by PID $ownerId, which could not be verified as MIDI Workspace from this checkout. No processes were stopped."
}
if ($PSCmdlet.ShouldProcess("MIDI Workspace (PID $ownerId, port $Port)", 'Stop')) {
    try { Stop-Process -Id $ownerId -Confirm:$false }
    catch { if (-not $process.HasExited) { throw } }
    if (-not $process.WaitForExit(5000)) { throw 'MIDI Workspace did not stop.' }
    Write-Host "Stopped MIDI Workspace (port $Port)."
}
