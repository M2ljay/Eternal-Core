# Eternal Core 3.4.5: one of Steam's notifications in Core's look (quick_settings/core_notifications.py).
# 3.5.1 (Mark V, one toast system; docs/eternal/MARK-V-ACHIEVEMENTS.md): the compact pill. 270 to 420 Big Picture px wide,
# hugging its content; 12 px corners; rgba(11, 13, 18, 0.94) with a 1 px rgba(255, 255, 255, 0.12) border; a 4 px inset
# bar at the left in the toast's tone; a 36 px icon (the art when there is one, else Core's drawn marks: the Mark V
# micro orb for Core, a ringed chevron for a download, Jarvis's five voice bars, the trophy, the controller's picture
# from the PC or its glyph); a kicker line (ACHIEVEMENT UNLOCKED, RARE 6.1 %, CONTROLLER CONNECTED...) with the
# HARDCORE badge and the points, the title, and the line under it. Tones (payload "tone", src/coreToastStyle.ts): core,
# download, achievement and controller crimson #E0314A; jarvis cyan #39D0FF; hardcore #F5C451; controller-off slate
# #CBD5E1 with the picture dimmed and struck through; mastery the six-stone Infinity bar and hairline. The rarity tier
# (payload "tier", src/coreRarity.ts) sets an achievement's bar: Rare #F5C451, Ultra Rare crimson to #F5C451 with the
# same hairline, Mastered the Infinity stones. Placements: the four corners, Top center and Bottom center (the default),
# inside the lane a Steam panel leaves (payload lane_left / lane_right: a centred toast re-centres there).
# It lifts in once on arrival (220 ms, a slight overshoot; opacity only when Windows' animations are off), holds for the
# time the user chose for its category, and fades out. Hidden, never activated, click-through: it can never take focus
# from a game or from Big Picture.
# Folded in from Playhub Notifications 1.3.1, helpers/PlayhubNotificationsWpf.ps1, Copyright (c) 2026 LoZazaMastro,
# MIT licence (THIRD-PARTY-NOTICES.md): the window setup (extended styles, HTTRANSPARENT, MA_NOACTIVATE), the placement
# per position, the image loading and the enter/hold/exit timeline with its safety close. The themes are not carried.
param(
    [Parameter(Mandatory=$true)][string]$PayloadPath
)

$ErrorActionPreference = "Stop"
try {
    Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Xaml
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CoreToastWin32 {
    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_TRANSPARENT = 0x00000020;
    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int WS_EX_NOACTIVATE = 0x08000000;
    public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    public const uint SWP_NOMOVE = 0x0002;
    public const uint SWP_NOSIZE = 0x0001;
    public const uint SWP_NOACTIVATE = 0x0010;
    public const uint SWP_SHOWWINDOW = 0x0040;
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtr")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll", EntryPoint="SetWindowLongPtr")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr value);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromPoint(POINT pt, uint flags);
    [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    // 3.4.6 (queue 1): the primary screen's work area in physical pixels, whatever DPI WPF assumed.
    public static RECT PrimaryWork() {
        POINT origin; origin.X = 0; origin.Y = 0;
        MONITORINFO info = new MONITORINFO(); info.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
        IntPtr monitor = MonitorFromPoint(origin, 1);
        if (monitor == IntPtr.Zero || !GetMonitorInfo(monitor, ref info)) { RECT none = new RECT(); return none; }
        return info.rcWork;
    }
}
"@
} catch { exit 20 }
try { [void][CoreToastWin32]::SetProcessDpiAwarenessContext([IntPtr]::new(-4)) } catch {}

