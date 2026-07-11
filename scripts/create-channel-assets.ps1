param(
  [string]$OutDir = "assets/channel"
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$output = Join-Path $root $OutDir
New-Item -ItemType Directory -Force -Path $output | Out-Null

function ColorRgb($r, $g, $b) {
  return [System.Drawing.Color]::FromArgb([int]$r, [int]$g, [int]$b)
}

function BrushRgb($r, $g, $b) {
  return New-Object System.Drawing.SolidBrush (ColorRgb $r $g $b)
}

function PenRgb($r, $g, $b, $w = 1) {
  return New-Object System.Drawing.Pen (ColorRgb $r $g $b), $w
}

function Save-Png($bitmap, $path) {
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Add-Text($graphics, $text, $fontName, $size, $style, $brush, $x, $y, $w, $h, $align = "Near") {
  $font = New-Object System.Drawing.Font($fontName, [single]$size, $style, [System.Drawing.GraphicsUnit]::Pixel)
  $format = New-Object System.Drawing.StringFormat
  $format.Alignment = [System.Drawing.StringAlignment]::$align
  $format.LineAlignment = [System.Drawing.StringAlignment]::Near
  $rect = New-Object System.Drawing.RectangleF([single]$x, [single]$y, [single]$w, [single]$h)
  $graphics.DrawString($text, $font, $brush, $rect, $format)
  $font.Dispose()
  $format.Dispose()
}

function Draw-Brand-Mark($graphics, $cx, $cy, $scale) {
  $darkBrush = BrushRgb 8 10 14
  $greenBrush = BrushRgb 95 255 177
  $amberBrush = BrushRgb 255 189 74
  $whiteBrush = BrushRgb 246 250 255
  $greenPen = PenRgb 95 255 177 ([single](8 * $scale))
  $amberPen = PenRgb 255 189 74 ([single](7 * $scale))
  $whitePen = PenRgb 246 250 255 ([single](5 * $scale))

  $diameter = [single](250 * $scale)
  $x = [single]($cx - $diameter / 2)
  $y = [single]($cy - $diameter / 2)
  $graphics.FillEllipse($darkBrush, $x, $y, $diameter, $diameter)
  $graphics.DrawEllipse($greenPen, $x + 7 * $scale, $y + 7 * $scale, $diameter - 14 * $scale, $diameter - 14 * $scale)

  $play = New-Object System.Drawing.Drawing2D.GraphicsPath
  $play.AddPolygon(@(
    (New-Object System.Drawing.PointF([single]($cx - 38 * $scale), [single]($cy - 58 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx - 38 * $scale), [single]($cy + 58 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx + 64 * $scale), [single]($cy)))
  ))
  $graphics.FillPath($whiteBrush, $play)
  $play.Dispose()

  $points = @(
    (New-Object System.Drawing.PointF([single]($cx - 95 * $scale), [single]($cy + 74 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx - 48 * $scale), [single]($cy + 42 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx - 8 * $scale), [single]($cy + 54 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx + 38 * $scale), [single]($cy + 12 * $scale))),
    (New-Object System.Drawing.PointF([single]($cx + 92 * $scale), [single]($cy - 72 * $scale)))
  )
  $graphics.DrawLines($amberPen, $points)
  foreach ($point in $points) {
    $graphics.FillEllipse($greenBrush, $point.X - 7 * $scale, $point.Y - 7 * $scale, 14 * $scale, 14 * $scale)
  }

  $darkBrush.Dispose()
  $greenBrush.Dispose()
  $amberBrush.Dispose()
  $whiteBrush.Dispose()
  $greenPen.Dispose()
  $amberPen.Dispose()
  $whitePen.Dispose()
}

function New-Banner($path) {
  $w = 2560
  $h = 1440
  $bitmap = New-Object System.Drawing.Bitmap($w, $h)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point($w, $h)),
    (ColorRgb 7 8 12),
    (ColorRgb 16 23 31)
  )
  $graphics.FillRectangle($bg, 0, 0, $w, $h)
  $bg.Dispose()

  $gridPen = PenRgb 38 49 59 2
  for ($x = 0; $x -lt $w; $x += 120) { $graphics.DrawLine($gridPen, $x, 0, $x + 420, $h) }
  for ($y = 120; $y -lt $h; $y += 120) { $graphics.DrawLine($gridPen, 0, $y, $w, $y - 380) }
  $gridPen.Dispose()

  $safeX = 507
  $safeY = 423
  $safeW = 1546
  $safeH = 423

  $glowPoints = [System.Drawing.Point[]]@(
    (New-Object System.Drawing.Point(1730, 260)),
    (New-Object System.Drawing.Point(2320, 620)),
    (New-Object System.Drawing.Point(1880, 1180)),
    (New-Object System.Drawing.Point(1320, 860))
  )
  $glowBrush = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPoints)
  $glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(120, 95, 255, 177)
  $glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 95, 255, 177))
  $graphics.FillRectangle($glowBrush, 0, 0, $w, $h)
  $glowBrush.Dispose()

  $panelBrush = [System.Drawing.Color]::FromArgb(150, 5, 7, 10)
  $panel = New-Object System.Drawing.SolidBrush($panelBrush)
  $graphics.FillRectangle($panel, $safeX - 44, $safeY - 56, $safeW + 88, $safeH + 112)
  $panel.Dispose()

  Draw-Brand-Mark $graphics ($safeX + 170) ($safeY + 210) 0.92

  $white = BrushRgb 245 249 255
  $muted = BrushRgb 168 181 194
  $green = BrushRgb 95 255 177
  $amber = BrushRgb 255 189 74

  Add-Text $graphics "AI SHORTS LAB" "Arial" 104 ([System.Drawing.FontStyle]::Bold) $white ($safeX + 360) ($safeY + 70) 980 130
  Add-Text $graphics "HOOK. PAYOFF. LOOP." "Arial" 52 ([System.Drawing.FontStyle]::Bold) $green ($safeX + 368) ($safeY + 200) 910 76
  Add-Text $graphics "Retention-first AI video experiments" "Arial" 40 ([System.Drawing.FontStyle]::Regular) $muted ($safeX + 370) ($safeY + 286) 980 64

  $curvePen = PenRgb 255 189 74 12
  $curvePoints = @(
    (New-Object System.Drawing.PointF([single]($safeX + 1160), [single]($safeY + 320))),
    (New-Object System.Drawing.PointF([single]($safeX + 1275), [single]($safeY + 288))),
    (New-Object System.Drawing.PointF([single]($safeX + 1390), [single]($safeY + 205))),
    (New-Object System.Drawing.PointF([single]($safeX + 1515), [single]($safeY + 110)))
  )
  $graphics.DrawCurve($curvePen, $curvePoints, 0.45)
  foreach ($point in $curvePoints) {
    $graphics.FillEllipse($green, $point.X - 13, $point.Y - 13, 26, 26)
  }
  $curvePen.Dispose()

  $white.Dispose()
  $muted.Dispose()
  $green.Dispose()
  $amber.Dispose()

  Save-Png $bitmap $path
  $graphics.Dispose()
  $bitmap.Dispose()
}

function New-Avatar($path) {
  $size = 800
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point($size, $size)),
    (ColorRgb 7 8 12),
    (ColorRgb 18 27 34)
  )
  $graphics.FillRectangle($bg, 0, 0, $size, $size)
  $bg.Dispose()

  Draw-Brand-Mark $graphics 400 330 1.78

  $white = BrushRgb 245 249 255
  $green = BrushRgb 95 255 177
  Add-Text $graphics "AI" "Arial" 92 ([System.Drawing.FontStyle]::Bold) $white 235 565 330 90 "Center"
  Add-Text $graphics "SHORTS LAB" "Arial" 34 ([System.Drawing.FontStyle]::Bold) $green 190 665 420 48 "Center"
  $white.Dispose()
  $green.Dispose()

  Save-Png $bitmap $path
  $graphics.Dispose()
  $bitmap.Dispose()
}

$bannerPath = Join-Path $output "ai-shorts-lab-banner-2560x1440.png"
$avatarPath = Join-Path $output "ai-shorts-lab-avatar-800x800.png"

New-Banner $bannerPath
New-Avatar $avatarPath

[ordered]@{
  status = "OK"
  banner = $bannerPath
  avatar = $avatarPath
} | ConvertTo-Json
