@echo off
rem Startet die lokale Vorschau des Guides und oeffnet sie im Browser.
cd /d "%~dp0"
start "" "http://localhost:8123/v2/"
node tools\vorschau-server.js
pause
