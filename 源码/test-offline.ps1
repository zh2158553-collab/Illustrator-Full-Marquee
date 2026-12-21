$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  & .\build.ps1
  $compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  & $compiler /nologo /codepage:65001 /target:exe /main:Tests /platform:x64 /r:System.Windows.Forms.dll /r:System.Drawing.dll /win32manifest:app.manifest /out:Tests.exe Test.cs Marquee.cs
  if ($LASTEXITCODE) { throw 'Test compile failed' }
  & .\Tests.exe
  if ($LASTEXITCODE) { throw 'Test failed' }
  node .\selection_test.cjs
  if ($LASTEXITCODE) { throw 'Selection tests failed' }
  & $compiler /nologo /codepage:65001 /target:exe /main:KeyTests /platform:x64 /r:System.Windows.Forms.dll /out:KeyTests.exe KeyTests.cs QuickKey.cs
  if ($LASTEXITCODE) { throw 'Shortcut test compile failed' }
  & .\KeyTests.exe
  if ($LASTEXITCODE) { throw 'Shortcut test failed' }
  node .\key_test.cjs
  if ($LASTEXITCODE) { throw 'Shortcut panel flow failed' }
  node .\fast_test.cjs
  if ($LASTEXITCODE) { throw 'Optimized path test failed' }
  $dir=Join-Path $PSScriptRoot '..\com.fullmarquee.illustrator'
  $manifest=[xml](Get-Content -LiteralPath "$dir\CSXS\manifest.xml" -Raw -Encoding UTF8)
  $ui=$manifest.ExtensionManifest.DispatchInfoList.Extension.DispatchInfo
  if ($ui.UI.Menu -ne '全部框选' -or !(Test-Path -LiteralPath (Join-Path $dir $ui.Resources.MainPath))) {throw 'Bad manifest'}
  'PASS plug-in manifest and main panel path.'
} finally { Pop-Location }

