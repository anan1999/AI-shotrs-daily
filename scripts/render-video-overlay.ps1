param(
  [Parameter(Mandatory = $true)]
  [string]$EpisodeDir,

  [string]$InputVideo = "video-sora-20s.mp4",

  [string]$Manifest = "overlay_manifest_en_20s.json",

  [string]$OutputName = ""
)

$ErrorActionPreference = "Stop"

$episode = Resolve-Path $EpisodeDir
$manifestPath = Join-Path $episode $Manifest
$inputVideoPath = Join-Path $episode $InputVideo

if (-not (Test-Path $manifestPath)) {
  throw "Missing overlay manifest: $manifestPath"
}
if (-not (Test-Path $inputVideoPath)) {
  throw "Missing input video: $inputVideoPath"
}

$utf8 = [System.Text.Encoding]::UTF8
$manifestData = [System.IO.File]::ReadAllText($manifestPath, $utf8) | ConvertFrom-Json
$outputBase = if ($OutputName) { $OutputName } elseif ($manifestData.outputName) { [string]$manifestData.outputName } else { "video-overlay" }
$pptxPath = Join-Path $episode "$outputBase.pptx"
$mp4Path = Join-Path $episode "$outputBase.mp4"
$renderLogPath = Join-Path $episode "$outputBase.render.json"

$ppLayoutBlank = 12
$msoShapeRectangle = 1
$msoShapeRoundedRectangle = 5
$msoTextOrientationHorizontal = 1
$msoTrue = -1
$msoFalse = 0
$msoSendToBack = 1
$msoBringToFront = 0
$msoAnimEffectFade = 10
$msoAnimateLevelNone = 0
$msoAnimTriggerWithPrevious = 2
$ppMediaTaskStatusDone = 3
$ppMediaTaskStatusFailed = 4

function Color($r, $g, $b) {
  return [int]($r + ($g * 256) + ($b * 65536))
}

function Add-Box($slide, $x, $y, $w, $h, $rgb, $transparency = 0, $rounded = $false) {
  $shapeType = if ($rounded) { $msoShapeRoundedRectangle } else { $msoShapeRectangle }
  $shape = $slide.Shapes.AddShape([int]$shapeType, [single]$x, [single]$y, [single]$w, [single]$h)
  $shape.Fill.ForeColor.RGB = $rgb
  $shape.Fill.Transparency = [single]$transparency
  $shape.Line.Visible = $msoFalse
  return $shape
}

function Add-Text($slide, $text, $x, $y, $w, $h, $size, $rgb, $bold = $false, $font = "Aptos Display") {
  $box = $slide.Shapes.AddTextbox([int]$msoTextOrientationHorizontal, [single]$x, [single]$y, [single]$w, [single]$h)
  $box.TextFrame.TextRange.Text = [string]$text
  $box.TextFrame.TextRange.Font.Name = $font
  $box.TextFrame.TextRange.Font.Size = [single]$size
  $box.TextFrame.TextRange.Font.Bold = if ($bold) { $msoTrue } else { $msoFalse }
  $box.TextFrame.TextRange.Font.Color.RGB = $rgb
  $box.TextFrame.WordWrap = $msoTrue
  $box.TextFrame.AutoSize = 0
  $box.TextFrame.MarginLeft = 0
  $box.TextFrame.MarginRight = 0
  $box.TextFrame.MarginTop = 0
  $box.TextFrame.MarginBottom = 0
  return $box
}

function Timed-Visible($slide, $shape, $start, $end) {
  $sequence = $slide.TimeLine.MainSequence
  $enter = $sequence.AddEffect($shape, [int]$msoAnimEffectFade, [int]$msoAnimateLevelNone, [int]$msoAnimTriggerWithPrevious)
  $enter.Timing.TriggerDelayTime = [single]$start
  $enter.Timing.Duration = [single]0.16

  $exit = $sequence.AddEffect($shape, [int]$msoAnimEffectFade, [int]$msoAnimateLevelNone, [int]$msoAnimTriggerWithPrevious)
  $exit.Exit = $msoTrue
  $exit.Timing.TriggerDelayTime = [single]$end
  $exit.Timing.Duration = [single]0.12
}

function Emphasis-Font-Size($text) {
  $len = ([string]$text).Length
  if ($len -le 4) { return 72 }
  if ($len -le 8) { return 64 }
  if ($len -le 12) { return 56 }
  return 48
}

function Body-Font-Size($text) {
  $len = ([string]$text).Length
  if ($len -le 16) { return 40 }
  if ($len -le 30) { return 34 }
  return 30
}

$ppt = $null
$presentation = $null

