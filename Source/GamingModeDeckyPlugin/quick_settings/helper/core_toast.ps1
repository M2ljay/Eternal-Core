# Eternal Core 3.4.5: one of Steam's notifications in Core's look (quick_settings/core_notifications.py).
# 3.4.20 (X22, Gemini's toast spec): a 340 px (Big Picture px) frosted obsidian card, 7 px corners, a 3 px full-height
# crimson bar at its left edge (replacing 3.4.18's top hairline), a 34 px contextual icon tile (the art: achievement icon,
# avatar, game icon; Core's arc reactor for Core's own toasts; a glyph otherwise), the title bold in near-white and the
# line under it in steel. It lifts in once on arrival (220 ms, a slight overshoot; opacity only when Windows' animations
# are off), holds for the time the user chose for its category, and fades out. Hidden, never activated, click-through: it
# can never take focus from a game or from Big Picture.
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

function Brush([string]$Hex) { return [System.Windows.Media.SolidColorBrush]::new([System.Windows.Media.ColorConverter]::ConvertFromString($Hex)) }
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
function Load-Image([string]$Path, [double]$Size) {
    if ([string]::IsNullOrWhiteSpace($Path) -or -not (Test-Path -LiteralPath $Path)) { return $null }
    try {
        $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Path).Path)
        $bitmap = [System.Windows.Media.Imaging.BitmapImage]::new()
        $bitmap.BeginInit(); $bitmap.CacheOption = "OnLoad"; $bitmap.StreamSource = [System.IO.MemoryStream]::new($bytes); $bitmap.EndInit(); $bitmap.Freeze()
        $img = [System.Windows.Controls.Image]::new(); $img.Source = $bitmap; $img.Width = $Size; $img.Height = $Size; $img.Stretch = "UniformToFill"
        [System.Windows.Media.RenderOptions]::SetBitmapScalingMode($img, [System.Windows.Media.BitmapScalingMode]::HighQuality)
        return $img
    } catch { return $null }
}
function Text([string]$Value, [double]$Size, [string]$Hex, [bool]$Bold) {
    $t = [System.Windows.Controls.TextBlock]::new()
    $t.Text = $Value; $t.FontFamily = [System.Windows.Media.FontFamily]::new("Segoe UI Variable Text, Segoe UI"); $t.FontSize = $Size
    $t.Foreground = Brush $Hex; $t.TextTrimming = "CharacterEllipsis"; $t.TextWrapping = "NoWrap"
    if ($Bold) { $t.FontWeight = [System.Windows.FontWeights]::SemiBold }
    return $t
}

$kind = [string]$Payload.kind
$title = [string]$Payload.title
$detail = if (-not [string]::IsNullOrWhiteSpace([string]$Payload.body)) { [string]$Payload.body } else { [string]$Payload.subtitle }
$duration = [Math]::Max(2000, [int]$Payload.duration_ms)
$position = [string]$Payload.position; if ([string]::IsNullOrWhiteSpace($position)) { $position = "bottom-right" }
# 3.4.6 (queue 1): a Steam panel open on the toast's side (Quick Access on the right, the Steam menu on the left) never
# has the toast over it. 3.5 (3.4.9 tour 69: moved to the middle of the edge, the toast sat over Home's cover row): it
# keeps its corner and steps in just past the panel ($inset, a share of the screen's width: Quick Access with its rail
# about 26 %, the Steam menu about 18 %).
$avoid = [string]$Payload.avoid
$inset = 0.0
if ($avoid -eq "right" -and $position -like "*right") { $inset = 0.26 } elseif ($avoid -eq "left" -and $position -like "*left") { $inset = 0.18 }

# 3.5 (tour 69): tighter to the corner (24 px from the edges, was 40) and a slimmer card.
# 3.4.20 (X22): the spec's sizes are Big Picture's CSS px; on the TV one of them is $px window units (1080 / 758). The
# card is 340 x 64 of them; the window is the card plus $inner on every side, room for the card's soft shadow
# (0 18 42 at 75%), and the card's edge keeps its 3.5 distance from the screen's edges ($margin + 8).
$px = 1080 / 758
$cardW = [Math]::Round(340 * $px); $cardH = [Math]::Round(64 * $px); $inner = 40
$W = $cardW + 2 * $inner; $H = $cardH + 2 * $inner; $margin = 24
$edge = $margin + 8 - $inner
# 3.4.14 (3.4.13 tour 71: bottom right, the card sat over the footer's hints, OPTIONS / SELECT / BACK): a bottom toast
# clears Big Picture's footer band, 44 of the TV's 758 CSS px (the hints' 41 px and a little air), as a share of the
# screen's height so it holds at any resolution; the right and left margins stay $margin.
$footerShare = 44 / 758
$window = [System.Windows.Window]::new()
$window.WindowStyle = "None"; $window.ResizeMode = "NoResize"; $window.ShowInTaskbar = $false; $window.ShowActivated = $false
$window.Topmost = $true; $window.AllowsTransparency = $true; $window.Background = [System.Windows.Media.Brushes]::Transparent
$window.Focusable = $false; $window.IsHitTestVisible = $false; $window.Width = $W; $window.Height = $H; $window.WindowStartupLocation = "Manual"
$sw = [System.Windows.SystemParameters]::PrimaryScreenWidth; $sh = [System.Windows.SystemParameters]::PrimaryScreenHeight
$window.Left = if ($position -like "*left") { $edge + $inset * $sw } elseif ($position -like "*center") { ($sw - $W) / 2 } else { $sw - $W - $edge - $inset * $sw }
$window.Top = if ($position -like "top*") { $edge } else { $sh - $H - $edge - [Math]::Round($footerShare * $sh) }

