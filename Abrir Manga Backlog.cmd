@echo off
node "%~dp0servidor.js" --abrir
if errorlevel 1 pause
