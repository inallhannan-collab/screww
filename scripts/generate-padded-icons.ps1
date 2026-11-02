Add-Type -AssemblyName System.Drawing

$projectRoot = (Get-Location).Path
$srcPath = Join-Path $projectRoot "public\screww-logo-full.png"
$resDir = Join-Path $projectRoot "android\app\src\main\res"

if (-not (Test-Path $srcPath)) {
    $srcPath = Join-Path $projectRoot "public\screww-logo.png"
}

Write-Host "Using base logo: $srcPath"
$srcImg = [System.Drawing.Bitmap]::FromFile($srcPath)

$configs = @(
    @{ Folder = "mipmap-mdpi";    FgSize = 108; LegacySize = 48  },
    @{ Folder = "mipmap-hdpi";    FgSize = 162; LegacySize = 72  },
    @{ Folder = "mipmap-xhdpi";   FgSize = 216; LegacySize = 96  },
    @{ Folder = "mipmap-xxhdpi";  FgSize = 324; LegacySize = 144 },
    @{ Folder = "mipmap-xxxhdpi"; FgSize = 432; LegacySize = 192 }
)

foreach ($cfg in $configs) {
    $folderName = $cfg.Folder
    $targetDir = Join-Path $resDir $folderName
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
    }

    # 1. Generate ic_launcher_foreground.png (Adaptive icon foreground with 54% safe-zone zoom-out)
    $fgSize = $cfg.FgSize
    $fgBmp = New-Object System.Drawing.Bitmap($fgSize, $fgSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $fgG = [System.Drawing.Graphics]::FromImage($fgBmp)
    $fgG.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $fgG.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $fgG.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $fgG.Clear([System.Drawing.Color]::Transparent)

    # Scale logo to 54% of canvas so it's comfortably inside Android's 66% circle mask with margin
    $targetDim = [int]($fgSize * 0.54)
    $scale = [Math]::Min($targetDim / $srcImg.Width, $targetDim / $srcImg.Height)
    $drawW = [int]($srcImg.Width * $scale)
    $drawH = [int]($srcImg.Height * $scale)
    $drawX = [int](($fgSize - $drawW) / 2)
    $drawY = [int](($fgSize - $drawH) / 2)

    $fgG.DrawImage($srcImg, $drawX, $drawY, $drawW, $drawH)
    $fgG.Dispose()

    $fgPath = Join-Path $targetDir "ic_launcher_foreground.png"
    $fgBmp.Save($fgPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $fgBmp.Dispose()

    # 2. Generate ic_launcher.png (Legacy square icon with white background)
    $legSize = $cfg.LegacySize
    $legBmp = New-Object System.Drawing.Bitmap($legSize, $legSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $legG = [System.Drawing.Graphics]::FromImage($legBmp)
    $legG.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $legG.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $legG.Clear([System.Drawing.Color]::White)

    $legTargetDim = [int]($legSize * 0.68)
    $legScale = [Math]::Min($legTargetDim / $srcImg.Width, $legTargetDim / $srcImg.Height)
    $legW = [int]($srcImg.Width * $legScale)
    $legH = [int]($srcImg.Height * $legScale)
    $legX = [int](($legSize - $legW) / 2)
    $legY = [int](($legSize - $legH) / 2)

    $legG.DrawImage($srcImg, $legX, $legY, $legW, $legH)
    $legG.Dispose()

    $legPath = Join-Path $targetDir "ic_launcher.png"
    $legBmp.Save($legPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $legBmp.Dispose()

    # 3. Generate ic_launcher_round.png (Legacy round icon with white circular disc)
    $roundBmp = New-Object System.Drawing.Bitmap($legSize, $legSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $roundG = [System.Drawing.Graphics]::FromImage($roundBmp)
    $roundG.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $roundG.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $roundG.Clear([System.Drawing.Color]::Transparent)

    # Draw white circle disc
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $roundG.FillEllipse($brush, 0, 0, $legSize, $legSize)
    $brush.Dispose()

    $roundG.DrawImage($srcImg, $legX, $legY, $legW, $legH)
    $roundG.Dispose()

    $roundPath = Join-Path $targetDir "ic_launcher_round.png"
    $roundBmp.Save($roundPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $roundBmp.Dispose()

    Write-Host "Generated crisp padded icons for $folderName (Foreground: ${fgSize}x${fgSize}, Legacy: ${legSize}x${legSize})"
}

$srcImg.Dispose()
Write-Host "All Android icons regenerated with professional safe-zone zoom-out!"