# 3.4.20 (X22): rgba(12, 14, 18, 0.92) with a 1 px rgba(255, 255, 255, 0.1) border, 7 px corners, the soft drop shadow.
# WPF cannot blur what is behind another window, so the "frost" is the 92 % obsidian alone.
$radius = [Math]::Round(7 * $px)
$card = [System.Windows.Controls.Border]::new()
$card.Margin = [System.Windows.Thickness]::new($inner); $card.Background = Brush "#EB0C0E12"; $card.BorderBrush = Brush "#1AFFFFFF"
$card.BorderThickness = [System.Windows.Thickness]::new(1); $card.CornerRadius = [System.Windows.CornerRadius]::new($radius)
$shadow = [System.Windows.Media.Effects.DropShadowEffect]::new(); $shadow.Color = [System.Windows.Media.Colors]::Black; $shadow.Direction = 270
$shadow.ShadowDepth = [Math]::Round(18 * $px * 0.5); $shadow.BlurRadius = [Math]::Round(42 * $px * 0.6); $shadow.Opacity = .75; $card.Effect = $shadow
$window.Content = $card

# Columns: the bar and the left padding (18 px), the 34 px icon, a 12 px gap, the text, the right padding (16 px).
$grid = [System.Windows.Controls.Grid]::new()
foreach ($w in @((18 * $px), (34 * $px), (12 * $px), -1, (16 * $px))) { $c = [System.Windows.Controls.ColumnDefinition]::new(); $c.Width = if ($w -lt 0) { [System.Windows.GridLength]::new(1, "Star") } else { [System.Windows.GridLength]::new([Math]::Round($w)) }; $grid.ColumnDefinitions.Add($c) }
$card.Child = $grid
# The card's corners clip what is inside it (the bar runs the full height and follows the rounded left edge).
$grid.Add_SizeChanged({ try { $grid.Clip = [System.Windows.Media.RectangleGeometry]::new([System.Windows.Rect]::new(0, 0, $grid.ActualWidth, $grid.ActualHeight), [Math]::Max(0, $radius - 1), [Math]::Max(0, $radius - 1)) } catch {} })

# 3.4.20 (X22): Core's crimson accent is a 3 px bar down the whole left edge (3.4.13's top hairline is gone).
$accent = [System.Windows.Controls.Border]::new(); $accent.Background = Brush "#FFE0314A"; $accent.Width = [Math]::Max(3, [Math]::Round(3 * $px))
$accent.HorizontalAlignment = "Left"; $accent.VerticalAlignment = "Stretch"
[System.Windows.Controls.Grid]::SetColumn($accent, 0); $grid.Children.Add($accent) | Out-Null

