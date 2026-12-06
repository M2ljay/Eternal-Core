# Eternal Core 3.4.5: one of Steam's notifications in Core's look (quick_settings/core_notifications.py).
# A rounded (12 px) translucent gunmetal card with Core's thin crimson line along its top edge, the art (achievement icon, avatar, game icon) or a
# platinum glyph, the title in platinum and the line under it in steel. It slides in from its edge, holds for the time
# the user chose for its category, and fades out. Hidden, never activated, click-through: it can never take focus from
# a game or from Big Picture.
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
$W = 520; $H = 104; $margin = 24
# 3.4.14 (3.4.13 tour 71: bottom right, the card sat over the footer's hints, OPTIONS / SELECT / BACK): a bottom toast
# clears Big Picture's footer band, 44 of the TV's 758 CSS px (the hints' 41 px and a little air), as a share of the
# screen's height so it holds at any resolution; the right and left margins stay $margin.
$footerShare = 44 / 758
$window = [System.Windows.Window]::new()
$window.WindowStyle = "None"; $window.ResizeMode = "NoResize"; $window.ShowInTaskbar = $false; $window.ShowActivated = $false
$window.Topmost = $true; $window.AllowsTransparency = $true; $window.Background = [System.Windows.Media.Brushes]::Transparent
$window.Focusable = $false; $window.IsHitTestVisible = $false; $window.Width = $W; $window.Height = $H; $window.WindowStartupLocation = "Manual"
$sw = [System.Windows.SystemParameters]::PrimaryScreenWidth; $sh = [System.Windows.SystemParameters]::PrimaryScreenHeight
$window.Left = if ($position -like "*left") { $margin + $inset * $sw } elseif ($position -like "*center") { ($sw - $W) / 2 } else { $sw - $W - $margin - $inset * $sw }
$window.Top = if ($position -like "top*") { $margin } else { $sh - $H - $margin - [Math]::Round($footerShare * $sh) }

$card = [System.Windows.Controls.Border]::new()
$card.Margin = [System.Windows.Thickness]::new(8); $card.Background = Brush "#EB1A1D21"; $card.BorderBrush = Brush "#FF2A2F36"
$card.BorderThickness = [System.Windows.Thickness]::new(1); $card.CornerRadius = [System.Windows.CornerRadius]::new(12)
$shadow = [System.Windows.Media.Effects.DropShadowEffect]::new(); $shadow.BlurRadius = 18; $shadow.ShadowDepth = 4; $shadow.Opacity = .4; $card.Effect = $shadow
$window.Content = $card

$grid = [System.Windows.Controls.Grid]::new()
foreach ($w in @(16, 84, -1)) { $c = [System.Windows.Controls.ColumnDefinition]::new(); $c.Width = if ($w -lt 0) { [System.Windows.GridLength]::new(1, "Star") } else { [System.Windows.GridLength]::new($w) }; $grid.ColumnDefinitions.Add($c) }
$card.Child = $grid

# 3.4.13 polish (tour 71): a crimson left bar means focus only, and a toast is never focused, so Core's accent is a
# 2 px line along the card's top edge, 16 px clear of each rounded corner (it was a 3 px bar inside the left edge).
$accent = [System.Windows.Controls.Border]::new(); $accent.Background = Brush "#FFE0314A"; $accent.Height = 2; $accent.CornerRadius = [System.Windows.CornerRadius]::new(1)
$accent.Margin = [System.Windows.Thickness]::new(16, 0, 16, 0); $accent.VerticalAlignment = "Top"; $accent.HorizontalAlignment = "Stretch"
[System.Windows.Controls.Grid]::SetColumnSpan($accent, 3); $grid.Children.Add($accent) | Out-Null