try { $Payload = Get-Content -LiteralPath $PayloadPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { exit 21 }


function Color([string]$Hex) { return [System.Windows.Media.ColorConverter]::ConvertFromString($Hex) }
function Brush([string]$Hex) { return [System.Windows.Media.SolidColorBrush]::new((Color $Hex)) }
# A linear gradient over $Hexes, evenly spaced; vertical (top to bottom) or horizontal (left to right).
function Gradient([string[]]$Hexes, [bool]$Vertical) {
    $g = [System.Windows.Media.LinearGradientBrush]::new()
    $g.StartPoint = [System.Windows.Point]::new(0, 0)
    $g.EndPoint = if ($Vertical) { [System.Windows.Point]::new(0, 1) } else { [System.Windows.Point]::new(1, 0) }
    for ($i = 0; $i -lt $Hexes.Count; $i++) { $g.GradientStops.Add([System.Windows.Media.GradientStop]::new((Color $Hexes[$i]), $i / [Math]::Max(1, $Hexes.Count - 1))) }
    return $g
}
function Ease([string]$Mode) { $e = [System.Windows.Media.Animation.CubicEase]::new(); $e.EasingMode = $Mode; return $e }
function Animate($Target, [System.Windows.DependencyProperty]$Property, [double]$From, [double]$To, [int]$Ms, [string]$Mode, [scriptblock]$Done = $null) {
    $a = [System.Windows.Media.Animation.DoubleAnimation]::new($From, $To, [TimeSpan]::FromMilliseconds($Ms))
    $a.EasingFunction = Ease $Mode
    $a.FillBehavior = [System.Windows.Media.Animation.FillBehavior]::HoldEnd
    if ($Done) { $a.Add_Completed($Done) }
    $Target.BeginAnimation($Property, $a)
}
function Glyph([string]$Kind) {
    switch ($Kind) {
        "achievement" { return [char]0xE7D0 }
        "message" { return [char]0xE8BD }
        "invite" { return [char]0xE8FA }
        "friend" { return [char]0xE716 }
        "download" { return [char]0xE896 }
        "screenshot" { return [char]0xE722 }
        "controller" { return [char]0xE7FC }
        "warning" { return [char]0xE7BA }
        "community" { return [char]0xE902 }
        default { return [char]0xE946 }
    }
}
function Bitmap([string]$Path) {
    if ([string]::IsNullOrWhiteSpace($Path) -or -not (Test-Path -LiteralPath $Path)) { return $null }
    try {
        $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Path).Path)
        $bitmap = [System.Windows.Media.Imaging.BitmapImage]::new()
        $bitmap.BeginInit(); $bitmap.CacheOption = "OnLoad"; $bitmap.StreamSource = [System.IO.MemoryStream]::new($bytes); $bitmap.EndInit(); $bitmap.Freeze()
        return $bitmap
    } catch { return $null }
}
function Picture($Source, [double]$Size, [string]$Stretch) {
    $img = [System.Windows.Controls.Image]::new(); $img.Source = $Source; $img.Width = $Size; $img.Height = $Size; $img.Stretch = $Stretch
    [System.Windows.Media.RenderOptions]::SetBitmapScalingMode($img, [System.Windows.Media.BitmapScalingMode]::HighQuality)
    return $img
}
function Text([string]$Value, [double]$Size, [string]$Hex, [bool]$Bold) {
    $t = [System.Windows.Controls.TextBlock]::new()
    $t.Text = $Value; $t.FontFamily = [System.Windows.Media.FontFamily]::new("Segoe UI Variable Text, Segoe UI"); $t.FontSize = $Size
    $t.Foreground = Brush $Hex; $t.TextTrimming = "CharacterEllipsis"; $t.TextWrapping = "NoWrap"
    if ($Bold) { $t.FontWeight = [System.Windows.FontWeights]::SemiBold }
    return $t
}
# Drawn marks: SVG geometry on a WPF canvas, scaled by a Viewbox. An SVG circle's stroke is centred on its radius; a WPF
# Ellipse draws its stroke inside its box, so the box grows by half the stroke.
function ShapePath([string]$Data, [string]$Fill, [string]$Stroke = "", [double]$Thick = 0) {
    $p = [System.Windows.Shapes.Path]::new(); $p.Data = [System.Windows.Media.Geometry]::Parse($Data)
    if ($Fill) { $p.Fill = Brush $Fill }
    if ($Stroke) { $p.Stroke = Brush $Stroke; $p.StrokeThickness = $Thick; $p.StrokeStartLineCap = "Round"; $p.StrokeEndLineCap = "Round"; $p.StrokeLineJoin = "Round" }
    return $p
}
function Circle([double]$Cx, [double]$Cy, [double]$R, [string]$Fill, [string]$Stroke = "", [double]$Thick = 0) {
    $e = [System.Windows.Shapes.Ellipse]::new(); $o = $R + $Thick / 2; $e.Width = 2 * $o; $e.Height = 2 * $o
    [System.Windows.Controls.Canvas]::SetLeft($e, $Cx - $o); [System.Windows.Controls.Canvas]::SetTop($e, $Cy - $o)
    if ($Fill) { $e.Fill = Brush $Fill }
    if ($Stroke) { $e.Stroke = Brush $Stroke; $e.StrokeThickness = $Thick }
    return $e
}
function Fit($Canvas, [double]$Size) { $v = [System.Windows.Controls.Viewbox]::new(); $v.Width = $Size; $v.Height = $Size; $v.Child = $Canvas; return $v }
function Board([double]$Side) { $c = [System.Windows.Controls.Canvas]::new(); $c.Width = $Side; $c.Height = $Side; return $c }