try {
  $ppt = New-Object -ComObject PowerPoint.Application
  $ppt.Visible = $msoTrue
  $presentation = $ppt.Presentations.Add($msoFalse)

  $presentation.PageSetup.SlideWidth = 540
  $presentation.PageSetup.SlideHeight = 960

  $slide = $presentation.Slides.Add(1, $ppLayoutBlank)
  $slide.SlideShowTransition.AdvanceOnTime = $msoTrue
  $slide.SlideShowTransition.AdvanceTime = [single]$manifestData.durationSeconds

  $video = $slide.Shapes.AddMediaObject2((Resolve-Path $inputVideoPath), $msoFalse, $msoTrue, 0, 0, 540, 960)
  $video.ZOrder($msoSendToBack)
  $video.AnimationSettings.PlaySettings.PlayOnEntry = $msoTrue
  $video.AnimationSettings.PlaySettings.HideWhileNotPlaying = $msoFalse

  $null = Add-Box $slide 0 0 540 960 (Color 0 0 0) 0.22
  $topBar = Add-Box $slide 0 0 540 148 (Color 7 8 10) 0.1
  $accent = Add-Box $slide 36 119 468 6 (Color 99 221 171)
  $title = Add-Text $slide ([string]$manifestData.title).ToUpperInvariant() 36 30 468 46 30 (Color 255 255 255) $true "Aptos Display"
  $subtitle = Add-Text $slide ([string]$manifestData.subtitle) 36 82 468 28 15 (Color 216 220 225) $false "Aptos"

  foreach ($shape in @($topBar, $accent, $title, $subtitle)) {
    $shape.ZOrder($msoBringToFront)
  }

  $segments = @($manifestData.segments)
  for ($i = 0; $i -lt $segments.Count; $i++) {
    $segment = $segments[$i]
    $start = [double]$segment.start
    $end = [double]$segment.end

    $panel = Add-Box $slide 34 570 472 262 (Color 11 12 15) 0.06 $true
    $rail = Add-Box $slide 34 570 8 262 (Color 99 221 171)
    $counter = Add-Text $slide ("{0:00}/{1:00}" -f ($i + 1), $segments.Count) 412 594 66 24 14 (Color 156 163 175) $true "Aptos"
    $emphasisSize = Emphasis-Font-Size $segment.emphasis
    $emphasis = Add-Text $slide ([string]$segment.emphasis).ToUpperInvariant() 66 616 414 74 $emphasisSize (Color 255 255 255) $true "Aptos Display"
    $bodySize = Body-Font-Size $segment.text
    $body = Add-Text $slide ([string]$segment.text) 66 704 414 74 $bodySize (Color 242 244 247) $true "Aptos"
    $time = Add-Text $slide ("{0}s  ->  {1}s" -f [int]$segment.start, [int]$segment.end) 66 792 180 22 13 (Color 156 163 175) $true "Aptos"
    $progressBg = Add-Box $slide 266 801 212 6 (Color 52 55 62)
    $progressWidth = [Math]::Max(14, 212 * (($i + 1) / $segments.Count))
    $progress = Add-Box $slide 266 801 $progressWidth 6 (Color 236 178 74)

    foreach ($shape in @($panel, $rail, $counter, $emphasis, $body, $time, $progressBg, $progress)) {
      $shape.ZOrder($msoBringToFront)
      Timed-Visible $slide $shape $start $end
    }
  }

  $presentation.SaveAs($pptxPath)
  $presentation.CreateVideo($mp4Path, $msoTrue, [int]$manifestData.durationSeconds, 1080, 24, 90)

  $deadline = (Get-Date).AddMinutes(8)
  while ($presentation.CreateVideoStatus -ne $ppMediaTaskStatusDone) {
    if ($presentation.CreateVideoStatus -eq $ppMediaTaskStatusFailed) {
      throw "PowerPoint video export failed"
    }
    if ((Get-Date) -gt $deadline) {
      throw "Timed out waiting for PowerPoint video export"
    }
    Start-Sleep -Seconds 2
  }

  $log = [ordered]@{
    status = "rendered"
    renderer = "powerpoint-com-video-overlay"
    generatedAt = (Get-Date).ToUniversalTime().ToString("o")
    inputVideoPath = (Resolve-Path $inputVideoPath).Path
    manifestPath = (Resolve-Path $manifestPath).Path
    pptxPath = $pptxPath
    videoPath = $mp4Path
    durationSeconds = [int]$manifestData.durationSeconds
    costUsd = 0
  }
  [System.IO.File]::WriteAllText($renderLogPath, ($log | ConvertTo-Json -Depth 4), [System.Text.Encoding]::UTF8)

  Write-Host $mp4Path
}
finally {
  if ($presentation) {
    $presentation.Close()
  }
  if ($ppt) {
    $ppt.Quit()
  }
}
