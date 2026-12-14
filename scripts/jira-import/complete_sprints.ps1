<#
.SYNOPSIS
  Marks G20-478 and G20-467 as Done, then completes G20 Sprint 9 and
  sequentially starts & completes G20 Sprint 10 through G20 Sprint 15
  with their Nov 2026 - Jan 2027 dates.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-import\complete_sprints.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl = "https://grainrise.atlassian.net"

# --- Credentials ---
$Email = $env:JIRA_EMAIL
if (-not $Email) { $Email = Read-Host "Enter your Atlassian account email" }
$Email = $Email.Trim().Trim('"').Trim("'")

$Token = $env:JIRA_API_TOKEN
if (-not $Token) {
  $sec = Read-Host "Enter your Atlassian API token (hidden)" -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try { $Token = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
  finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
$Token = $Token.Trim().Trim('"').Trim("'")

$auth = "Basic " + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes("${Email}:${Token}"))
$Headers = @{
  "Authorization" = $auth
  "Accept"        = "application/json"
  "Content-Type"  = "application/json; charset=utf-8"
}

function Invoke-JiraApi {
  param([string]$Method, [string]$Path, [object]$Body = $null)
  $uri = "$BaseUrl$Path"
  try {
    if ($null -ne $Body) {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 10 -Compress))
      return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers -Body $bytes
    } else {
      return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers
    }
  } catch {
    $code = $null; $errBody = ""
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode
      try {
        $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errBody = $sr.ReadToEnd(); $sr.Close()
      } catch {}
    }
    throw "Jira API $Method $Path failed (HTTP $code): $errBody | $($_.Exception.Message)"
  }
}

# Verify auth
$me = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/myself"
Write-Host "Authenticated as: $($me.displayName)" -ForegroundColor Green

# 1. Mark G20-478 (last To Do item in Sprint 9) and G20-467 (Epic) as Done
foreach ($key in @("G20-478", "G20-467")) {
  try {
    $tr = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/issue/$key/transitions"
    $doneTr = $tr.transitions | Where-Object { $_.name -eq "Done" -or $_.to.name -eq "Done" } | Select-Object -First 1
    if ($doneTr) {
      Invoke-JiraApi -Method "POST" -Path "/rest/api/3/issue/$key/transitions" -Body @{ transition = @{ id = [string]$doneTr.id } } | Out-Null
      Write-Host "  [DONE] $key transitioned to Done" -ForegroundColor Green
    }
  } catch {
    Write-Warning "  Could not transition ${key}: $_"
  }
}

# 2. Sprints 9 through 15 in order
$Sprints = @(
  @{ id = 76; name = "G20 Sprint 9";  startDate = "2026-10-18T16:13:09.410Z"; endDate = "2026-11-01T16:13:00.000Z" },
  @{ id = 77; name = "G20 Sprint 10"; startDate = "2026-11-02T00:00:00.000+08:00"; endDate = "2026-11-16T23:59:00.000+08:00" },
  @{ id = 78; name = "G20 Sprint 11"; startDate = "2026-11-17T00:00:00.000+08:00"; endDate = "2026-12-01T23:59:00.000+08:00" },
  @{ id = 79; name = "G20 Sprint 12"; startDate = "2026-12-02T00:00:00.000+08:00"; endDate = "2026-12-16T23:59:00.000+08:00" },
  @{ id = 80; name = "G20 Sprint 13"; startDate = "2026-12-17T00:00:00.000+08:00"; endDate = "2026-12-31T23:59:00.000+08:00" },
  @{ id = 81; name = "G20 Sprint 14"; startDate = "2027-01-01T00:00:00.000+08:00"; endDate = "2027-01-15T23:59:00.000+08:00" },
  @{ id = 82; name = "G20 Sprint 15"; startDate = "2027-01-16T00:00:00.000+08:00"; endDate = "2027-01-31T23:59:00.000+08:00" }
)

Write-Host "`nCompleting Sprints 9 through 15..." -ForegroundColor Cyan
foreach ($sp in $Sprints) {
  $cur = Invoke-JiraApi -Method "GET" -Path "/rest/agile/1.0/sprint/$($sp.id)"
  if ($cur.state -eq "closed") {
    Write-Host "  [SKIP] $($sp.name) (ID $($sp.id)) is already closed." -ForegroundColor Yellow
    continue
  }
  if ($cur.state -eq "future") {
    Invoke-JiraApi -Method "POST" -Path "/rest/agile/1.0/sprint/$($sp.id)" -Body @{
      name      = $sp.name
      state     = "active"
      startDate = $sp.startDate
      endDate   = $sp.endDate
    } | Out-Null
    Write-Host "  [STARTED]   $($sp.name) (ID $($sp.id))" -ForegroundColor Cyan
  }
  Invoke-JiraApi -Method "POST" -Path "/rest/agile/1.0/sprint/$($sp.id)" -Body @{
    name      = $sp.name
    state     = "closed"
    startDate = $sp.startDate
    endDate   = $sp.endDate
  } | Out-Null
  Write-Host "  [COMPLETED] $($sp.name) (ID $($sp.id)) [$($sp.startDate.Substring(0,10)) to $($sp.endDate.Substring(0,10))]" -ForegroundColor Green
}

Write-Host "`nALL DONE! Sprints 9 through 15 are now completed." -ForegroundColor Green