# 3.5.1: Core's Mark V micro orb, FAMILY_EMBLEMS.core.micro of src/coreMarkArt.ts (the brand master's art): the platinum
# bezel (r 83, 18 wide) and, scaled 1.66 about the centre, the three crimson reactor blades, the crimson ring and the
# white-hot core. tests/core3501-toasts.test.mjs checks these paths against the master.
$CoreOrbBlades = @(
    "M -8.22 -32.98 A 33.98 33.98 0 0 0 -32.67 9.37 L -22.36 6.41 A 23.26 23.26 0 0 1 -5.63 -22.57 Z",
    "M -24.45 23.61 A 33.98 33.98 0 0 0 24.45 23.61 L 16.73 16.16 A 23.26 23.26 0 0 1 -16.73 16.16 Z",
    "M 32.67 9.37 A 33.98 33.98 0 0 0 8.22 -32.98 L 5.63 -22.57 A 23.26 23.26 0 0 1 22.36 6.41 Z"
)
function CoreOrb([double]$Size) {
    $c = Board 256
    $c.Children.Add((Circle 128 128 83 "" "#FFDCE4EE" 18)) | Out-Null
    $heart = [System.Windows.Controls.Canvas]::new()
    $moves = [System.Windows.Media.TransformGroup]::new()
    $moves.Children.Add([System.Windows.Media.ScaleTransform]::new(1.66, 1.66)); $moves.Children.Add([System.Windows.Media.TranslateTransform]::new(128, 128))
    $heart.RenderTransform = $moves
    foreach ($d in $CoreOrbBlades) { $heart.Children.Add((ShapePath $d "#FFE0314A")) | Out-Null }
    $heart.Children.Add((Circle 0 0 13 "" "#FFE0314A" 3.6)) | Out-Null
    $heart.Children.Add((Circle 0 0 9 "#FFFFFFFF")) | Out-Null
    $c.Children.Add($heart) | Out-Null
    return Fit $c $Size
}
# Jarvis's voice core: five rounded cyan bars (the Jarvis micro heart's geometry, in Jarvis cyan #39D0FF).
function VoiceBars([double]$Size) {
    $c = Board 72
    foreach ($bar in @(@(7.6, 28, 16), @(19.6, 18, 36), @(31.6, 10, 52), @(43.6, 18, 36), @(55.6, 28, 16))) {
        $r = [System.Windows.Shapes.Rectangle]::new(); $r.Width = 8.8; $r.Height = $bar[2]; $r.RadiusX = 4.4; $r.RadiusY = 4.4; $r.Fill = Brush "#FF39D0FF"
        [System.Windows.Controls.Canvas]::SetLeft($r, $bar[0]); [System.Windows.Controls.Canvas]::SetTop($r, $bar[1]); $c.Children.Add($r) | Out-Null
    }
    return Fit $c $Size
}
# A download with no art: a platinum ring and a crimson chevron over a tray.
function DownloadMark([double]$Size) {
    $c = Board 64
    $c.Children.Add((Circle 32 32 26 "" "#FFDCE4EE" 4)) | Out-Null
    $c.Children.Add((ShapePath "M 32 17 L 32 37 M 23 29 L 32 38 L 41 29" "" "#FFE0314A" 4.5)) | Out-Null
    $c.Children.Add((ShapePath "M 21 45 L 43 45" "" "#FFE0314A" 4)) | Out-Null
    return Fit $c $Size
}
# The trophy: cup, handles, stem and base, in the tone's colour.
function Trophy([double]$Size, [string]$Hex) {
    $c = Board 64
    $c.Children.Add((ShapePath "M 20 10 H 44 V 24 A 12 12 0 0 1 20 24 Z" $Hex)) | Out-Null
    $c.Children.Add((ShapePath "M 20 14 H 12 C 12 24 16 28 21 29 M 44 14 H 52 C 52 24 48 28 43 29" "" $Hex 3.5)) | Out-Null
    $c.Children.Add((ShapePath "M 29 35 H 35 V 44 H 29 Z M 22 46 H 42 V 52 H 22 Z" $Hex)) | Out-Null
    return Fit $c $Size
}

$kind = [string]$Payload.kind
$tone = [string]$Payload.tone; if ([string]::IsNullOrWhiteSpace($tone)) { $tone = "core" }
$tier = [string]$Payload.tier
$title = [string]$Payload.title
$detail = if (-not [string]::IsNullOrWhiteSpace([string]$Payload.body)) { [string]$Payload.body } else { [string]$Payload.subtitle }
$kicker = [string]$Payload.kicker
$badge = [string]$Payload.badge
$points = 0; try { $points = [int]$Payload.points } catch { $points = 0 }
$duration = [Math]::Max(2000, [int]$Payload.duration_ms)
$position = [string]$Payload.position; if ([string]::IsNullOrWhiteSpace($position)) { $position = "bottom-center" }
# 3.4.6 (queue 1) and 3.5.1: a Steam panel open on one side (Quick Access on the right, the Steam menu on the left) is
# never under the toast: the toast stays in the lane the panel leaves (shares of the screen's width from
# core_notifications.py toast_lane), corner toasts keep their side and a centred toast re-centres in the lane.
$laneLeft = 0.0; $laneRight = 1.0
try { if ($null -ne $Payload.lane_left) { $laneLeft = [Math]::Min(0.5, [Math]::Max(0.0, [double]$Payload.lane_left)) } } catch {}
try { if ($null -ne $Payload.lane_right) { $laneRight = [Math]::Max(0.5, [Math]::Min(1.0, [double]$Payload.lane_right)) } } catch {}

