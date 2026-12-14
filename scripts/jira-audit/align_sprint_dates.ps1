<#
.SYNOPSIS
  Aligns Jira G20 Sprint start/end dates (Sprints 5, 6, 9-15) to match the Spreadsheet
  Task Management dates. Reports cleanly if Jira blocks editing dates on closed sprints.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-audit\align_sprint_dates.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl = "https://grainrise.atlassian.net"
$BoardId = 35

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

function Invoke-JiraApi($Method, $Path, $Body = $null) {
  $uri = "$BaseUrl$Path"
  try {
    if ($null -ne $Body) {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 10 -Compress))
      return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers -Body $bytes
    }
    return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers
  } catch {
    $statusCode = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    $errBody = ""
    if ($_.Exception.Response) {
      try {
        $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errBody = $sr.ReadToEnd(); $sr.Close()
      } catch {}
    }
    throw "HTTP $statusCode : $errBody"
  }
}

$Targets = @(
  @{ id = 72; name = "G20 Sprint 5";  start = "2026-09-08T08:00:00.000+08:00"; end = "2026-09-17T23:59:00.000+08:00" },
  @{ id = 73; name = "G20 Sprint 6";  start = "2026-09-17T08:00:00.000+08:00"; end = "2026-10-05T23:59:00.000+08:00" },
  @{ id = 76; name = "G20 Sprint 9";  start = "2026-10-19T08:00:00.000+08:00"; end = "2026-11-06T23:59:00.000+08:00" },
  @{ id = 77; name = "G20 Sprint 10"; start = "2026-11-06T08:00:00.000+08:00"; end = "2026-11-19T23:59:00.000+08:00" },
  @{ id = 78; name = "G20 Sprint 11"; start = "2026-11-19T08:00:00.000+08:00"; end = "2026-11-29T23:59:00.000+08:00" },
  @{ id = 79; name = "G20 Sprint 12"; start = "2026-11-29T08:00:00.000+08:00"; end = "2026-12-13T23:59:00.000+08:00" },
  @{ id = 80; name = "G20 Sprint 13"; start = "2026-12-13T08:00:00.000+08:00"; end = "2026-12-20T23:59:00.000+08:00" },
  @{ id = 81; name = "G20 Sprint 14"; start = "2026-12-20T08:00:00.000+08:00"; end = "2026-12-31T23:59:00.000+08:00" },
  @{ id = 82; name = "G20 Sprint 15"; start = "2026-12-31T08:00:00.000+08:00"; end = "2027-01-15T23:59:00.000+08:00" }
)

Write-Host "Updating 9 sprint dates on Board $BoardId..." -ForegroundColor Cyan
$ok = 0; $fail = 0
foreach ($t in $Targets) {
  try {
    Invoke-JiraApi "POST" "/rest/agile/1.0/sprint/$($t.id)" @{
      name      = $t.name
      startDate = $t.start
      endDate   = $t.end
    } | Out-Null
    Write-Host "  [UPDATED] $($t.name) (ID $($t.id)) -> $($t.start.Substring(0,10)) .. $($t.end.Substring(0,10))" -ForegroundColor Green
    $ok++
  } catch {
    Write-Warning "  [BLOCKED] $($t.name) (ID $($t.id)): $_"
    $fail++
  }
}

Write-Host "`nDone: $ok updated, $fail blocked." -ForegroundColor Cyan
