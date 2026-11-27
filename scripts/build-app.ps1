$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Push-Location $project
try {
    cargo build --release --locked --features custom-protocol --bin personal-health --manifest-path src-tauri/Cargo.toml --target-dir src-tauri/target
    if ($LASTEXITCODE -ne 0) { throw 'PersonalHealth build failed.' }
    Copy-Item -LiteralPath src-tauri/target/release/personal-health.exe -Destination PersonalHealth.exe -Force
    Get-Item -LiteralPath PersonalHealth.exe | Select-Object FullName, Length
} finally {
    Pop-Location
}
