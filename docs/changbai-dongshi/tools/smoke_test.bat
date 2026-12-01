@echo off
chcp 65001 >nul
echo ============================================================
echo   长白冬拾 v3.2.9 · 本地无头浏览器自动冒烟自检工具
echo ============================================================
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0smoke_test.ps1"
set EXITCODE=%ERRORLEVEL%
echo.
if "%EXITCODE%"=="0" (
  echo [RESULT] ALL CHECKS PASSED!
) else (
  echo [RESULT] SMOKE TEST FAILED (ExitCode=%EXITCODE%)
)
echo.
pause
exit /b %EXITCODE%
