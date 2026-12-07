@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo   Synchronizacia privatnych galerii zo zlozky .\source\
echo ============================================================
echo.

python scripts\sync_private_galleries.py
if errorlevel 1 (
    echo.
    echo [CHYBA] Synchronizacia zlyhala. Skontrolujte, ci je nainstalovany Python a Pillow.
    pause
    exit /b 1
)

echo.
echo Hotovo! Nove foldre zo .\source\ boli spracovane do projektu.
echo (Pri spusteni `npm run dev` alebo `npm run build` sa synchronizuju aj automaticky.)
echo.
pause
