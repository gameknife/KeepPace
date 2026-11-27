[CmdletBinding()]
param(
    [ValidateSet('Status', 'Configure', 'Login', 'Fetch', 'Preview')]
    [string]$Action = 'Status',
    [string]$ClientSecretPath,
    [string]$From,
    [string]$To
)

$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$cliPath = Join-Path $projectDirectory '.tools\ghealth.exe'
$configDirectory = Join-Path $projectDirectory '.private\ghealth'
$readScopes = 'activity_and_fitness.readonly,health_metrics_and_measurements.readonly,sleep.readonly'

if (-not (Test-Path -LiteralPath $cliPath)) {
    throw 'ghealth.exe is missing. Build the CLI in .tools/google-health-cli first.'
}

function Invoke-HealthCli {
    param([string[]]$CliArguments)
    & $cliPath @CliArguments
    if ($LASTEXITCODE -ne 0) {
        throw "ghealth exited with code $LASTEXITCODE. Review the preceding error."
    }
}

# Isolate this project from other Health CLI accounts and endpoint overrides.
$environmentNames = @('GHEALTH_CONFIG_DIR', 'GHEALTH_PROFILE', 'GHEALTH_ACCESS_TOKEN',
    'GHEALTH_CREDENTIALS_FILE', 'GHEALTH_BASE_URL', 'GHEALTH_FORMAT')
$savedEnvironment = @{}
foreach ($variableName in $environmentNames) {
    $savedEnvironment[$variableName] = [Environment]::GetEnvironmentVariable($variableName, 'Process')
    [Environment]::SetEnvironmentVariable($variableName, $null, 'Process')
}

try {
    $env:GHEALTH_CONFIG_DIR = $configDirectory
    $env:GHEALTH_PROFILE = 'default'
    New-Item -ItemType Directory -Path $configDirectory -Force | Out-Null

    if ($Action -eq 'Status') {
        Invoke-HealthCli -CliArguments @('auth', 'status')
        return
    }

    if ($Action -eq 'Configure') {
        if (-not $ClientSecretPath) { throw 'Supply -ClientSecretPath with the downloaded Desktop OAuth JSON path.' }
        $sourcePath = (Resolve-Path -LiteralPath $ClientSecretPath).Path
        $client = Get-Content -LiteralPath $sourcePath -Raw | ConvertFrom-Json
        if (-not $client.installed.client_id -or -not $client.installed.client_secret -or -not $client.installed.project_id) {
            throw 'Expected Google Desktop app credentials with an installed object. Create a Desktop app OAuth client.'
        }
        $destinationPath = Join-Path $configDirectory 'client_secret.json'
        if ($sourcePath -ne $destinationPath) { Copy-Item -LiteralPath $sourcePath -Destination $destinationPath }
        Invoke-HealthCli -CliArguments @('config', 'set', 'project_id', [string]$client.installed.project_id)
        Invoke-HealthCli -CliArguments @('config', 'set', 'timezone', 'Asia/Singapore')
        Write-Output 'Desktop OAuth client configured locally. Next: health.ps1 -Action Login'
        return
    }

    if ($Action -eq 'Login') {
        $credentialsPath = Join-Path $configDirectory 'credentials.json'
        if (Test-Path -LiteralPath $credentialsPath) {
            $previousCredentials = Get-Content -LiteralPath $credentialsPath -Raw | ConvertFrom-Json
            if ($previousCredentials.scopes -contains 'location.readonly') { $readScopes += ',location.readonly' }
        }
        # Google displays the consent screen in the system browser; the user approves it.
        Invoke-HealthCli -CliArguments @('auth', 'login', '--scopes', $readScopes)
        return
    }

    # Node keeps timestamps and nested records unchanged while merging date
    # windows and all continuation pages. Use the server's own Node executable.
    $nodeCommand = if ($env:PERSONAL_HEALTH_NODE) { $env:PERSONAL_HEALTH_NODE } else { (Get-Command node -ErrorAction Stop).Source }
    $fetchArguments = @((Join-Path $projectDirectory 'scripts\fetch-health.mjs'))
    if ($From) { $fetchArguments += @('--from', $From) }
    if ($To) { $fetchArguments += @('--to', $To) }
    if ($Action -eq 'Preview') { $fetchArguments += '--preview' }
    & $nodeCommand @fetchArguments
    if ($LASTEXITCODE -ne 0) { throw 'Health history sync failed. Review the preceding error.' }
}
finally {
    foreach ($variableName in $environmentNames) {
        [Environment]::SetEnvironmentVariable($variableName, $savedEnvironment[$variableName], 'Process')
    }
}
