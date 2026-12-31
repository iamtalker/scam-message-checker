# 폴더 경로에 한글이 있으면 시험이 클래스를 못 찾으므로, 영문 임시 폴더에 복사해 시험·빌드한 뒤 APK 를 가져온다.
#   powershell -File build-check.ps1
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$tmp = Join-Path $env:TEMP 'scamcheck-build'
New-Item -ItemType Directory -Force $tmp | Out-Null
robocopy $src $tmp /MIR /XD build .gradle /XF local.properties *.apk /NFL /NDL /NJH /NJS | Out-Null
Copy-Item (Join-Path $src 'local.properties') $tmp -Force
Push-Location $tmp
try {
  & .\gradlew.bat --no-daemon :app:testDebugUnitTest :app:assembleDebug
  if ($LASTEXITCODE -ne 0) { throw '시험 또는 빌드 실패' }
  Copy-Item app\build\outputs\apk\debug\app-debug.apk (Join-Path $src 'scamcheck-debug.apk') -Force
  Write-Host 'APK:' (Join-Path $src 'scamcheck-debug.apk')
} finally { Pop-Location }
