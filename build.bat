@echo off
setlocal
cd /d "%~dp0tauri-app"

echo ============================================
echo   DataChart - Build Release
echo ============================================
echo.

echo [1/2] Building Tauri release (frontend + Rust + bundle)...
call npm run tauri build
if errorlevel 1 (
    echo.
    echo Build failed, please check the errors above.
    exit /b 1
)

echo.
echo [2/2] Copying exe to dist...
if not exist "%~dp0dist" mkdir "%~dp0dist"
copy /y "src-tauri\target\release\data-chart.exe" "%~dp0dist\data-chart.exe" >nul
if errorlevel 1 (
    echo Copy exe failed.
    exit /b 1
)

echo.
echo ============================================
echo   Build done!
echo   exe copied to: dist\data-chart.exe
echo   MSI installer:  src-tauri\target\release\bundle\msi\
echo   NSIS installer: src-tauri\target\release\bundle\nsis\
echo ============================================
endlocal