param([switch]$Compact)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force .models | Out-Null
function Get-NutriqAsset([string]$Uri,[string]$FileName,[string]$Digest) {
    $target = Join-Path '.models' $FileName
    if (Test-Path -LiteralPath $target) {
        if ((Get-FileHash -LiteralPath $target).Hash -eq $Digest) {return}
        throw "Different file already exists at $target. Move it before retrying."
    }
    $temp = $target + '.partial'
    curl.exe --fail --location --retry 3 --output $temp $Uri
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $temp).Hash -ne $Digest) {
        throw "Download or checksum failed for $FileName"
    }
    Move-Item -LiteralPath $temp -Destination $target
}
if ($Compact) {
$base = 'https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/main'
Get-NutriqAsset "$base/Qwen3VL-2B-Instruct-Q4_K_M.gguf" model.gguf 089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae
Get-NutriqAsset "$base/mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf" vision.gguf f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82
} else {
    $base = 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main'
    Get-NutriqAsset "$base/Qwen3VL-4B-Instruct-Q4_K_M.gguf" Qwen3VL-4B-Instruct-Q4_K_M.gguf 66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a
    Get-NutriqAsset "$base/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf" mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf 30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d
}
Get-NutriqAsset 'https://github.com/ggml-org/llama.cpp/releases/download/b13718/llama-b13718-bin-win-vulkan-x64.zip' llama.zip 5d23e70dfc05201518b05ec7d5b3f475c8a068febf9faf86e79d6d717597f5af
if (!(Test-Path -LiteralPath '.models/llama/llama-server.exe')) {
    Expand-Archive -LiteralPath '.models/llama.zip' -DestinationPath '.models/llama'
}
Write-Output 'Ready. Run npm.cmd run launch.'
