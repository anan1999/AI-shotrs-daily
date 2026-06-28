$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$envPath = Join-Path $projectRoot ".env"

Write-Host ""
Write-Host "Daily Shorts Agent - OpenAI API Key setup"
Write-Host "Paste your OpenAI API key below. It will be hidden while typing/pasting."
Write-Host ""

$secureKey = Read-Host "OPENAI_API_KEY" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
  $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}

if (-not $apiKey) {
  throw "No API key was entered."
}

if (-not ($apiKey.StartsWith("sk-"))) {
  Write-Warning "This does not look like a typical OpenAI API key. It will still be saved."
}

if (Test-Path -LiteralPath $envPath) {
  $text = Get-Content -LiteralPath $envPath -Raw
} else {
  $text = ""
}

function Set-EnvValue([string]$current, [string]$key, [string]$value) {
  $escapedKey = [regex]::Escape($key)
  $line = "$key=$value"
  if ($current -match "(?m)^$escapedKey=.*$") {
    return [regex]::Replace($current, "(?m)^$escapedKey=.*$", $line)
  }
  return $current.TrimEnd() + "`r`n" + $line + "`r`n"
}

$text = Set-EnvValue $text "OPENAI_API_KEY" $apiKey
$text = Set-EnvValue $text "OPENAI_MODEL" "gpt-5.5"
$text = Set-EnvValue $text "OPENAI_VIDEO_ENDPOINT" "https://api.openai.com/v1/videos"
$text = Set-EnvValue $text "OPENAI_VIDEO_MODEL" "sora-2"
$text = Set-EnvValue $text "OPENAI_VIDEO_SIZE" "720x1280"
$text = Set-EnvValue $text "OPENAI_VIDEO_SECONDS" "8"

Set-Content -LiteralPath $envPath -Value $text -Encoding UTF8

Write-Host ""
Write-Host "Saved OPENAI_API_KEY to:"
Write-Host $envPath
Write-Host ""
Write-Host "You can close this window and return to Codex."
Read-Host "Press Enter to close"
