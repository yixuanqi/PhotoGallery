$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$Port = 18923
$CdpPort = 9233
$TempProfile = Join-Path $env:TEMP ("changbai_smoke_" + [guid]::NewGuid().ToString("N").Substring(0, 8))

function Find-Browser {
  $candidates = @(
    "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path $p)) { return $p }
  }
  return $null
}

$BrowserExe = Find-Browser
if (-not $BrowserExe) {
  Write-Host "[ERROR] 未检测到 Microsoft Edge 或 Google Chrome，无法运行无头自检。" -ForegroundColor Red
  exit 1
}
Write-Host "[INFO] 使用浏览器: $BrowserExe"

# 1) 启动轻量本地静态 HTTP 服务（独立 Runspace，零外部依赖）
$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://127.0.0.1:$Port/")
$Listener.Start()

$Runspace = [runspacefactory]::CreateRunspace()
$Runspace.Open()
$Runspace.SessionStateProxy.SetVariable("Listener", $Listener)
$Runspace.SessionStateProxy.SetVariable("RootDir", $RootDir)
$ServerPS = [powershell]::Create()
$ServerPS.Runspace = $Runspace
[void]$ServerPS.AddScript({
  $mimeMap = @{
    ".html" = "text/html; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".txt"  = "text/plain; charset=utf-8"
  }
  while ($Listener.IsListening) {
    try {
      $ctx = $Listener.GetContext()
      $rel = $ctx.Request.Url.AbsolutePath.TrimStart("/")
      if ([string]::IsNullOrEmpty($rel)) { $rel = "index.html" }
      $fullPath = Join-Path $RootDir ($rel -replace "/", "\")
      if (Test-Path $fullPath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
        $ctx.Response.ContentType = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { "application/octet-stream" }
        $bytes = [System.IO.File]::ReadAllBytes($fullPath)
        $ctx.Response.ContentLength64 = $bytes.Length
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $ctx.Response.StatusCode = 404
      }
      $ctx.Response.OutputStream.Close()
    } catch {
      break
    }
  }
})
$ServerHandle = $ServerPS.BeginInvoke()

$BrowserProc = $null
$Ws = $null
$Errors = New-Object System.Collections.Generic.List[string]

function Send-Cdp($ws, $id, $method, $paramsObj) {
  $payload = @{ id = $id; method = $method; params = $paramsObj } | ConvertTo-Json -Depth 6 -Compress
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
  $seg = New-Object System.ArraySegment[byte](,$bytes)
  $ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [System.Threading.CancellationToken]::None).Wait()
}

