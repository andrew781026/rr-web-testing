# Windows engine for scripts/narration.mjs (run `npm run narration`, which also writes the durations):
# synthesizes narration/lines.json into public/narration/<scene>.wav with the built-in OneCore voices.
#   -Voice Yating | Zhiwei | Hanhan   -Rate 0.5–6.0   -Only pain,replay (comma-separated scene keys)
param([string]$Voice = 'Yating', [double]$Rate = 1.15, [string]$Only = '')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-WinRt($operation, [Type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  $task.Result
}

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$synth.Voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
  Where-Object { $_.DisplayName -like "*$Voice*" } | Select-Object -First 1
if (-not $synth.Voice) { throw "Voice '$Voice' is not installed" }
$synth.Options.SpeakingRate = $Rate

$lines = Get-Content -Raw -Encoding UTF8 (Join-Path $root 'narration/lines.json') | ConvertFrom-Json
$outDir = Join-Path $root 'public/narration'
New-Item -ItemType Directory -Force $outDir | Out-Null

$keys = if ($Only) { $Only -split ',' } else { $lines.PSObject.Properties.Name }
foreach ($key in $keys) {
  $stream = Wait-WinRt ($synth.SynthesizeTextToStreamAsync($lines.$key)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $size = [uint32]$stream.Size
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $null = Wait-WinRt ($reader.LoadAsync($size)) ([uint32])
  $bytes = New-Object byte[] $size
  $reader.ReadBytes($bytes)
  [IO.File]::WriteAllBytes((Join-Path $outDir "$key.wav"), $bytes)
}
Write-Host "voice: $($synth.Voice.DisplayName), rate: $Rate"