$tile = [System.Windows.Controls.Border]::new(); $tile.Width = 64; $tile.Height = 64; $tile.Background = Brush "#FF2A2F36"; $tile.CornerRadius = [System.Windows.CornerRadius]::new(10); $tile.ClipToBounds = $true
[System.Windows.Controls.Grid]::SetColumn($tile, 1); $grid.Children.Add($tile) | Out-Null
$art = Load-Image ([string]$Payload.image) 64
if ($art) { $tile.Child = $art } else {
    $g = [System.Windows.Controls.TextBlock]::new(); $g.Text = [string](Glyph $kind); $g.FontFamily = [System.Windows.Media.FontFamily]::new("Segoe Fluent Icons, Segoe MDL2 Assets")
    $g.FontSize = 28; $g.Foreground = Brush $(if ($kind -eq "warning") { "#FFE0314A" } else { "#FFD6DCE4" }); $g.HorizontalAlignment = "Center"; $g.VerticalAlignment = "Center"; $tile.Child = $g
}

$stack = [System.Windows.Controls.StackPanel]::new(); $stack.VerticalAlignment = "Center"; $stack.Margin = [System.Windows.Thickness]::new(0, 0, 16, 0)
[System.Windows.Controls.Grid]::SetColumn($stack, 2); $grid.Children.Add($stack) | Out-Null
$stack.Children.Add((Text $title 19 "#FFD6DCE4" $true)) | Out-Null
if (-not [string]::IsNullOrWhiteSpace($detail)) { $d = Text $detail 15 "#FFA9B2BC" $false; $d.Margin = [System.Windows.Thickness]::new(0, 4, 0, 0); $stack.Children.Add($d) | Out-Null }

$slide = [System.Windows.Media.TranslateTransform]::new(0, 0); $card.RenderTransform = $slide
$dx = 0; $dy = 0
if ($position -like "*left") { $dx = -36 } elseif ($position -like "*right") { $dx = 36 } elseif ($position -like "top*") { $dy = -28 } else { $dy = 28 }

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

$enterMs = 360; $exitMs = 280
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
        $gap = [int][Math]::Round($margin * $scale)
        $workW = $work.Right - $work.Left; $workH = $work.Bottom - $work.Top
        if ($w -gt $workW - 2 * $gap) { return }
        $step = [int][Math]::Round($inset * $workW)
        $x = if ($position -like "*left") { $work.Left + $gap + $step } elseif ($position -like "*center") { $work.Left + [int](($workW - $w) / 2) } else { $work.Right - $w - $gap - $step }
        $footer = [int][Math]::Round($footerShare * $workH)
        $y = if ($position -like "top*") { $work.Top + $gap } else { $work.Bottom - $h - $gap - $footer }
        [void][CoreToastWin32]::SetWindowPos($hwnd, [CoreToastWin32]::HWND_TOPMOST, $x, $y, 0, 0, [CoreToastWin32]::SWP_NOSIZE -bor [CoreToastWin32]::SWP_NOACTIVATE)
    } catch {}
}
Place-Toast
Animate $card ([System.Windows.UIElement]::OpacityProperty) 0 1 $enterMs "EaseOut"
Animate $slide ([System.Windows.Media.TranslateTransform]::XProperty) $dx 0 $enterMs "EaseOut"
Animate $slide ([System.Windows.Media.TranslateTransform]::YProperty) $dy 0 $enterMs "EaseOut"

$hold = [Math]::Max(400, $duration - $enterMs - $exitMs)
$exit = [System.Windows.Threading.DispatcherTimer]::new(); $exit.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold)
$exit.Add_Tick({ $exit.Stop(); Animate $card ([System.Windows.UIElement]::OpacityProperty) 1 0 $exitMs "EaseIn" { Close-Toast } })
$exit.Start()
$safety = [System.Windows.Threading.DispatcherTimer]::new(); $safety.Interval = [TimeSpan]::FromMilliseconds($enterMs + $hold + $exitMs + 2000)
$safety.Add_Tick({ $safety.Stop(); Close-Toast }); $safety.Start()
[System.Windows.Threading.Dispatcher]::Run()
exit 0
