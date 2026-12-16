@echo off
cd /d "%~dp0\..\.."
node empresa\financeiro\coletar-tokens.mjs
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3838"
node empresa\financeiro\servir.mjs
