$ErrorActionPreference = 'Stop'

$project = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $project
$tools = 'C:\Users\_\AppData\Local\Temp\opencode\apkbuild'
$aapt2 = Join-Path $tools 'aapt2.exe'
$androidJar = Join-Path $tools 'android.jar'
$r8 = Join-Path $tools 'r8.jar'
$jdkBin = Join-Path $env:JAVA_HOME 'bin'
$javaExe = Join-Path $jdkBin 'java.exe'
$keytool = Join-Path $jdkBin 'keytool.exe'
$jarsigner = Join-Path $jdkBin 'jarsigner.exe'

if (-not (Test-Path $aapt2)) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $jar = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $tools 'aapt2.jar'))
  try {
    $entry = $jar.GetEntry('aapt2.exe')
    $dest = [System.IO.File]::Create($aapt2)
    $stream = $entry.Open()
    $stream.CopyTo($dest)
    $stream.Dispose()
    $dest.Dispose()
  } finally { $jar.Dispose() }
}

$work = Join-Path $project 'build'
Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $work, "$work\gen", "$work\classes", "$work\dex" | Out-Null

# Bundle the exact same web files the local server serves.
$assets = Join-Path $project 'assets'
Remove-Item -LiteralPath $assets -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $assets | Out-Null
Copy-Item (Join-Path $root 'index.html') $assets -Force
Copy-Item (Join-Path $root 'styles.css') $assets -Force
Copy-Item (Join-Path $root 'app.js') $assets -Force
Copy-Item -LiteralPath $assets (Join-Path $work 'assets') -Recurse -Force

Write-Host '1/6 Compiling resources...'
& $aapt2 compile --dir (Join-Path $project 'res') -o "$work\compiled.flata"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile failed' }

Write-Host '2/6 Linking manifest and resources...'
& $aapt2 link -o "$work\unsigned.apk" -I $androidJar --manifest (Join-Path $project 'AndroidManifest.xml') -R "$work\compiled.flata" --java "$work\gen" --auto-add-overlay --min-sdk-version 21 --target-sdk-version 29 --version-code 1 --version-name '1.0'
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link failed' }

Write-Host '3/6 Compiling Java...'
$javaSources = @((Join-Path $project 'src\com\example\maryos\MainActivity.java')) + @(Get-ChildItem "$work\gen" -Recurse -Filter *.java | ForEach-Object FullName)
& javac -source 8 -target 8 -cp $androidJar -d "$work\classes" $javaSources
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Write-Host '4/6 Dexing...'
$classFiles = Get-ChildItem "$work\classes" -Recurse -Filter *.class | ForEach-Object FullName
& $javaExe -cp $r8 com.android.tools.r8.D8 --min-api 21 --output "$work\dex" $classFiles
if ($LASTEXITCODE -ne 0) { throw 'D8 failed' }

Write-Host '5/6 Adding dex and assets to APK...'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apkPath = Join-Path $work 'unsigned.apk'
$zip = [System.IO.Compression.ZipFile]::Open($apkPath, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $dexSource = [System.IO.File]::OpenRead("$work\dex\classes.dex")
  $dexEntry = $zip.CreateEntry('classes.dex', [System.IO.Compression.CompressionLevel]::Optimal)
  $dexDest = $dexEntry.Open()
  $dexSource.CopyTo($dexDest)
  $dexDest.Dispose()
  $dexSource.Dispose()

  foreach ($file in Get-ChildItem (Join-Path $work 'assets') -Recurse -File) {
    $relative = $file.FullName.Substring((Join-Path $work 'assets').Length).TrimStart('\', '/').Replace('\', '/')
    $entry = $zip.CreateEntry("assets/$relative", [System.IO.Compression.CompressionLevel]::Optimal)
    $source = [System.IO.File]::OpenRead($file.FullName)
    $dest = $entry.Open()
    $source.CopyTo($dest)
    $dest.Dispose()
    $source.Dispose()
  }
} finally { $zip.Dispose() }

Write-Host '6/6 Signing APK...'
$keystore = Join-Path $project 'maryos.jks'
if (-not (Test-Path $keystore)) {
  & $keytool -genkeypair -keystore $keystore -storepass maryos123 -keypass maryos123 -alias maryos -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Mary-OS, OU=Local, O=Local, L=NA, S=NA, C=US' -noprompt
  if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
}
$out = Join-Path $root 'MaryOS.apk'
Remove-Item -LiteralPath $out -Force -ErrorAction SilentlyContinue
& $jarsigner -keystore $keystore -storepass maryos123 -keypass maryos123 -signedjar $out $apkPath maryos
if ($LASTEXITCODE -ne 0) { throw 'jarsigner failed' }

"APK built: $out ($((Get-Item $out).Length) bytes)"
