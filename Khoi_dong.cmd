@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "$p=Read-Host 'Mat khau giao vien (tu 12 ky tu)' -AsSecureString; $env:TEACHER_PASSWORD=[System.Net.NetworkCredential]::new('', $p).Password; node server.mjs"
pause
