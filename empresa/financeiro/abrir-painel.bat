@echo off
cd /d "%~dp0\..\.."
if "%EMPRESA_PORTA%"=="" set EMPRESA_PORTA=3838
rem Se o painel ja esta rodando, so abre o navegador.
curl -s -f -o nul http://127.0.0.1:%EMPRESA_PORTA%/dados.json
if not errorlevel 1 (
  start "" http://127.0.0.1:%EMPRESA_PORTA%
  exit /b 0
)
node empresa\financeiro\coletar-tokens.mjs
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:%EMPRESA_PORTA%"
node empresa\financeiro\servir.mjs
