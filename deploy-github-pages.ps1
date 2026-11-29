param(
  [string]$RepoName = "shaurkhan-max-miniapp",
  [string]$Description = "ШАУРХАН — MAX Mini App Demo & Коммерческое предложение",
  [string]$Token = ""
)

$ErrorActionPreference = "Continue"

Write-Host "=== 1. Проверка авторизации GitHub в Git Credential Manager ===" -ForegroundColor Cyan
if ($Token) {
  Write-Host "Сохраняю токен в системное хранилище Git Credential Manager..." -ForegroundColor Cyan
  $authHeaders = @{
    "Authorization" = "Bearer $Token"
    "Accept"        = "application/vnd.github+json"
    "User-Agent"    = "Antigravity-MAX-Deployer"
  }
  $me = Invoke-RestMethod -Uri "https://api.github.com/user" -Method Get -Headers $authHeaders
  $username = $me.login
  $token = $Token

  # Сохраняем в Windows Credential Manager через git credential-manager store
  $storeInput = "protocol=https`nhost=github.com`nusername=$username`npassword=$token`n`n"
  $storeInput | git credential-manager store
} else {
  $accounts = git credential-manager github list
  if (-not $accounts) {
    Write-Host "Аккаунт GitHub ещё не привязан в Windows Credential Manager. Запускаю авторизацию..." -ForegroundColor Yellow
    git credential-manager github login --device --no-ui
  }

  # Получаем сохранённый токен из Git Credential Manager
  $credInput = "protocol=https`nhost=github.com`n`n"
  $credOutput = $credInput | git credential-manager get
  $username = ""
  $token = ""
  foreach ($line in ($credOutput -split "`r?`n")) {
    if ($line -match "^username=(.+)$") { $username = $Matches[1].Trim() }
    if ($line -match "^password=(.+)$") { $token = $Matches[1].Trim() }
  }
}

if (-not $token) {
  throw "Не удалось получить токен GitHub из Git Credential Manager."
}

Write-Host "✅ Авторизован как: $username" -ForegroundColor Green

$headers = @{
  "Authorization" = "Bearer $token"
  "Accept"        = "application/vnd.github+json"
  "User-Agent"    = "Antigravity-MAX-Deployer"
  "X-GitHub-Api-Version" = "2022-11-28"
}

Write-Host "=== 2. Создание/проверка репозитория $username/$RepoName ===" -ForegroundColor Cyan
$repoUrl = "https://api.github.com/repos/$username/$RepoName"
$repoExists = $false
try {
  $null = Invoke-RestMethod -Uri $repoUrl -Method Get -Headers $headers
  $repoExists = $true
  Write-Host "Репозиторий $username/$RepoName уже существует." -ForegroundColor Green
} catch {
  Write-Host "Создаю новый публичный репозиторий $username/$RepoName..." -ForegroundColor Yellow
  $createBody = @{
    name        = $RepoName
    description = $Description
    private     = $false
    auto_init   = $false
  } | ConvertTo-Json
  $null = Invoke-RestMethod -Uri "https://api.github.com/user/repos" -Method Post -Headers $headers -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($createBody))
  Write-Host "✅ Репозиторий $username/$RepoName создан!" -ForegroundColor Green
}

Write-Host "=== 3. Отправка файлов на GitHub (git push) ===" -ForegroundColor Cyan
$remoteUrl = "https://github.com/$username/$RepoName.git"
$existingRemote = git remote 2>$null
if ($existingRemote -contains "origin") {
  git remote set-url origin $remoteUrl
} else {
  git remote add origin $remoteUrl
}

git branch -M main
git push -u origin main --force

Write-Host "=== 4. Включение GitHub Pages ===" -ForegroundColor Cyan
$pagesApiUrl = "https://api.github.com/repos/$username/$RepoName/pages"
$pagesBody = @{
  source = @{
    branch = "main"
    path   = "/"
  }
} | ConvertTo-Json -Depth 3

try {
  $null = Invoke-RestMethod -Uri $pagesApiUrl -Method Post -Headers $headers -ContentType "application/json" -Body $pagesBody
  Write-Host "✅ GitHub Pages успешно включён!" -ForegroundColor Green
} catch {
  Write-Host "ℹ️ GitHub Pages уже активен или обновляется." -ForegroundColor Yellow
}

$ownerLower = $username.ToLower()
$liveBase = "https://$ownerLower.github.io/$RepoName"

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Green
Write-Host "🚀 ГОТОВО! Ссылки для клиента и бота в MAX (активируются через ~40-60 сек):" -ForegroundColor Green
Write-Host "📱 Mini App (для кнопки в боте MAX): $liveBase/index.html?mode=mobile" -ForegroundColor Cyan
Write-Host "🖥 Полный демо-стенд (3 колонки):    $liveBase/index.html" -ForegroundColor Cyan
Write-Host "📄 Коммерческое предложение (КП):    $liveBase/proposal.html" -ForegroundColor Cyan
Write-Host "==============================================================" -ForegroundColor Green
