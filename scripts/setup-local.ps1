param(
  [switch]$InstallSkill
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

Set-Location $Root

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created .env from .env.example"
}

npm.cmd run doctor

if ($InstallSkill) {
  & "$PSScriptRoot\install-skill.ps1"
}
