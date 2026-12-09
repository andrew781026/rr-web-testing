# Generates the AI voice-over with Windows' built-in (OneCore) speech voices.
#   narration/lines.json                     scene key -> narration text (edit this)
#   public/narration/<scene>.wav             generated audio
#   src/MockSentryIntro/narration.json       generated durations; scene lengths stretch to fit them
# Usage: npm run narration [-- -Voice Zhiwei -Rate 1.0]   (voices: Yating, Zhiwei, Hanhan; rate 0.5–6.0)
param([string]$Voice = 'Yating', [double]$Rate = 1.15)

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

$durations = [ordered]@{}
foreach ($prop in $lines.PSObject.Properties) {
  $stream = Wait-WinRt ($synth.SynthesizeTextToStreamAsync($prop.Value)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $size = [uint32]$stream.Size
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $null = Wait-WinRt ($reader.LoadAsync($size)) ([uint32])
  $bytes = New-Object byte[] $size
  $reader.ReadBytes($bytes)
  [IO.File]::WriteAllBytes((Join-Path $outDir "$($prop.Name).wav"), $bytes)

  # WAV: byte rate at offset 28; find the "data" chunk for the sample data size
  $byteRate = [BitConverter]::ToUInt32($bytes, 28)
  $pos = 12
  while ($pos -lt $bytes.Length - 8) {
    $id = [Text.Encoding]::ASCII.GetString($bytes, $pos, 4)
    $len = [BitConverter]::ToUInt32($bytes, $pos + 4)
    if ($id -eq 'data') { break }
    $pos += 8 + $len
  }
  $seconds = [math]::Round($len / $byteRate, 3)
  $durations[$prop.Name] = $seconds
  Write-Host ("{0,-12} {1,6:N2} s" -f $prop.Name, $seconds)
}

$json = ($durations | ConvertTo-Json) + "`n"
[IO.File]::WriteAllText((Join-Path $root 'src/MockSentryIntro/narration.json'), $json, (New-Object Text.UTF8Encoding $false))
Write-Host "voice: $($synth.Voice.DisplayName), rate: $Rate"
