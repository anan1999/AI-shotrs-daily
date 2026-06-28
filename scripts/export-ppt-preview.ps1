param(
  [Parameter(Mandatory = $true)]
  [string]$EpisodeDir,

  [string]$PptxName = "video.pptx",

  [string]$PreviewDirName = "ppt-preview"
)

$ErrorActionPreference = "Stop"

$episode = Resolve-Path $EpisodeDir
$pptxPath = Join-Path $episode $PptxName
$previewDir = Join-Path $episode $PreviewDirName

if (-not (Test-Path $pptxPath)) {
  throw "Missing PowerPoint file: $pptxPath"
}

New-Item -ItemType Directory -Force -Path $previewDir | Out-Null

$ppt = $null
$presentation = $null

try {
  $ppt = New-Object -ComObject PowerPoint.Application
  $ppt.Visible = -1
  $presentation = $ppt.Presentations.Open($pptxPath, 0, 0, 0)
  $presentation.Export($previewDir, "PNG", 540, 960)
  Write-Host $previewDir
}
finally {
  if ($presentation) {
    $presentation.Close()
  }
  if ($ppt) {
    $ppt.Quit()
  }
}
