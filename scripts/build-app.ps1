param([string]$GoogleOAuthClientPath)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$clientVariable = 'PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON'
$previousClient = [Environment]::GetEnvironmentVariable($clientVariable)
Push-Location $project
try {
    $clientJson = if ($GoogleOAuthClientPath) {
        Get-Content -LiteralPath $GoogleOAuthClientPath -Raw -Encoding utf8
    } else {
        $previousClient
    }
    if ($GoogleOAuthClientPath -or -not [string]::IsNullOrWhiteSpace($clientJson)) {
        try {
            $client = ($clientJson | ConvertFrom-Json -ErrorAction Stop).installed
        } catch {
            throw 'The Google OAuth client configuration is not valid JSON.'
        }
        if ($client.client_id -isnot [string] -or [string]::IsNullOrWhiteSpace($client.client_id) -or
            $client.client_secret -isnot [string] -or [string]::IsNullOrWhiteSpace($client.client_secret)) {
            throw 'Expected a Google Desktop app OAuth client with client_id and client_secret.'
        }
        $bundledClient = @{ installed = @{ client_id = $client.client_id; client_secret = $client.client_secret } }
        [Environment]::SetEnvironmentVariable($clientVariable, ($bundledClient | ConvertTo-Json -Compress))
    }
    cargo build --release --locked --features custom-protocol --bin personal-health --manifest-path src-tauri/Cargo.toml --target-dir src-tauri/target
    if ($LASTEXITCODE -ne 0) { throw 'PersonalHealth build failed.' }
    Copy-Item -LiteralPath src-tauri/target/release/personal-health.exe -Destination PersonalHealth.exe -Force
    Get-Item -LiteralPath PersonalHealth.exe | Select-Object FullName, Length
} finally {
    [Environment]::SetEnvironmentVariable($clientVariable, $previousClient)
    Pop-Location
}
