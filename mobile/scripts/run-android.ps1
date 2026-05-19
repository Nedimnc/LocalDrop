# LocalDrop — Android dev build with correct JDK + env hints
$ErrorActionPreference = "Stop"

$jbr = "C:\Program Files\Android\Android Studio\jbr"
if (-not (Test-Path "$jbr\bin\java.exe")) {
  Write-Host "Android Studio JDK not found at: $jbr" -ForegroundColor Red
  Write-Host "Install Android Studio or set JAVA_HOME to a JDK 17+ path, then retry."
  exit 1
}

$env:JAVA_HOME = $jbr
$env:PATH = "$jbr\bin;$env:PATH"

$mobileRoot = Split-Path $PSScriptRoot -Parent
Set-Location $mobileRoot

if (-not (Test-Path ".env")) {
  Write-Host "Creating .env for Android emulator (10.0.2.2:3001)..." -ForegroundColor Yellow
  Copy-Item ".env.example" ".env"
}

Write-Host "JAVA_HOME=$env:JAVA_HOME"
Write-Host "EXPO_PUBLIC_SIGNAL_URL from .env:"
Get-Content ".env" | Select-String "EXPO_PUBLIC"

npx expo run:android @args