# 3.4.20 (X22): the spec's sizes are Big Picture's CSS px; on the TV one of them is $px window units (1080 / 758). The
# window is the card plus $inner on every side (room for the card's soft shadow), and the card keeps 32 px from the
# screen's edges ($margin + 8). 3.5.1: the card hugs its content between 270 and 420 px.
$px = 1080 / 758
$inner = 40; $margin = 24
$edge = $margin + 8 - $inner
$minW = [Math]::Round(270 * $px); $maxW = [Math]::Round(420 * $px)
# 3.4.14 (3.4.13 tour 71): a bottom toast clears Big Picture's footer band, 44 of the TV's 758 CSS px.
$footerShare = 44 / 758
$window = [System.Windows.Window]::new()
$window.WindowStyle = "None"; $window.ResizeMode = "NoResize"; $window.ShowInTaskbar = $false; $window.ShowActivated = $false
$window.Topmost = $true; $window.AllowsTransparency = $true; $window.Background = [System.Windows.Media.Brushes]::Transparent
$window.Focusable = $false; $window.IsHitTestVisible = $false; $window.SizeToContent = "WidthAndHeight"; $window.WindowStartupLocation = "Manual"
$sw = [System.Windows.SystemParameters]::PrimaryScreenWidth; $sh = [System.Windows.SystemParameters]::PrimaryScreenHeight
$guessW = $maxW + 2 * $inner; $guessH = [Math]::Round(72 * $px) + 2 * $inner
$window.Left = if ($position -like "*left") { $laneLeft * $sw + $edge } elseif ($position -like "*center") { $laneLeft * $sw + (($laneRight - $laneLeft) * $sw - $guessW) / 2 } else { $laneRight * $sw - $guessW - $edge }
$window.Top = if ($position -like "top*") { $edge } else { $sh - $guessH - $edge - [Math]::Round($footerShare * $sh) }

# The tone's accent and the bar's brush. The rarity tier refines an achievement's bar (src/coreRarity.ts).
$Infinity = @("#FF38BDF8", "#FFB44CFF", "#FFE0314A", "#FFFF8A1F", "#FFF5C451", "#FF34D399")
$nova = $Payload.nova -eq $true -or $tone -eq "mastery" -or $tier -eq "mastered"
$accentHex = switch ($tone) { "jarvis" { "#FF39D0FF" } "hardcore" { "#FFF5C451" } "controller-off" { "#FFCBD5E1" } default { "#FFE0314A" } }
if (-not $nova -and $tier -eq "rare") { $accentHex = "#FFF5C451" }
if (-not $nova -and $tier -eq "progress") { $accentHex = "#FFCBD5E1" }
$barBrush = if ($nova) { Gradient $Infinity $true } elseif ($tier -eq "ultra") { Gradient @("#FFE0314A", "#FFF5C451") $true } else { Brush $accentHex }
$lineBrush = if ($nova) { Gradient $Infinity $false } elseif ($tier -eq "ultra") { Gradient @("#FFE0314A", "#FFF5C451") $false } else { Brush "#1FFFFFFF" }

# 3.5.1: rgba(11, 13, 18, 0.94), the 1 px rgba(255, 255, 255, 0.12) border (or the tier's hairline), 12 px corners.
# WPF cannot blur what is behind another window, so the "frost" is the 94 % obsidian alone.
$radius = [Math]::Round(12 * $px)
$card = [System.Windows.Controls.Border]::new()
$card.Margin = [System.Windows.Thickness]::new($inner); $card.Background = Brush "#F00B0D12"; $card.BorderBrush = $lineBrush
$card.BorderThickness = [System.Windows.Thickness]::new(1); $card.CornerRadius = [System.Windows.CornerRadius]::new($radius)
$card.MinWidth = $minW; $card.MaxWidth = $maxW
$shadow = [System.Windows.Media.Effects.DropShadowEffect]::new(); $shadow.Color = [System.Windows.Media.Colors]::Black; $shadow.Direction = 270
$shadow.ShadowDepth = [Math]::Round(18 * $px * 0.5); $shadow.BlurRadius = [Math]::Round(42 * $px * 0.6); $shadow.Opacity = .75; $card.Effect = $shadow
$window.Content = $card

