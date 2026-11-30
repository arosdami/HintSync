@echo off
setlocal
set "EXT_DIR=%USERPROFILE%\.vscode\extensions"

for /D %%D in ("%EXT_DIR%\arosdami.hint-sync-*") do (
    echo Removing %%D
    rmdir /S /Q "%%D"
)

echo.
echo HintSync uninstalled. Reload VS Code to finish.
echo.
pause
