@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/2] 重新抓取同花顺概念板块与成分股名单...
node gen-data.mjs
if errorlevel 1 goto :fail
echo [2/2] 重新生成单文件页面...
node build.mjs
if errorlevel 1 goto :fail
echo 完成：A股板块权重看板.html
pause
exit /b 0

:fail
echo 失败：请确认已安装 Node.js 18 及以上，并已配置同花顺 API Key
echo        （环境变量 HITHINK_FINANCE_API_KEY，或 %%APPDATA%%\hithink-finance\credentials.env）。
pause
exit /b 1
