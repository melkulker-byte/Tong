<#
Starts Tong on this PC at http://127.0.0.1:8080. Press Ctrl+C to stop everything it started.
  scripts\dev.ps1           calls, practice and written help
  scripts\dev.ps1 -Models   also the speech and tutor models. Needs about 10 GB of free memory and a 12 GB GPU.
#>
param([switch]$Models)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
New-Item -ItemType Directory -Force data\logs | Out-Null
$started = @()
function Start-Part($name, $exe, $list, $dir = '.') {
    Write-Host "Starting $name (log: data\logs\$name.err.log)"
    Start-Process $exe $list -WorkingDirectory $dir -PassThru -WindowStyle Hidden -RedirectStandardOutput "data\logs\$name.log" -RedirectStandardError "data\logs\$name.err.log"
}
function Wait-Part($name, $url, $part) {
    for ($i = 0; $i -lt 180; $i++) {
        if ($part.HasExited) { throw "$name stopped. Read data\logs\$name.err.log." }
        try { Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2 | Out-Null; return } catch { Start-Sleep 1 }
    }
    throw "$name took too long. Read data\logs\$name.err.log."
}
try {
    docker compose up -d --wait
    if ($LASTEXITCODE) { throw 'The database did not start. Open Docker Desktop, wait until it is running, and try again.' }
    $video = Start-Part livekit (Resolve-Path .tools\livekit\livekit-server.exe) '--dev', '--bind', '127.0.0.1', '--node-ip', '127.0.0.1'
    $started += $video
    Wait-Part livekit http://127.0.0.1:7880 $video
    if ($Models) {
        $free = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB, 1)
        if ($free -lt 10) { Write-Warning "Only $free GB of memory is free. Close some apps if this PC slows down." }
        # The tutor goes first and leaves 5.2 GB of the GPU for speech.
        $model = Resolve-Path .tools\models\Qwen3.6-35B-A3B-UD-IQ3_S.gguf
        $tutor = Start-Part tutor (Resolve-Path .tools\llama\llama-server.exe) '-m', "`"$model`"", '--host', '127.0.0.1', '--port', '8002', '-c', '8192', '-np', '1', '--fit', 'on', '--fit-target', '5200', '--reasoning', 'off', '--jinja', '--no-webui'
        $started += $tutor
        $speech = Start-Part speech (Resolve-Path speech\.venv\Scripts\python.exe) '-m', 'uvicorn', 'serve:app', '--port', '8001', '--log-level', 'warning' speech
        $started += $speech
        Wait-Part tutor http://127.0.0.1:8002/health $tutor
        Wait-Part speech http://127.0.0.1:8001/health $speech
        $env:TUTOR_URL = 'http://127.0.0.1:8002/v1'
        $env:SPEECH_URL = 'http://127.0.0.1:8001/v1'
    }
    if (-not (Test-Path web\node_modules)) { npm --prefix web ci }
    if (-not (Test-Path web\src\lib\wasm)) { npm --prefix web run wasm }
    npm --prefix web run build
    if ($LASTEXITCODE) { throw 'The web app did not build.' }
    cargo run -p tong-server
} finally {
    # Windows gives Python a launcher and a worker, so stop the whole family of each program we started.
    $started | Where-Object { $_ -and -not $_.HasExited } | ForEach-Object { taskkill /PID $_.Id /T /F | Out-Null }
}
