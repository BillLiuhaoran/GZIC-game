@echo off
setlocal
set "ROOT=%~dp0"
set "HTML=%ROOT%upstream\scut-campus-walk-v1.0.7\scut-campus-walk.html"
if not exist "%HTML%" (
  echo Missing file: "%HTML%"
  pause
  exit /b 2
)
set "VIEWER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%VIEWER%" set "VIEWER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%VIEWER%" (
  echo Please open "%HTML%" in a browser with WebGL2 and choose Wushan.
  pause
  exit /b 1
)
set "DATA=%ROOT%.work\wushan"
for %%D in (temp profile cache shaders) do if not exist "%DATA%\%%D" mkdir "%DATA%\%%D"
set "TEMP=%DATA%\temp"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "__GL_SHADER_DISK_CACHE_PATH=%DATA%\shaders"
set "URL=file:///%HTML:\=/%#wushan"
start "Wushan" "%VIEWER%" "--user-data-dir=%DATA%\profile" "--disk-cache-dir=%DATA%\cache" --disk-cache-size=67108864 --no-first-run --no-default-browser-check --disable-background-networking --disable-sync --window-size=1440,900 "--app=%URL%"
endlocal
