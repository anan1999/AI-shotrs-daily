$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Source = Join-Path $Root "skills\daily-shorts-producer"
$DestinationRoot = Join-Path $env:USERPROFILE ".codex\skills"
$Destination = Join-Path $DestinationRoot "daily-shorts-producer"

if (-not (Test-Path $Source)) {
  throw "Skill source not found: $Source"
}

New-Item -ItemType Directory -Force -Path $DestinationRoot | Out-Null
Copy-Item -Path $Source -Destination $DestinationRoot -Recurse -Force

Write-Host "Installed Codex skill:"
Write-Host $Destination
