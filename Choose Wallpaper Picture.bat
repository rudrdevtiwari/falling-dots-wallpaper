@echo off
cd /d "%~dp0"
if exist "C:\anaconda\pythonw.exe" (
    set "PATH=C:\anaconda;C:\anaconda\Library\bin;C:\anaconda\Scripts;%PATH%"
    start "" "C:\anaconda\pythonw.exe" "wallpaper_changer.pyw"
    exit /b 0
)
start "" pythonw "wallpaper_changer.pyw"
