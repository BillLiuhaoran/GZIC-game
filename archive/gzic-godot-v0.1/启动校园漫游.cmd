@echo off
setlocal
set "ROOT=%~dp0"
set "GODOT=F:\Godot\Godot_v4.8-stable_win64.exe"
if not exist "%GODOT%" (
  echo Cannot find Godot at "%GODOT%". Check the GODOT path in this launcher.
  pause
  exit /b 1
)
if not exist "%ROOT%game\world\gzic.bin" (
  echo Missing campus data in game\world.
  pause
  exit /b 2
)
for %%D in (temp roaming local shaders cache) do if not exist "%ROOT%.work\%%D" mkdir "%ROOT%.work\%%D"
set "TEMP=%ROOT%.work\temp"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "APPDATA=%ROOT%.work\roaming"
set "LOCALAPPDATA=%ROOT%.work\local"
set "XDG_CACHE_HOME=%ROOT%.work\cache"
set "__GL_SHADER_DISK_CACHE_PATH=%ROOT%.work\shaders"
start "GZIC" /D "%ROOT%game" "%GODOT%" --path "%ROOT%game" --log-file "%ROOT%.work\walk.log"
endlocal
