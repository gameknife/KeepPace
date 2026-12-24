[CmdletBinding()]
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$runtimeFile = Join-Path $projectDirectory '.private\runtime.json'
$runtime = if (Test-Path -LiteralPath $runtimeFile) { Get-Content -LiteralPath $runtimeFile -Raw | ConvertFrom-Json } else { $null }
$nodePath = if ($runtime -and (Test-Path -LiteralPath $runtime.node)) { $runtime.node } else { (Get-Command node -ErrorAction Stop).Source }
$appUrl = 'http://127.0.0.1:4317'
function Test-HealthApp {
    try { return (Invoke-RestMethod -Uri ($appUrl + '/api/health') -TimeoutSec 2).app -eq 'PersonalHealth' }
    catch { return $false }
}
if (-not (Test-HealthApp)) {
    $logDirectory = Join-Path $projectDirectory '.private\logs'
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    $startParameters = @{
        FilePath = $nodePath
        ArgumentList = ('"{0}"' -f (Join-Path $projectDirectory 'legacy\server\index.mjs'))
        WorkingDirectory = $projectDirectory
        WindowStyle = 'Hidden'
        RedirectStandardOutput = (Join-Path $logDirectory 'server.log')
        RedirectStandardError = (Join-Path $logDirectory 'server-error.log')
        PassThru = $true
    }
    if ($runtime -and $runtime.powershell) { $env:PERSONAL_HEALTH_PWSH = $runtime.powershell }
    $appProcess = Start-Process @startParameters
    $ready = $false
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        if (Test-HealthApp) { $ready = $true; break }
        if ($appProcess.HasExited) { break }
        Start-Sleep -Milliseconds 200
    }
    if (-not $ready) { throw 'PersonalHealth did not start. Check .private/logs/server-error.log.' }
}
Write-Output ('PersonalHealth: ' + $appUrl)
if (-not $NoBrowser) {
    $chromePath = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
    if (Test-Path -LiteralPath $chromePath) {
        Start-Process -FilePath $chromePath -ArgumentList ('--app=' + $appUrl) | Out-Null
    } else { Start-Process -FilePath $appUrl | Out-Null }
}
