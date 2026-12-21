$ErrorActionPreference='Stop'
$directory=Join-Path $PSScriptRoot '..\com.fullmarquee.illustrator'
New-Item -ItemType Directory -Path $directory -Force | Out-Null
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /codepage:65001 /target:winexe /optimize+ /platform:x64 /warn:4 /warnaserror+ /r:System.Windows.Forms.dll /r:System.Drawing.dll "/win32manifest:$PSScriptRoot\app.manifest" "/out:$directory\Marquee.exe" "$PSScriptRoot\Marquee.cs"
if ($LASTEXITCODE -ne 0) { throw 'Compiler error' }
& $compiler /nologo /codepage:65001 /target:winexe /optimize+ /platform:x64 /warn:4 /warnaserror+ /r:System.Windows.Forms.dll "/win32manifest:$PSScriptRoot\app.manifest" "/out:$directory\QuickKey.exe" "$PSScriptRoot\QuickKey.cs"
if ($LASTEXITCODE -ne 0) { throw 'Shortcut compiler error' }

Get-Item -LiteralPath "$directory\Marquee.exe" | Select-Object Name,Length,LastWriteTime

