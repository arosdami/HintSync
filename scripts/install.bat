@echo off
setlocal
set "ROOT=%~dp0.."
set "EXT_DIR=%USERPROFILE%\.vscode\extensions"
set "TARGET=%EXT_DIR%\arosdami.hint-sync-1.0.0"

echo ============================================
echo   HintSync - VS Code Extension Installer
echo ============================================
echo.

if not exist "%EXT_DIR%" (
    mkdir "%EXT_DIR%"
)

for /D %%D in ("%EXT_DIR%\arosdami.hint-sync-*" "%EXT_DIR%\arosdami.chessgl-hint-sync-*") do (
    echo Removing previous version: %%~nxD
    rmdir /S /Q "%%D"
)

echo Installing to: %TARGET%
mkdir "%TARGET%\src"
copy /Y "%ROOT%\package.json" "%TARGET%\package.json" >NUL
copy /Y "%ROOT%\README.md" "%TARGET%\README.md" >NUL
copy /Y "%ROOT%\LICENSE" "%TARGET%\LICENSE" >NUL
if exist "%ROOT%\logo.png" copy /Y "%ROOT%\logo.png" "%TARGET%\logo.png" >NUL
copy /Y "%ROOT%\src\extension.js" "%TARGET%\src\extension.js" >NUL

echo.
echo Done! Restart VS Code (or run Ctrl+Shift+P -^> "Developer: Reload Window").
echo.
pause
