# android.ps1 (2026-12-06): the Android app built and installed on phones (wireless adb or USB), and started.
#   .\android.ps1 -Build                      web build + cap sync + debug APK, then installed on every phone adb lists
#   .\android.ps1 -Build 192.168.1.29:34103   the same, on those phones only (IP:port from Wireless debugging)
#   .\android.ps1 192.168.1.29:34103 ...      installs the debug APK already built (no build)
#   .\android.ps1                             installs it on every phone adb lists
#   .\android.ps1 -Release                    web build + cap sync + the signed AAB for Google Play (nothing installed;
#                                             bump the version before each upload: the versionCode comes from it)
#   -NoWeb                                    skips the web build (only cap sync + gradle)
# A phone never paired with this PC refuses the connection: pair it once with the code from "Pair device with pairing
# code" (the IP:port shown with the code, not the connect one):
#   .\android.ps1 -Pair 192.168.1.156:37123 -Code 123456 192.168.1.156:43011
# Gradle's first run after a web build failed twice on 2026-12-06 and passed at once when run again: one retry.
[CmdletBinding(PositionalBinding = $false)]
param(
  [switch]$Build,
  [switch]$Release,
  [switch]$NoWeb,
  [string]$Pair = '',
  [string]$Code = '',
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Devices
)

$root = $PSScriptRoot
$android = Join-Path $root 'android'
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (-not (Test-Path $adb)) { $adb = 'adb' }
$apk = Join-Path $android 'app\build\outputs\apk\debug\app-debug.apk'
$aab = Join-Path $android 'app\build\outputs\bundle\release\app-release.aab'
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version

if ($Build -or $Release) {
  if (-not $env:JAVA_HOME) {
    $jbr = 'C:\Program Files\Android\Android Studio\jbr'
    if (Test-Path $jbr) { $env:JAVA_HOME = $jbr }
  }
  Push-Location $root
  try {
    if (-not $NoWeb) {
      Write-Host "> pnpm build"
      & pnpm build
      if ($LASTEXITCODE -ne 0) { Write-Host "web build failed"; exit 1 }
    }
    Write-Host "> npx cap sync android"
    & npx cap sync android
    if ($LASTEXITCODE -ne 0) { Write-Host "cap sync failed"; exit 1 }
    $task = if ($Release) { 'bundleRelease' } else { 'assembleDebug' }
    if ($Release -and -not (Test-Path (Join-Path $android 'keystore.properties'))) { Write-Host "no android\keystore.properties: the bundle won't be signed with the upload key" }
    Push-Location $android
    try {
      Write-Host "> gradlew $task"
      & .\gradlew.bat $task
      if ($LASTEXITCODE -ne 0) {
        Write-Host "gradle failed: once more"
        & .\gradlew.bat $task
        if ($LASTEXITCODE -ne 0) { Write-Host "gradle failed again"; exit 1 }
      }
    } finally { Pop-Location }
  } finally { Pop-Location }
}

if ($Release) {
  $v = $version.Split('.') | ForEach-Object { [int]$_ }
  $versionCode = $v[0] * 1000000 + $v[1] * 10000 + $v[2] * 100 + $v[3]
  Write-Host ""
  Write-Host "AAB for Google Play: $aab"
  Write-Host "version $version, versionCode $versionCode (bump the version before the next upload)"
  exit 0
}

if (-not (Test-Path $apk)) { Write-Host "No APK at $apk : build it first (.\android.ps1 -Build)"; exit 1 }
if ($Pair -and $Code) { & $adb pair $Pair $Code }
if (-not $Devices -or $Devices.Count -eq 0) {
  # every phone listed, each once: a phone can be listed twice (IP:port and its mDNS name "adb-<serial>-..._adb-tls-connect"),
  # or only by its mDNS name (2026-12-13: then it was skipped); one entry per hardware serial, IP:port or USB first
  $listed = & $adb devices | Select-String '^(\S+)\s+device\b' | ForEach-Object { $_.Matches[0].Groups[1].Value } |
    Sort-Object { if ($_ -match '_adb-tls-connect') { 1 } else { 0 } }
  $seen = @{}
  $Devices = foreach ($d in $listed) {
    $sn = (& $adb -s $d shell getprop ro.serialno 2>$null | Out-String).Trim()
    if (-not $sn) { $sn = $d }
    if (-not $seen.ContainsKey($sn)) { $seen[$sn] = $true; $d }
  }
}
if (-not $Devices) { Write-Host "No phone in 'adb devices'. The APK is ready: $apk"; exit 0 }
$failed = 0
foreach ($d in $Devices) {
  if ($d -match '^\d+\.\d+\.\d+\.\d+:\d+$') { & $adb connect $d | Out-Null }
  Write-Host "== $d"
  & $adb -s $d install -r $apk
  if ($LASTEXITCODE -eq 0) {
    & $adb -s $d shell monkey -p com.videodromm.reymenta -c android.intent.category.LAUNCHER 1 *> $null
    Write-Host "exit 0 ($version)"
  } else { Write-Host "exit $LASTEXITCODE"; $failed++ }
}
exit $failed
