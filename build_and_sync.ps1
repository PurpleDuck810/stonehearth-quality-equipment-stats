param(
   [string]$GameModsDir = 'C:\Program Files (x86)\Steam\steamapps\common\Stonehearth\mods',
   [switch]$SkipSync,
   [switch]$SkipSmod
)

$ErrorActionPreference = 'Stop'

$ModId = 'quality_equipment_stats'
$SourceDir = $PSScriptRoot
$TargetDir = Join-Path $GameModsDir $ModId
$DistDir = Join-Path $SourceDir 'dist'
$SmodPath = Join-Path $DistDir ($ModId + '.smod')

$ExcludeNames = @('dist', 'build_and_sync.ps1', '.git', '.gitignore')

function Get-ModFiles([string]$Root) {
   Get-ChildItem -Path $Root -Recurse -File | Where-Object {
      $rel = $_.FullName.Substring($Root.Length).TrimStart('\', '/')
      $top = ($rel -split '[\\/]')[0]
      $ExcludeNames -notcontains $top
   }
}

$files = Get-ModFiles $SourceDir

if (-not $SkipSync) {
   if (-not (Test-Path $GameModsDir)) {
      throw "未找到游戏mods目录：$GameModsDir"
   }
   if (Test-Path $TargetDir) {
      Remove-Item -Path $TargetDir -Recurse -Force
   }
   New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

   foreach ($file in $files) {
      $rel = $file.FullName.Substring($SourceDir.Length).TrimStart('\', '/')
      $dest = Join-Path $TargetDir $rel
      $destParent = Split-Path -Path $dest -Parent
      if (-not (Test-Path $destParent)) {
         New-Item -ItemType Directory -Path $destParent -Force | Out-Null
      }
      Copy-Item -Path $file.FullName -Destination $dest -Force
   }
   Write-Host "已同步Mod到游戏目录：$TargetDir"
}

if (-not $SkipSmod) {
   Add-Type -AssemblyName System.IO.Compression
   Add-Type -AssemblyName System.IO.Compression.FileSystem
   if (-not (Test-Path $DistDir)) {
      New-Item -ItemType Directory -Path $DistDir -Force | Out-Null
   }
   if (Test-Path $SmodPath) {
      Remove-Item -Path $SmodPath -Force
   }

   $zip = [System.IO.Compression.ZipFile]::Open($SmodPath, [System.IO.Compression.ZipArchiveMode]::Create)
   try {
      foreach ($file in $files) {
         $rel = $file.FullName.Substring($SourceDir.Length).TrimStart('\', '/') -replace '\\', '/'
         $entryName = "$ModId/$rel"
         [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip,
            $file.FullName,
            $entryName,
            [System.IO.Compression.CompressionLevel]::Optimal
         ) | Out-Null
      }
   } finally {
      $zip.Dispose()
   }
   Write-Host "已生成SMOD安装包：$SmodPath"
}