# Columns: the bar's lane (18 px), the 36 px icon, a 12 px gap, the text, the right padding (16 px).
$grid = [System.Windows.Controls.Grid]::new()
foreach ($w in @((18 * $px), (36 * $px), (12 * $px), -1, (16 * $px))) { $c = [System.Windows.Controls.ColumnDefinition]::new(); $c.Width = if ($w -lt 0) { [System.Windows.GridLength]::new(1, "Star") } else { [System.Windows.GridLength]::new([Math]::Round($w)) }; $grid.ColumnDefinitions.Add($c) }
$grid.Margin = [System.Windows.Thickness]::new(0, [Math]::Round(11 * $px), 0, [Math]::Round(11 * $px))
$card.Child = $grid

# 3.5.1: the 4 px inset bar, rounded, 8 px in from the card's left edge and clear of its top and bottom.
$accent = [System.Windows.Controls.Border]::new(); $accent.Background = $barBrush; $accent.Width = [Math]::Max(3, [Math]::Round(4 * $px))
$accent.CornerRadius = [System.Windows.CornerRadius]::new([Math]::Round(2 * $px)); $accent.Margin = [System.Windows.Thickness]::new([Math]::Round(8 * $px), 0, 0, 0)
$accent.HorizontalAlignment = "Left"; $accent.VerticalAlignment = "Stretch"
[System.Windows.Controls.Grid]::SetColumn($accent, 0); $grid.Children.Add($accent) | Out-Null

# The 36 px icon tile: rgba(255, 255, 255, 0.06), 8 px corners.
$iconPx = [Math]::Round(36 * $px)
# 3.4.25 (AE3): the mastery shimmer, a soft radial glow behind the icon, played once with the arrival.
$shimmer = $null
if ($nova) {
    $shimmerPx = [Math]::Round(60 * $px)
    $glow = [System.Windows.Media.RadialGradientBrush]::new()
    $glow.GradientStops.Add([System.Windows.Media.GradientStop]::new((Color "#D9F5C451"), 0))
    $glow.GradientStops.Add([System.Windows.Media.GradientStop]::new((Color "#55B44CFF"), 0.45))
    $glow.GradientStops.Add([System.Windows.Media.GradientStop]::new((Color "#0038BDF8"), 1))
    $shimmer = [System.Windows.Shapes.Ellipse]::new(); $shimmer.Width = $shimmerPx; $shimmer.Height = $shimmerPx; $shimmer.Fill = $glow; $shimmer.Opacity = 0
    $shimmer.HorizontalAlignment = "Left"; $shimmer.VerticalAlignment = "Center"; $shimmer.IsHitTestVisible = $false
    $shimmer.Margin = [System.Windows.Thickness]::new([Math]::Round((18 + 18) * $px - $shimmerPx / 2), 0, 0, 0)
    $shimmer.RenderTransformOrigin = [System.Windows.Point]::new(0.5, 0.5); $shimmer.RenderTransform = [System.Windows.Media.ScaleTransform]::new(0.6, 0.6)
    [System.Windows.Controls.Grid]::SetColumn($shimmer, 0); [System.Windows.Controls.Grid]::SetColumnSpan($shimmer, 3); $grid.Children.Add($shimmer) | Out-Null
}
$tile = [System.Windows.Controls.Border]::new(); $tile.Width = $iconPx; $tile.Height = $iconPx; $tile.Background = Brush "#0FFFFFFF"; $tile.CornerRadius = [System.Windows.CornerRadius]::new([Math]::Round(8 * $px)); $tile.ClipToBounds = $true
$tile.VerticalAlignment = "Center"
[System.Windows.Controls.Grid]::SetColumn($tile, 1); $grid.Children.Add($tile) | Out-Null

