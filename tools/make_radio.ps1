# Run with PowerShell 7 and the offline Windows Huihui Desktop voice.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$lines = [ordered]@{
    start = '最后一班接驳即将'
    stop  = '广播已恢复。最后一班接驳停靠北区操场，请在黄色标柱确认登车。'
    end   = '最后一班接驳即将发车。请坐稳。下一站，大学城校区。'
}
$destination = Join-Path $PSScriptRoot '../wushan/assets'
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(22050, 'Sixteen', 'Mono')
try {
    $voice.SelectVoice('Microsoft Huihui Desktop')
    $voice.Rate = 0
    $voice.Volume = 100
    foreach ($cue in $lines.Keys) {
        $file = Join-Path $destination "radio-$cue.wav"
        $voice.SetOutputToWaveFile($file, $format)
        $voice.Speak($lines[$cue])
        $voice.SetOutputToNull()
    }
} finally {
    $voice.Dispose()
}
