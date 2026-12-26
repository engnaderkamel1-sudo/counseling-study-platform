param(
    [switch]$Watch,
    [switch]$PublishVersionOnly,
    [int]$PublishDelaySeconds = 0
)

$appDir = $PSScriptRoot
if (-not $appDir) { $appDir = (Get-Location).Path }
$srcDir = Join-Path $appDir "src"
$outIndex = Join-Path $appDir "index.html"

$utf8 = [System.Text.Encoding]::UTF8
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Build-App {
    Write-Host "[Build] Bundling files with Error Reporting system..." -ForegroundColor Cyan

    $head = [System.IO.File]::ReadAllText((Join-Path $srcDir "template-head.html"), $utf8)
    $tail = [System.IO.File]::ReadAllText((Join-Path $srcDir "template-tail.html"), $utf8)

    $modules = @(
        "config/appConfig.js",
        "config/versesBank.js",
        "config/curriculumData.js",
        "config/firebase.js",
        "services/cloudSync.js",
        "services/geminiService.js",
        "services/educationalAiService.js",
        "services/notificationService.js",
        "services/webPushService.js",
        "services/errorReportService.js",
        "services/edgeTtsService.js",
        "utils/helpers.js",
        "utils/embedHelpers.js",
        "components/AutoUpdateWatcher.js",
        "components/SplashScreen.js",
        "components/Sidebar.js",
        "components/Header.js",
        "components/BottomNav.js",
        "components/PhoneWhatsappInput.js",
        "components/AuthModal.js",
        "components/AccountProfileModal.js",
        "components/ErrorBoundary.js",
        "components/ErrorReporterModal.js",
        "components/FeatureRequestModal.js",
        "components/AppRatingWidget.js",
        "components/InstallPromptModal.js",
        "components/NotificationPromptModal.js",
        "components/ActivationGuideModal.js",
        "components/NotificationCenterModal.js",
        "components/RecycleBinModal.js",
        "components/books/AddBookModal.js",
        "components/books/BookCoverModal.js",
        "components/books/BookSummaryModal.js",
        "components/books/ChapterEditModal.js",
        "components/books/ChapterTextViewerModal.js",
        "components/books/ChapterExtractConfigModal.js",
        "components/books/ChaptersReviewModal.js",
        "components/books/BookQualityAuditModal.js",
        "components/books/PdfReaderView.js",
        "components/books/AudioChaptersView.js",
        "components/lectures/LectureRow.js",
        "components/lectures/InteractiveQuizViewer.js",
        "components/lectures/QuestionBankModal.js",
        "components/lectures/VisualDiagramsViewer.js",
        "components/lectures/LectureViewerModal.js",
        "components/lectures/LectureEditModal.js",
        "components/lectures/AddLectureModal.js",
        "pages/LecturesPage.js",
        "pages/TermSchedulePage.js",
        "pages/BooksPage.js",
        "pages/StudentGuidePage.js",
        "pages/CurriculumPage.js",
        "pages/NotesPage.js",
        "pages/UsersManagementPage.js",
        "pages/ErrorReportsAdminPage.js",
        "pages/SettingsPage.js",
        "pages/UpdatesPage.js",
        "App.js"
    )

    # فصل ملف بيانات المحاضرات الضخم في ملف خارجي ثابت البصمة لتخفيف حجم الصفحة الرئيسية ومنع إعادة تحميله مع كل تحديث
    $lecturesSrcPath = Join-Path $srcDir "config\term1LecturesData.js"
    $lecturesExternalTag = ""
    if (Test-Path $lecturesSrcPath) {
        $lecturesBytes = [System.IO.File]::ReadAllBytes($lecturesSrcPath)
        $sha256 = [System.Security.Cryptography.SHA256]::Create()
        $hashBytes = $sha256.ComputeHash($lecturesBytes)
        $sha256.Dispose()
        $lecturesHash = ([BitConverter]::ToString($hashBytes) -replace "-", "").Substring(0, 10).ToLower()

        $rootDataDir = Join-Path $appDir "data"
        if (-not (Test-Path $rootDataDir)) { New-Item -ItemType Directory -Path $rootDataDir -Force | Out-Null }
        [System.IO.File]::WriteAllBytes((Join-Path $rootDataDir "term1-lectures.js"), $lecturesBytes)

        $pubDataDir = Join-Path $appDir "public\data"
        if (Test-Path (Join-Path $appDir "public")) {
            if (-not (Test-Path $pubDataDir)) { New-Item -ItemType Directory -Path $pubDataDir -Force | Out-Null }
            [System.IO.File]::WriteAllBytes((Join-Path $pubDataDir "term1-lectures.js"), $lecturesBytes)
        }

        $lecturesExternalTag = '<script src="./data/term1-lectures.js?v=' + $lecturesHash + '"></script>'
    }

    if ($head.IndexOf("<!-- EXTERNAL_DATA_SCRIPTS -->") -ne -1) {
        $head = $head.Replace("<!-- EXTERNAL_DATA_SCRIPTS -->", $lecturesExternalTag)
    } elseif ($lecturesExternalTag) {
        $head = $head + "`n  " + $lecturesExternalTag
    }

    $bodyParts = [System.Collections.Generic.List[string]]::new()
    $bodyParts.Add($head)

    # توليد سجل آخر 50 تحديث تلقائياً من Git وحقنها ككائن JavaScript
    $gitLogLines = git log -n 50 --pretty=format:"%h|%ad|%s" --date=format:"%Y-%m-%d %H:%M" 2>$null
    $updatesList = @()
    if ($gitLogLines) {
        foreach ($line in $gitLogLines) {
            $parts = $line.Split('|')
            if ($parts.Count -ge 3) {
                $h = $parts[0].Trim()
                $d = $parts[1].Trim()
                $m = ($parts[2..($parts.Count - 1)] -join '|').Trim()
                $updatesList += [PSCustomObject]@{
                    hash = $h
                    date = $d
                    message = $m
                }
            }
        }
    }
    $updatesJson = ($updatesList | ConvertTo-Json -Compress)
    $bodyParts.Add("// Updates history")
    $bodyParts.Add("window.APP_UPDATES_HISTORY = " + $updatesJson + ";")

    $buildTimestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
    $buildIso = [DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ss")

    foreach ($m in $modules) {
        $p = Join-Path $srcDir $m
        if (Test-Path $p) {
            $code = [System.IO.File]::ReadAllText($p, $utf8)
            if ($m -eq "config/appConfig.js") {
                $code = $code -replace 'buildTime:\s*"[^"]*"', ('buildTime: "' + $buildIso + '"')
                $code = $code -replace 'version:\s*"[^"]*"', ('version: "1.2.' + $buildTimestamp + '"')
            }
            $bodyParts.Add("// Module: " + $m)
            $bodyParts.Add($code)
        }
    }

    $bodyParts.Add($tail)

    $finalHtml = [string]::Join("`n", $bodyParts)
    try {
        [System.IO.File]::WriteAllText($outIndex, $finalHtml, $utf8NoBom)
    } catch {
        $tempIndex = Join-Path $appDir "index.html.tmp"
        [System.IO.File]::WriteAllText($tempIndex, $finalHtml, $utf8NoBom)
        Move-Item -Path $tempIndex -Destination $outIndex -Force
    }
    $publicDir = Join-Path $appDir "public"
    if (Test-Path $publicDir) {
        try {
            [System.IO.File]::WriteAllText((Join-Path $publicDir "index.html"), $finalHtml, $utf8NoBom)
        } catch {
            $tempPub = Join-Path $publicDir "index.html.tmp"
            [System.IO.File]::WriteAllText($tempPub, $finalHtml, $utf8NoBom)
            Move-Item -Path $tempPub -Destination (Join-Path $publicDir "index.html") -Force
        }
    }

    # توليد ملف بصمة الإصدار الخفيف version.json لدعم الفحص اللحظي السريع
    $versionObj = [PSCustomObject]@{
        version = "1.2." + $buildTimestamp
        buildTime = $buildIso
        buildTimestamp = $buildTimestamp
    }
    $versionJson = ($versionObj | ConvertTo-Json -Compress)
    [System.IO.File]::WriteAllText((Join-Path $appDir "version.json"), $versionJson, $utf8NoBom)
    if (Test-Path $publicDir) {
        [System.IO.File]::WriteAllText((Join-Path $publicDir "version.json"), $versionJson, $utf8NoBom)
    }

    # تحديث رقم كاش الـ Service Worker فوراً مع كل بناء لتحديث المتصفح تلقائياً
    $swPath = Join-Path $appDir "sw.js"
    if (Test-Path $swPath) {
        $swCode = [System.IO.File]::ReadAllText($swPath, $utf8)
        $swCode = $swCode -replace "const CACHE_NAME = '[^']*';", ("const CACHE_NAME = 'counseling-pwa-v" + $buildTimestamp + "';")
        [System.IO.File]::WriteAllText($swPath, $swCode, $utf8NoBom)
        if (Test-Path $publicDir) {
            $publicSw = Join-Path $publicDir "sw.js"
            [System.IO.File]::WriteAllText($publicSw, $swCode, $utf8NoBom)
        }
    }

    Write-Host "[Build] App bundled successfully (HTML + Service Worker cache v$buildTimestamp)" -ForegroundColor Green
}

function Publish-AppVersionToFirestore {
    param(
        [int]$DelaySeconds = 0
    )
    if ($DelaySeconds -gt 0) {
        Write-Host "[Sync] Waiting ${DelaySeconds}s for deployment to finish before notifying clients..." -ForegroundColor Cyan
        Start-Sleep -Seconds $DelaySeconds
    }
    $verFile = Join-Path $appDir "public\version.json"
    if (-not (Test-Path $verFile)) { $verFile = Join-Path $appDir "version.json" }
    if (-not (Test-Path $verFile)) {
        Write-Warning "[Sync] version.json not found; skipping Firestore app_version update."
        return
    }
    $verData = Get-Content $verFile -Raw | ConvertFrom-Json
    $verStr = [string]$verData.version
    $buildStr = [string]$verData.buildTime
    if (-not $verStr) {
        Write-Warning "[Sync] Empty version in version.json; skipping Firestore update."
        return
    }
    $nowIso = [DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    $apiKey = ""
    $firebaseJs = Join-Path $srcDir "config\firebase.js"
    if (Test-Path $firebaseJs) {
        $fbRaw = [System.IO.File]::ReadAllText($firebaseJs, $utf8)
        $m = [regex]::Match($fbRaw, 'apiKey:\s*"([^"]+)"')
        if ($m.Success) { $apiKey = $m.Groups[1].Value }
    }
    $patchUrl = "https://firestore.googleapis.com/v1/projects/counseling-study-app/databases/(default)/documents/settings/sync_meta?key=" + $apiKey + "&updateMask.fieldPaths=appVersion&updateMask.fieldPaths=appBuildTime&updateMask.fieldPaths=appUpdatedAt"
    $payload = @{
        fields = @{
            appVersion   = @{ stringValue = $verStr }
            appBuildTime = @{ stringValue = $buildStr }
            appUpdatedAt = @{ stringValue = $nowIso }
        }
    } | ConvertTo-Json -Depth 5 -Compress
    $res = Invoke-RestMethod -Uri $patchUrl -Method Patch -Body $payload -ContentType "application/json; charset=utf-8"
    Write-Host "[Sync] Firestore settings/sync_meta updated to $verStr ($buildStr)" -ForegroundColor Green
}

if ($PublishVersionOnly) {
    Publish-AppVersionToFirestore -DelaySeconds $PublishDelaySeconds
    exit 0
}

Build-App