# The icon: the toast's own art first (achievement badge, game art, avatar, the PC's controller picture), else Core's
# drawn mark for the tone, else the kind's glyph. 3.5.1 (Vonn, Mark V): Core's own toasts carry the Mark V micro orb.
$isCore = $title -match '^Core(\s|$|\u00B7)'
$markPx = [Math]::Round(26 * $px)
$artSource = Bitmap ([string]$Payload.image)
$icon = $null
try {
    if ($artSource -and $tone -eq "controller-off") {
        # Disconnected: the same picture, grey and dimmed (its own alpha kept as the mask), struck through in slate.
        $gray = [System.Windows.Media.Imaging.FormatConvertedBitmap]::new($artSource, [System.Windows.Media.PixelFormats]::Gray8, $null, 0)
        $icon = [System.Windows.Controls.Grid]::new()
        $pic = Picture $gray $iconPx "Uniform"; $pic.OpacityMask = [System.Windows.Media.ImageBrush]::new($artSource); $pic.Opacity = 0.45
        $icon.Children.Add($pic) | Out-Null
        $slash = [System.Windows.Shapes.Line]::new(); $slash.X1 = $iconPx * 0.18; $slash.Y1 = $iconPx * 0.82; $slash.X2 = $iconPx * 0.82; $slash.Y2 = $iconPx * 0.18
        $slash.Stroke = Brush "#FFCBD5E1"; $slash.StrokeThickness = [Math]::Max(2, [Math]::Round(2 * $px)); $slash.StrokeStartLineCap = "Round"; $slash.StrokeEndLineCap = "Round"
        $icon.Children.Add($slash) | Out-Null
    } elseif ($artSource) {
        $icon = Picture $artSource $iconPx $(if ($tone -like "controller*") { "Uniform" } else { "UniformToFill" })
    } elseif ($tone -eq "jarvis") { $icon = VoiceBars $markPx }
    elseif ($tone -eq "download") { $icon = DownloadMark $markPx }
    elseif ($tone -eq "achievement" -or $tone -eq "hardcore" -or $tone -eq "mastery") { $icon = Trophy $markPx $(if ($nova) { "#FFF5F7FA" } else { $accentHex }) }
    elseif ($isCore -or ($tone -eq "core" -and $kind -eq "system")) { $icon = CoreOrb $markPx }
} catch { $icon = $null }
if ($icon) { $icon.HorizontalAlignment = "Center"; $icon.VerticalAlignment = "Center"; $tile.Child = $icon } else {
    $g = [System.Windows.Controls.TextBlock]::new(); $g.Text = [string](Glyph $kind); $g.FontFamily = [System.Windows.Media.FontFamily]::new("Segoe Fluent Icons, Segoe MDL2 Assets")
    $g.FontSize = [Math]::Round(17 * $px); $g.Foreground = Brush $(if ($kind -eq "warning") { "#FFE0314A" } elseif ($tone -eq "controller-off") { "#FFCBD5E1" } else { "#FFD6DCE4" }); $g.HorizontalAlignment = "Center"; $g.VerticalAlignment = "Center"; $tile.Child = $g
}

# Text: the kicker row (10.5 px, the accent; the HARDCORE badge and the points beside it), the title 13.5 px bold
# #F5F7FA, the line under it 11.5 px #9AA3AE.
$stack = [System.Windows.Controls.StackPanel]::new(); $stack.VerticalAlignment = "Center"
[System.Windows.Controls.Grid]::SetColumn($stack, 3); $grid.Children.Add($stack) | Out-Null
if (-not [string]::IsNullOrWhiteSpace($kicker) -or -not [string]::IsNullOrWhiteSpace($badge) -or $points -gt 0) {
    $row = [System.Windows.Controls.StackPanel]::new(); $row.Orientation = "Horizontal"; $row.Margin = [System.Windows.Thickness]::new(0, 0, 0, [Math]::Round(2 * $px))
    if (-not [string]::IsNullOrWhiteSpace($badge)) {
        $pill = [System.Windows.Controls.Border]::new(); $pill.BorderBrush = Brush "#FFF5C451"; $pill.BorderThickness = [System.Windows.Thickness]::new(1)
        $pill.CornerRadius = [System.Windows.CornerRadius]::new([Math]::Round(8 * $px)); $pill.Padding = [System.Windows.Thickness]::new([Math]::Round(5 * $px), 0, [Math]::Round(5 * $px), 0)
        $pill.Margin = [System.Windows.Thickness]::new(0, 0, [Math]::Round(6 * $px), 0); $pill.VerticalAlignment = "Center"
        $b = Text $badge.ToUpperInvariant() ([Math]::Round(9.5 * $px, 1)) "#FFF5C451" $true; $b.FontWeight = [System.Windows.FontWeights]::Bold; $pill.Child = $b
        $row.Children.Add($pill) | Out-Null
    }
    if (-not [string]::IsNullOrWhiteSpace($kicker)) {
        $k = Text $kicker.ToUpperInvariant() ([Math]::Round(10.5 * $px, 1)) $(if ($nova) { "#FFF5F7FA" } else { $accentHex }) $true; $k.VerticalAlignment = "Center"
        $row.Children.Add($k) | Out-Null
    }
    if ($points -gt 0) {
        $p = Text ("+" + $points) ([Math]::Round(10.5 * $px, 1)) "#FFF5C451" $true; $p.Margin = [System.Windows.Thickness]::new([Math]::Round(6 * $px), 0, 0, 0); $p.VerticalAlignment = "Center"
        $row.Children.Add($p) | Out-Null
    }
    $stack.Children.Add($row) | Out-Null
}
$head = Text $title ([Math]::Round(13.5 * $px, 1)) "#FFF5F7FA" $true; $head.FontWeight = [System.Windows.FontWeights]::Bold
$stack.Children.Add($head) | Out-Null
if (-not [string]::IsNullOrWhiteSpace($detail)) { $d = Text $detail ([Math]::Round(11.5 * $px, 1)) "#FF9AA3AE" $false; $d.Margin = [System.Windows.Thickness]::new(0, [Math]::Round(2 * $px), 0, 0); $stack.Children.Add($d) | Out-Null }

