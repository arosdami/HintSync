@echo off
setlocal
set "ROOT=%~dp0.."
set "VSIX=%ROOT%\hint-sync.vsix"
set "EXT_DIR=%USERPROFILE%\.vscode\extensions"
set "VERSION=1.1.1"
set "FOLDER_NAME=arosdami.hint-sync-%VERSION%"
set "TARGET=%EXT_DIR%\%FOLDER_NAME%"

echo ============================================
echo   HintSync v%VERSION% - VS Code Installer
echo ============================================
echo.

if not exist "%ROOT%\package.json" (
    echo [ERROR] Could not find package.json!
    echo If you downloaded a ZIP from GitHub, please EXTRACT it first,
    echo then run scripts\install.bat from the extracted folder.
    echo.
    pause
    exit /b 1
)

where code >NUL 2>&1
if %ERRORLEVEL%==0 (
    if exist "%VSIX%" (
        echo Found VS Code CLI. Installing via official VSIX installer...
        call code --uninstall-extension arosdami.chessgl-hint-sync >NUL 2>&1
        call code --install-extension "%VSIX%" --force
        if %ERRORLEVEL%==0 (
            echo.
            echo Done! Reload VS Code ^(Ctrl+Shift+P -^> "Developer: Reload Window"^).
            echo Then open your project folder and run: Ctrl+Shift+P -^> "HintSync: Quick Setup"
            echo.
            pause
            exit /b 0
        )
        echo VS Code CLI install failed, falling back to manual install...
    )
)

echo Installing manually to: %TARGET%
if not exist "%EXT_DIR%" mkdir "%EXT_DIR%"

for /D %%D in ("%EXT_DIR%\arosdami.hint-sync-*" "%EXT_DIR%\arosdami.chessgl-hint-sync-*") do (
    echo Removing previous version: %%~nxD
    rmdir /S /Q "%%D"
)

mkdir "%TARGET%\src"
copy /Y "%ROOT%\package.json" "%TARGET%\package.json" >NUL
copy /Y "%ROOT%\README.md" "%TARGET%\README.md" >NUL
copy /Y "%ROOT%\LICENSE" "%TARGET%\LICENSE" >NUL
if exist "%ROOT%\logo.png" copy /Y "%ROOT%\logo.png" "%TARGET%\logo.png" >NUL
copy /Y "%ROOT%\src\extension.js" "%TARGET%\src\extension.js" >NUL

if not exist "%TARGET%\src\extension.js" (
    echo [ERROR] Failed to copy extension files to %TARGET%!
    pause
    exit /b 1
)

echo Registering extension in VS Code extensions.json...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$extDir = Join-Path $env:USERPROFILE '.vscode\extensions';" ^
  "$regPath = Join-Path $extDir 'extensions.json';" ^
  "$folder = '%FOLDER_NAME%';" ^
  "$full = Join-Path $extDir $folder;" ^
  "$posix = '/' + ($full -replace '\\','/');" ^
  "$items = @();" ^
  "if (Test-Path $regPath) { try { $raw = Get-Content $regPath -Raw | ConvertFrom-Json; if ($raw -is [array]) { $items = @($raw) } elseif ($raw) { $items = @($raw) } } catch {} }" ^
  "$items = @($items | Where-Object { $_.identifier.id -ne 'arosdami.hint-sync' -and $_.identifier.id -ne 'arosdami.chessgl-hint-sync' });" ^
  "$entry = [ordered]@{ identifier = [ordered]@{ id = 'arosdami.hint-sync' }; version = '%VERSION%'; location = [ordered]@{ '$mid' = 1; fsPath = $full; _sep = 1; external = ('file:///' + ($full -replace '\\','/' -replace ':','%%3A')); path = $posix; scheme = 'file' }; relativeLocation = $folder; metadata = [ordered]@{ installedTimestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); source = 'vsix' } };" ^
  "$items += $entry;" ^
  "Set-Content -Path $regPath -Value (ConvertTo-Json -InputObject @($items) -Depth 6 -Compress) -Encoding UTF8"

echo.
echo Done! Completely restart VS Code ^(or run Ctrl+Shift+P -^> "Developer: Reload Window"^).
echo Then open your project folder and run: Ctrl+Shift+P -^> "HintSync: Quick Setup"
echo.
pause