# The 34 px icon tile: rgba(255, 255, 255, 0.06), 6 px corners.
$iconPx = [Math]::Round(34 * $px)
$tile = [System.Windows.Controls.Border]::new(); $tile.Width = $iconPx; $tile.Height = $iconPx; $tile.Background = Brush "#0FFFFFFF"; $tile.CornerRadius = [System.Windows.CornerRadius]::new([Math]::Round(6 * $px)); $tile.ClipToBounds = $true
$tile.VerticalAlignment = "Center"
[System.Windows.Controls.Grid]::SetColumn($tile, 1); $grid.Children.Add($tile) | Out-Null
# Core's own toasts (Core's title, from Core and its plugins) carry Core's arc reactor: a platinum ring, a crimson ring
# inside it and a white core.
function Reactor([double]$Size) {
    $g = [System.Windows.Controls.Grid]::new(); $g.Width = $Size; $g.Height = $Size
    $outer = [System.Windows.Shapes.Ellipse]::new(); $outer.Width = $Size; $outer.Height = $Size; $outer.Stroke = Brush "#FFD6DCE4"; $outer.StrokeThickness = [Math]::Max(1.5, $Size * 0.08)
    $ring = [System.Windows.Shapes.Ellipse]::new(); $ring.Width = $Size * 0.62; $ring.Height = $Size * 0.62; $ring.Stroke = Brush "#FFE0314A"; $ring.StrokeThickness = [Math]::Max(2, $Size * 0.12)
    $heart = [System.Windows.Shapes.Ellipse]::new(); $heart.Width = $Size * 0.24; $heart.Height = $Size * 0.24; $heart.Fill = Brush "#FFFFFFFF"
    foreach ($e in @($outer, $ring, $heart)) { $e.HorizontalAlignment = "Center"; $e.VerticalAlignment = "Center"; $g.Children.Add($e) | Out-Null }
    return $g
}
$isCore = $title -match '^Core(\s|$|\u00B7)'
$art = Load-Image ([string]$Payload.image) $iconPx
if ($art) { $tile.Child = $art } elseif ($isCore) { $r = Reactor ([Math]::Round(22 * $px)); $r.HorizontalAlignment = "Center"; $r.VerticalAlignment = "Center"; $tile.Child = $r } else {
    $g = [System.Windows.Controls.TextBlock]::new(); $g.Text = [string](Glyph $kind); $g.FontFamily = [System.Windows.Media.FontFamily]::new("Segoe Fluent Icons, Segoe MDL2 Assets")
    $g.FontSize = [Math]::Round(17 * $px); $g.Foreground = Brush $(if ($kind -eq "warning") { "#FFE0314A" } else { "#FFD6DCE4" }); $g.HorizontalAlignment = "Center"; $g.VerticalAlignment = "Center"; $tile.Child = $g
}

# Title 13 px bold #F5F7FA, the line under it 11.5 px #9AA3AE.
$stack = [System.Windows.Controls.StackPanel]::new(); $stack.VerticalAlignment = "Center"
[System.Windows.Controls.Grid]::SetColumn($stack, 3); $grid.Children.Add($stack) | Out-Null
$head = Text $title ([Math]::Round(13 * $px, 1)) "#FFF5F7FA" $true; $head.FontWeight = [System.Windows.FontWeights]::Bold
$stack.Children.Add($head) | Out-Null
if (-not [string]::IsNullOrWhiteSpace($detail)) { $d = Text $detail ([Math]::Round(11.5 * $px, 1)) "#FF9AA3AE" $false; $d.Margin = [System.Windows.Thickness]::new(0, [Math]::Round(2 * $px), 0, 0); $stack.Children.Add($d) | Out-Null }

# 3.4.20 (X22): the arrival: from 18 px below (above, for a top toast) and 95 % size to its place over 220 ms with a
# slight overshoot (cubic-bezier(0.22, 1.25, 0.36, 1); WPF's BackEase), opacity over 180 ms. With Windows' animations off
# (reduced motion), opacity only. It plays once, when the toast arrives.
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
# screen's work area, from the window's real size, before the card fades in.
function Place-Toast {
    try {
        $hwnd = [System.Windows.Interop.WindowInteropHelper]::new($window).Handle
        $work = [CoreToastWin32]::PrimaryWork()
        $rect = New-Object CoreToastWin32+RECT
        if ($hwnd -eq [IntPtr]::Zero -or ($work.Right - $work.Left) -le 0 -or -not [CoreToastWin32]::GetWindowRect($hwnd, [ref]$rect)) { return }
        $w = $rect.Right - $rect.Left; $h = $rect.Bottom - $rect.Top
        $scale = [Math]::Max(1.0, $w / [double]$W)
        $gap = [int][Math]::Round($edge * $scale)
        $workW = $work.Right - $work.Left; $workH = $work.Bottom - $work.Top
        if ($w -gt $workW + 2 * [int][Math]::Round($inner * $scale)) { return }
        $step = [int][Math]::Round($inset * $workW)
        $x = if ($position -like "*left") { $work.Left + $gap + $step } elseif ($position -like "*center") { $work.Left + [int](($workW - $w) / 2) } else { $work.Right - $w - $gap - $step }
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
}

$hold = [Math]::Max(400, $duration - $enterMs - $exitMs)
$exit = [System.Windows.Threading.DispatcherTimer]::new(); $exit.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold)
$exit.Add_Tick({ $exit.Stop(); Animate $card ([System.Windows.UIElement]::OpacityProperty) 1 0 $exitMs "EaseIn" { Close-Toast } })
$exit.Start()
$safety = [System.Windows.Threading.DispatcherTimer]::new(); $safety.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold + $exitMs + 2000)
$safety.Add_Tick({ $safety.Stop(); Close-Toast }); $safety.Start()
[System.Windows.Threading.Dispatcher]::Run()
exit 0