# 3.4.20 (X22): the arrival: from 18 px below (above, for a top toast) and 95 % size to its place over 220 ms with a
# slight overshoot (WPF's BackEase), opacity over 180 ms. With Windows' animations off (reduced motion), opacity only. It
# plays once, when the toast arrives; the exit fades and slips back a little the way it came.
$motion = $true; try { $motion = [System.Windows.SystemParameters]::ClientAreaAnimation } catch {}
$slide = [System.Windows.Media.TranslateTransform]::new(0, 0); $grow = [System.Windows.Media.ScaleTransform]::new(1, 1)
$card.RenderTransformOrigin = [System.Windows.Point]::new(0.5, 0.5)
$moves = [System.Windows.Media.TransformGroup]::new(); $moves.Children.Add($grow); $moves.Children.Add($slide); $card.RenderTransform = $moves
$dy = if ($position -like "top*") { -18 * $px } else { 18 * $px }

$script:closed = $false
function Close-Toast { if ($script:closed) { return }; $script:closed = $true; try { $window.Close() } catch {}; try { $window.Dispatcher.BeginInvokeShutdown("Background") } catch {} }

$window.Add_SourceInitialized({
    try {
        $hwnd = [System.Windows.Interop.WindowInteropHelper]::new($window).Handle
        $style = [CoreToastWin32]::GetWindowLongPtr($hwnd, [CoreToastWin32]::GWL_EXSTYLE).ToInt64() -bor [CoreToastWin32]::WS_EX_TRANSPARENT -bor [CoreToastWin32]::WS_EX_TOOLWINDOW -bor [CoreToastWin32]::WS_EX_NOACTIVATE
        [void][CoreToastWin32]::SetWindowLongPtr($hwnd, [CoreToastWin32]::GWL_EXSTYLE, [IntPtr]::new($style))
        [void][CoreToastWin32]::SetWindowPos($hwnd, [CoreToastWin32]::HWND_TOPMOST, 0, 0, 0, 0, [CoreToastWin32]::SWP_NOMOVE -bor [CoreToastWin32]::SWP_NOSIZE -bor [CoreToastWin32]::SWP_NOACTIVATE -bor [CoreToastWin32]::SWP_SHOWWINDOW)
        $source = [System.Windows.Interop.HwndSource]::FromHwnd($hwnd)
        $script:hook = [System.Windows.Interop.HwndSourceHook]{
            param([IntPtr]$h, [int]$msg, [IntPtr]$wp, [IntPtr]$lp, [ref]$handled)
            if ($msg -eq 0x0084) { $handled.Value = $true; return [IntPtr](-1) } # HTTRANSPARENT
            if ($msg -eq 0x0021) { $handled.Value = $true; return [IntPtr](3) }  # MA_NOACTIVATE
            return [IntPtr]::Zero
        }
        $source.AddHook($script:hook)
    } catch {}
})