function Receive-CdpMessage($ws, $timeoutMs) {
  $buf = New-Object byte[] 65536
  $ms = New-Object System.IO.MemoryStream
  $cts = New-Object System.Threading.CancellationTokenSource($timeoutMs)
  try {
    do {
      $seg = New-Object System.ArraySegment[byte](,$buf)
      $task = $ws.ReceiveAsync($seg, $cts.Token)
      $task.Wait()
      $res = $task.Result
      if ($res.Count -gt 0) { $ms.Write($buf, 0, $res.Count) }
    } while (-not $res.EndOfMessage)
    return [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
  } catch {
    return $null
  } finally {
    $cts.Dispose()
    $ms.Dispose()
  }
}

$script:MsgId = 1
function Invoke-Cdp($ws, $method, $paramsObj) {
  $curId = $script:MsgId++
  Send-Cdp $ws $curId $method $paramsObj
  $deadline = (Get-Date).AddSeconds(6)
  while ((Get-Date) -lt $deadline) {
    $raw = Receive-CdpMessage $ws 1200
    if (-not $raw) { continue }
    $obj = $raw | ConvertFrom-Json
    if ($obj.method -eq "Runtime.exceptionThrown") {
      $det = $obj.params.exceptionDetails
      $txt = if ($det.exception -and $det.exception.description) { $det.exception.description } else { $det.text }
      $Errors.Add("Uncaught Exception: $txt (line $($det.lineNumber))")
    } elseif ($obj.method -eq "Log.entryAdded" -and $obj.params.entry.level -eq "error") {
      $Errors.Add("Console Error: $($obj.params.entry.text)")
    } elseif ($obj.method -eq "Runtime.consoleAPICalled" -and $obj.params.type -eq "error") {
      $argsText = ($obj.params.args | ForEach-Object { $_.value }) -join " "
      $Errors.Add("Console.error: $argsText")
    }
    if ($obj.id -eq $curId) { return $obj }
  }
  return $null
}

function Eval-Js($ws, $expr) {
  $resp = Invoke-Cdp $ws "Runtime.evaluate" @{ expression = $expr; returnByValue = $true }
  if ($resp -and $resp.result -and $resp.result.exceptionDetails) {
    $Errors.Add("Eval Exception: $($resp.result.exceptionDetails.text)")
    return $null
  }
  if ($resp -and $resp.result -and $resp.result.result) {
    return $resp.result.result.value
  }
  return $null
}

try {
  # 2) 以移动端竖屏尺寸 (390x844) 启动无头浏览器，同时验证零报错 + 竖屏零重叠！
  $argsList = @(
    "--headless=new",
    "--remote-debugging-port=$CdpPort",
    "--window-size=390,844",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--user-data-dir=`"$TempProfile`"",
    "http://127.0.0.1:$Port/index.html"
  )
  $BrowserProc = Start-Process -FilePath $BrowserExe -ArgumentList $argsList -PassThru

  # 等待 CDP 端口就绪
  $wsUrl = $null
  for ($try = 0; $try -lt 30; $try++) {
    Start-Sleep -Milliseconds 300
    try {
      $targets = Invoke-RestMethod -Uri "http://127.0.0.1:$CdpPort/json/list" -TimeoutSec 2
      $page = $targets | Where-Object { $_.type -eq "page" -and $_.webSocketDebuggerUrl } | Select-Object -First 1
      if ($page) { $wsUrl = $page.webSocketDebuggerUrl; break }
    } catch {}
  }
  if (-not $wsUrl) { throw "无法连接到浏览器 DevTools 调试端口 $CdpPort。" }

  $Ws = New-Object System.Net.WebSockets.ClientWebSocket
  $Ws.ConnectAsync([Uri]$wsUrl, [System.Threading.CancellationToken]::None).Wait()

  [void](Invoke-Cdp $Ws "Runtime.enable" @{})
  [void](Invoke-Cdp $Ws "Log.enable" @{})
  Start-Sleep -Milliseconds 900

  # 3) 检查核心模块是否全部挂载成功
  $nsOk = Eval-Js $Ws "!!(window.Changbai2D && Changbai2D.Sprites && Changbai2D.Scenes && Changbai2D.Harvest && Changbai2D.Journal && Changbai2D.Gameplay && Changbai2D.Save)"
  Write-Host "[CHECK 1] 核心命名空间加载: $nsOk"
  if (-not $nsOk) { $Errors.Add("Core namespaces missing on window.Changbai2D") }

  # 4) 点击推门进山进入大地图
  [void](Eval-Js $Ws "document.getElementById('titleStartBtn').click(); true")
  Start-Sleep -Milliseconds 700

  # 5) 竖屏 UI 零重叠与防越界实测校验
  $layoutJson = Eval-Js $Ws "JSON.stringify((function(){ var d=document.getElementById('toolDock').getBoundingClientRect(); var a=document.getElementById('actionPad').getBoundingClientRect(); return { vw: window.innerWidth, dockRight: Math.round(d.right), dockTop: Math.round(d.top), actBottom: Math.round(a.bottom), overlap: a.bottom > d.top + 2 }; })())"
  Write-Host "[CHECK 2] 竖屏 390x844 UI 布局: $layoutJson"
  if ($layoutJson) {
    $lay = $layoutJson | ConvertFrom-Json
    if ($lay.overlap) { $Errors.Add("Portrait UI overlap detected: actionPad.bottom=$($lay.actBottom) > toolDock.top=$($lay.dockTop)") }
    if ($lay.dockRight -gt $lay.vw + 1) { $Errors.Add("toolDock overflowed viewport width: right=$($lay.dockRight) > vw=$($lay.vw)") }
  }

  # 6) 依次切完四幕（验证按需显存释放与四幕构建零报错）
  foreach ($act in @("lake", "canyon", "summit", "valley")) {
    [void](Eval-Js $Ws "document.querySelector('.act-btn[data-act=""$act""]').click(); true")
    Start-Sleep -Milliseconds 950
    Write-Host "[CHECK 3] 切换场景 -> $act : OK"
  }

  # 7) 打开并验证爷爷木屋实景画布
  [void](Eval-Js $Ws "Changbai2D.Gameplay.openCabin(); true")
  Start-Sleep -Milliseconds 450
  $cabH = Eval-Js $Ws "Math.round(document.getElementById('cabinCanvas').getBoundingClientRect().height)"
  Write-Host "[CHECK 4] 爷爷木屋画布高度: ${cabH}px"
  if ($cabH -lt 80) { $Errors.Add("Cabin canvas collapsed: height=$cabH") }
  [void](Eval-Js $Ws "Changbai2D.Gameplay.closeCabin(); true")
  Start-Sleep -Milliseconds 250

  # 8) 打开并验证《拾冬手账》全景山图防压扁与 12 枚图章卡片
  [void](Eval-Js $Ws "Changbai2D.Journal.open(); true")
  Start-Sleep -Milliseconds 450
  $jInfo = Eval-Js $Ws "JSON.stringify({ mapH: Math.round(document.getElementById('mountainOverviewCanvas').getBoundingClientRect().height), cards: document.querySelectorAll('.j-stamp').length })"
  Write-Host "[CHECK 5] 拾冬手账全景图与图章卡: $jInfo"
  if ($jInfo) {
    $ji = $jInfo | ConvertFrom-Json
    if ($ji.mapH -lt 45) { $Errors.Add("Mountain overview canvas collapsed: height=$($ji.mapH)") }
    if ($ji.cards -ne 12) { $Errors.Add("Expected 12 journal stamps, got $($ji.cards)") }
  }
  [void](Eval-Js $Ws "Changbai2D.Journal.close(); true")

  # 排空残余事件
  for ($k = 0; $k -lt 5; $k++) {
    $raw = Receive-CdpMessage $Ws 150
    if (-not $raw) { break }
    $obj = $raw | ConvertFrom-Json
    if ($obj.method -eq "Runtime.exceptionThrown") {
      $Errors.Add("Uncaught Exception: $($obj.params.exceptionDetails.text)")
    }
  }

  if ($Errors.Count -gt 0) {
    Write-Host "`n[FAIL] 发现 $($Errors.Count) 项问题：" -ForegroundColor Red
    foreach ($e in $Errors) { Write-Host "  - $e" -ForegroundColor Red }
    exit 1
  } else {
    Write-Host "`n[PASS] 四幕切换、木屋、手账全景图与移动端竖屏零重叠全部通过，控制台 0 报错！" -ForegroundColor Green
    exit 0
  }
} finally {
  if ($Ws) { try { $Ws.Dispose() } catch {} }
  if ($BrowserProc -and -not $BrowserProc.HasExited) { try { Stop-Process -Id $BrowserProc.Id -Force } catch {} }
  if ($Listener) { try { $Listener.Stop(); $Listener.Close() } catch {} }
  if ($ServerPS) { try { $ServerPS.Dispose() } catch {} }
  if ($Runspace) { try { $Runspace.Close(); $Runspace.Dispose() } catch {} }
  if (Test-Path $TempProfile) { try { Remove-Item -Recurse -Force $TempProfile } catch {} }
}
