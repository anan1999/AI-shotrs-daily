param(
  [Parameter(Mandatory = $true)]
  [string]$EpisodeDir,

  [string]$HeroImagePath = "",

  [string]$OutputName = "video"
)

$ErrorActionPreference = "Stop"

$episode = Resolve-Path $EpisodeDir
$scriptPath = Join-Path $episode "script.json"
$metadataPath = Join-Path $episode "metadata.json"
$pptxPath = Join-Path $episode "$OutputName.pptx"
$mp4Path = Join-Path $episode "$OutputName.mp4"
$renderLogPath = Join-Path $episode "$OutputName.render.json"

if (-not (Test-Path $scriptPath)) {
  throw "Missing script.json in $episode"
}

$utf8 = [System.Text.Encoding]::UTF8
$draft = [System.IO.File]::ReadAllText($scriptPath, $utf8) | ConvertFrom-Json
$metadata = if (Test-Path $metadataPath) { [System.IO.File]::ReadAllText($metadataPath, $utf8) | ConvertFrom-Json } else { $null }

$ppLayoutBlank = 12
$msoShapeRectangle = 1
$msoShapeRoundedRectangle = 5
$msoTextOrientationHorizontal = 1
$msoTrue = -1
$msoFalse = 0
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

function Add-Text($slide, $text, $x, $y, $w, $h, $size, $rgb, $bold = $false, $font = "Microsoft JhengHei") {
  $box = $slide.Shapes.AddTextbox([int]$msoTextOrientationHorizontal, [single]$x, [single]$y, [single]$w, [single]$h)
  $box.TextFrame.TextRange.Text = [string]$text
  $box.TextFrame.TextRange.Font.Name = $font
  $box.TextFrame.TextRange.Font.Size = $size
  $box.TextFrame.TextRange.Font.Bold = if ($bold) { $msoTrue } else { $msoFalse }
  $box.TextFrame.TextRange.Font.Color.RGB = $rgb
  $box.TextFrame.WordWrap = $msoTrue
  $box.TextFrame.MarginLeft = 0
  $box.TextFrame.MarginRight = 0
  $box.TextFrame.MarginTop = 0
  $box.TextFrame.MarginBottom = 0
  return $box
}

function Main-Font-Size($text) {
  $len = ([string]$text).Length
  if ($len -le 24) { return 42 }
  if ($len -le 38) { return 36 }
  if ($len -le 55) { return 31 }
  return 27
}

$ppt = $null
$presentation = $null

try {
  $ppt = New-Object -ComObject PowerPoint.Application
  $ppt.Visible = $msoTrue
  $presentation = $ppt.Presentations.Add($msoFalse)

  # 9:16 vertical canvas in points.
  $presentation.PageSetup.SlideWidth = 540
  $presentation.PageSetup.SlideHeight = 960

  $slides = @($draft.narrationSegments)
  if ($slides.Count -eq 0) {
    throw "script.json has no narrationSegments"
  }

  for ($i = 0; $i -lt $slides.Count; $i++) {
    $segment = $slides[$i]
    $slide = $presentation.Slides.Add($i + 1, $ppLayoutBlank)

    $bg = Add-Box $slide 0 0 540 960 (Color 17 18 20)
    if ($i -eq 0 -and $HeroImagePath -and (Test-Path $HeroImagePath)) {
      $hero = $slide.Shapes.AddPicture((Resolve-Path $HeroImagePath), $msoFalse, $msoTrue, 0, 0, 540, 960)
      $null = Add-Box $slide 0 0 540 960 (Color 0 0 0) 0.38
    }
    $stripe = Add-Box $slide 0 0 540 88 (Color 245 245 240)
    $rail = Add-Box $slide 36 128 8 690 (Color 102 214 166)
    $shadow = Add-Box $slide 64 178 414 390 (Color 0 0 0) 0.35 $true
    $panel = Add-Box $slide 52 160 414 390 (Color 32 34 38) 0 $true
    $notePanel = Add-Box $slide 52 642 414 146 (Color 245 245 240) 0 $true
    $progressBg = Add-Box $slide 52 836 414 8 (Color 70 72 76)
    $progressWidth = [Math]::Max(12, 414 * (($i + 1) / $slides.Count))
    $progress = Add-Box $slide 52 836 $progressWidth 8 (Color 236 178 74)

    if ($i -eq 0) {
      $kicker = "OPENING HOOK"
    } elseif ($i -eq ($slides.Count - 1)) {
      $kicker = "CALL TO ACTION"
    } else {
      $kicker = "STEP {0:00}" -f ($i + 1)
    }

    $brandText = if ($metadata) { [string]$metadata.tags[0] } else { "AI WORKFLOW" }
    $pageText = "{0:00}/{1:00}" -f ($i + 1), $slides.Count
    $null = Add-Text $slide $brandText.ToUpperInvariant() 52 31 250 28 14 (Color 18 20 22) $true "Arial"
    $null = Add-Text $slide $pageText 398 31 68 28 14 (Color 18 20 22) $true "Arial"

    $timeText = "{0}s - {1}s" -f [int]$segment.start, [int]$segment.end
    $null = Add-Text $slide $kicker 82 124 210 28 16 (Color 102 214 166) $true "Arial"
    $null = Add-Text $slide $timeText 348 124 116 28 14 (Color 162 165 170) $true "Arial"

    $fontSize = Main-Font-Size $segment.text
    $null = Add-Text $slide ([string]$segment.text) 82 216 342 250 $fontSize (Color 247 247 247) $true

    $null = Add-Box $slide 82 590 64 6 (Color 102 214 166)
    $null = Add-Box $slide 154 590 42 6 (Color 236 178 74)
    $null = Add-Box $slide 204 590 26 6 (Color 85 144 255)

    $null = Add-Text $slide "VISUAL DIRECTION" 82 666 330 24 13 (Color 18 20 22) $true "Arial"
    $null = Add-Text $slide ([string]$segment.visual) 82 706 344 62 19 (Color 42 44 48) $false

    $null = Add-Text $slide "PRIVATE DRAFT / QA FIRST" 52 864 260 24 12 (Color 162 165 170) $true "Arial"
    $null = Add-Text $slide "daily-shorts-agent" 328 864 138 24 12 (Color 162 165 170) $true "Arial"

    $duration = [Math]::Max(2, [double]$segment.end - [double]$segment.start)
    $slide.SlideShowTransition.AdvanceOnTime = $msoTrue
    $slide.SlideShowTransition.AdvanceTime = $duration
  }

  $presentation.SaveAs($pptxPath)

  # CreateVideo(FileName, UseTimingsAndNarrations, DefaultSlideDuration, VertResolution, FramesPerSecond, Quality)
  $presentation.CreateVideo($mp4Path, $msoTrue, 4, 1080, 24, 85)

  $deadline = (Get-Date).AddMinutes(5)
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
    renderer = "powerpoint-com"
    generatedAt = (Get-Date).ToUniversalTime().ToString("o")
    pptxPath = $pptxPath
    videoPath = $mp4Path
    heroImagePath = $HeroImagePath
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