$enterMs = 220; $fadeMs = 180; $exitMs = 280
$card.Opacity = 0
$window.Show()
# 3.4.6 (queue 1: cards cut off at the right edge): WPF placed the window in its own units, which do not match the
# screen when the process's DPI awareness changed after WPF started. Placed again in physical pixels inside the primary
# screen's work area, from the window's real size (3.5.1: the pill's own width), before the card fades in.
function Place-Toast {
    try {
        $hwnd = [System.Windows.Interop.WindowInteropHelper]::new($window).Handle
        $work = [CoreToastWin32]::PrimaryWork()
        $rect = New-Object CoreToastWin32+RECT
        if ($hwnd -eq [IntPtr]::Zero -or ($work.Right - $work.Left) -le 0 -or -not [CoreToastWin32]::GetWindowRect($hwnd, [ref]$rect)) { return }
        $w = $rect.Right - $rect.Left; $h = $rect.Bottom - $rect.Top
        $scale = 1.0
        try { $scale = [Math]::Max(1.0, [System.Windows.PresentationSource]::FromVisual($window).CompositionTarget.TransformToDevice.M11) } catch {}
        $gap = [int][Math]::Round($edge * $scale)
        $workW = $work.Right - $work.Left; $workH = $work.Bottom - $work.Top
        if ($w -gt $workW + 2 * [int][Math]::Round($inner * $scale)) { return }
        $laneL = $work.Left + [int][Math]::Round($laneLeft * $workW); $laneR = $work.Left + [int][Math]::Round($laneRight * $workW)
        $x = if ($position -like "*left") { $laneL + $gap } elseif ($position -like "*center") { $laneL + [int](($laneR - $laneL - $w) / 2) } else { $laneR - $w - $gap }
        $footer = [int][Math]::Round($footerShare * $workH)
        $y = if ($position -like "top*") { $work.Top + $gap } else { $work.Bottom - $h - $gap - $footer }
        [void][CoreToastWin32]::SetWindowPos($hwnd, [CoreToastWin32]::HWND_TOPMOST, $x, $y, 0, 0, [CoreToastWin32]::SWP_NOSIZE -bor [CoreToastWin32]::SWP_NOACTIVATE)
    } catch {}
}
Place-Toast
Animate $card ([System.Windows.UIElement]::OpacityProperty) 0 1 $fadeMs "EaseOut"
if ($motion) {
    $lift = [System.Windows.Media.Animation.DoubleAnimation]::new($dy, 0, [TimeSpan]::FromMilliseconds($enterMs))
    $back = [System.Windows.Media.Animation.BackEase]::new(); $back.EasingMode = "EaseOut"; $back.Amplitude = 0.3; $lift.EasingFunction = $back
    $slide.BeginAnimation([System.Windows.Media.TranslateTransform]::YProperty, $lift)
    foreach ($axis in @([System.Windows.Media.ScaleTransform]::ScaleXProperty, [System.Windows.Media.ScaleTransform]::ScaleYProperty)) {
        $size = [System.Windows.Media.Animation.DoubleAnimation]::new(0.95, 1, [TimeSpan]::FromMilliseconds($enterMs)); $size.EasingFunction = $back
        $grow.BeginAnimation($axis, $size)
    }
    # 3.4.25 (AE3): the mastery shimmer swells and fades once (~0.9 s) as the card arrives.
    if ($shimmer) {
        $glowIn = [System.Windows.Media.Animation.DoubleAnimationUsingKeyFrames]::new()
        $glowIn.KeyFrames.Add([System.Windows.Media.Animation.LinearDoubleKeyFrame]::new(0, [System.Windows.Media.Animation.KeyTime]::FromTimeSpan([TimeSpan]::FromMilliseconds(0)))) | Out-Null
        $glowIn.KeyFrames.Add([System.Windows.Media.Animation.LinearDoubleKeyFrame]::new(1, [System.Windows.Media.Animation.KeyTime]::FromTimeSpan([TimeSpan]::FromMilliseconds(260)))) | Out-Null
        $glowIn.KeyFrames.Add([System.Windows.Media.Animation.LinearDoubleKeyFrame]::new(0, [System.Windows.Media.Animation.KeyTime]::FromTimeSpan([TimeSpan]::FromMilliseconds(900)))) | Out-Null
        $glowIn.BeginTime = [TimeSpan]::FromMilliseconds(120)
        $shimmer.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $glowIn)
        foreach ($axis in @([System.Windows.Media.ScaleTransform]::ScaleXProperty, [System.Windows.Media.ScaleTransform]::ScaleYProperty)) {
            $swell = [System.Windows.Media.Animation.DoubleAnimation]::new(0.6, 1.45, [TimeSpan]::FromMilliseconds(900)); $swell.BeginTime = [TimeSpan]::FromMilliseconds(120); $swell.EasingFunction = Ease "EaseOut"
            $shimmer.RenderTransform.BeginAnimation($axis, $swell)
        }
        # 3.5.1: the Infinity snap: the six stones sweep once down the bar as the card settles.
        try {
            $sweep = [System.Windows.Media.TranslateTransform]::new(0, -1); $barBrush.RelativeTransform = $sweep
            $snap = [System.Windows.Media.Animation.DoubleAnimation]::new(-1, 0, [TimeSpan]::FromMilliseconds(900)); $snap.BeginTime = [TimeSpan]::FromMilliseconds(160); $snap.EasingFunction = Ease "EaseOut"
            $sweep.BeginAnimation([System.Windows.Media.TranslateTransform]::YProperty, $snap)
        } catch {}
    }
}

$hold = [Math]::Max(400, $duration - $enterMs - $exitMs)
$exit = [System.Windows.Threading.DispatcherTimer]::new(); $exit.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold)
$exit.Add_Tick({
    $exit.Stop()
    if ($motion) { Animate $slide ([System.Windows.Media.TranslateTransform]::YProperty) 0 ($dy / 2) $exitMs "EaseIn" }
    Animate $card ([System.Windows.UIElement]::OpacityProperty) 1 0 $exitMs "EaseIn" { Close-Toast }
})
$exit.Start()
$safety = [System.Windows.Threading.DispatcherTimer]::new(); $safety.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold + $exitMs + 2000)
$safety.Add_Tick({ $safety.Stop(); Close-Toast }); $safety.Start()
[System.Windows.Threading.Dispatcher]::Run()
exit 0
