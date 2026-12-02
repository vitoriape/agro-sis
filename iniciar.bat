@echo off
setlocal
cd /d "%~dp0"
title Estancia - ERP agropecuario

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao 24 ou mais recente em https://nodejs.org
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 24 (
  echo Este sistema precisa do Node.js 24 ou mais recente. Versao instalada:
  node --version
  pause
  exit /b 1
)

for /f "delims=" %%p in ('node --env-file-if-exists=.env -p "process.env.PORT || 3080"') do set "PORT=%%p"
echo Iniciando o Estancia em http://localhost:%PORT% ...
echo Para encerrar, feche esta janela ou pressione Ctrl+C.
echo.
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:%PORT%/'"
node --env-file-if-exists=.env src/server.js
pause
