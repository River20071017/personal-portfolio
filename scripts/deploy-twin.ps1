<#
  一键部署「数字分身」后端（Windows PowerShell）

  用法（在项目根目录）：
      .\scripts\deploy-twin.ps1
  若提示「禁止运行脚本」，改用：
      powershell -ExecutionPolicy Bypass -File .\scripts\deploy-twin.ps1

  它会依次做：
      1. 检查 node
      2. supabase login   打开浏览器，用你自己的账号登录
      3. supabase link    可能要输一次数据库密码
      4. 让你粘 API Key 并写进 Secrets（输入不回显）
      5. 部署 twin-chat 函数
      6. 用 GET 探一下地址，确认已上线

  注意：$ref 已经填好（gukgiytokqmrnhlsrgzl），换项目时才需要改。
#>

param(
  [string]$ApiKey = ''
)

$ErrorActionPreference = 'Stop'

# ↓↓↓ 换项目时只改这一行 ↓↓↓
$ref    = 'gukgiytokqmrnhlsrgzl'
$fnName = 'twin-chat'
$url    = "https://$ref.supabase.co/functions/v1/$fnName"

function Step($n, $t) { Write-Host ''; Write-Host "[$n] $t" -ForegroundColor Cyan }
function Bad($m) { Write-Host ''; Write-Host " x  $m" -ForegroundColor Red; exit 1 }

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

Step 0 'Check environment'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Bad 'Node.js not found. Install Node.js LTS first: https://nodejs.org'
}
Write-Host ('  node ' + (node --version))
if (-not (Test-Path "supabase/functions/$fnName/index.ts")) {
  Bad "Cannot find supabase/functions/$fnName/index.ts - run this from the project root"
}

Step 1 'Log in to Supabase (browser will open)'
npx.cmd --yes supabase@latest login

Step 2 "Link project $ref"
npx.cmd --yes supabase@latest link --project-ref $ref

Step 3 'Set the model API key'
if (-not $ApiKey) {
  $secure = Read-Host 'Paste your DeepSeek API key (input is hidden)' -AsSecureString
  $bstr   = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try   { $ApiKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
if (-not $ApiKey.StartsWith('sk-')) {
  Bad 'That key does not look right (should start with sk-). Check for extra spaces.'
}
npx.cmd --yes supabase@latest secrets set "TWIN_API_KEY=$ApiKey"

Step 4 'Deploy the function (JWT verification off - visitors are anonymous)'
npx.cmd --yes supabase@latest functions deploy $fnName --no-verify-jwt

Step 5 'Verify it is live'
$code = 0
try {
  $r = Invoke-WebRequest -Uri $url -Method Get -UseBasicParsing -TimeoutSec 25
  $code = [int]$r.StatusCode
} catch {
  if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
}

switch ($code) {
  405     { Write-Host '  Live. GET returns 405, as expected.' -ForegroundColor Green }
  404     { Bad 'Function not found - deploy probably failed' }
  200     { Write-Host '  Live. GET returns 200.' -ForegroundColor Green }
  default { Write-Host "  Got $code. Maybe not propagated yet, retry in 30s." -ForegroundColor Yellow }
}

Write-Host ''
Write-Host 'Done. Endpoint:' -ForegroundColor Green
Write-Host "  $url"
Write-Host ''
Write-Host 'Next: open twin-lab.html, paste that URL, click "Run all".'
Write-Host 'If step 4 fails with a Docker error, skip this script and paste the function in the Dashboard instead.'
