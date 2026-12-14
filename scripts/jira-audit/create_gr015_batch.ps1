<#
.SYNOPSIS
  Creates the 4 remaining approved missing issues (GR-015 Story + GR-016..GR-018 Subtasks)
  without assigning closed Sprint 1 on create (Jira blocks assigning closed sprints via API),
  sets Priority/Assignee/Done, and re-runs the read-only final audit.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-audit\create_gr015_batch.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl   = "https://grainrise.atlassian.net"
$Project   = "G20"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TruthPath = Join-Path $ScriptDir "spreadsheet_truth.json"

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
  if ($null -ne $Body) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 15 -Compress))
    return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers -Body $bytes
  }
  return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers
}

function New-AdfDoc([string]$Text) {
  return @{ type = "doc"; version = 1; content = @(@{ type = "paragraph"; content = @(@{ type = "text"; text = $Text }) }) }
}

function Set-IssueDone([string]$Key) {
  $tr = Invoke-JiraApi "GET" "/rest/api/3/issue/$Key/transitions"
  $doneTr = $tr.transitions | Where-Object { $_.name -eq "Done" -or $_.to.name -eq "Done" } | Select-Object -First 1
  if ($doneTr) { Invoke-JiraApi "POST" "/rest/api/3/issue/$Key/transitions" @{ transition = @{ id = [string]$doneTr.id } } | Out-Null }
}

$truth = Get-Content -LiteralPath $TruthPath -Raw -Encoding UTF8 | ConvertFrom-Json
$rowByTaskId = @{}
foreach ($r in $truth.tasks) { $rowByTaskId[$r.taskId] = $r }

$AccountIds = @{
  "Gamilla"  = "712020:9c18c337-99d6-437f-9ba3-b45cd2187373"
  "Belmonte" = "712020:411e8460-fded-423b-9418-2abdbd06e9dd"
  "Serva"    = "712020:13323396-ada8-4ca3-b841-f5dd09d103fe"
}
$IssueTypeIds = @{ "Story" = "10046"; "Sub-task" = "10044" }

# Create GR-015 Story under G20-2 (without closed Sprint 1)
$r15 = $rowByTaskId["GR-015"]
$c15 = Invoke-JiraApi "POST" "/rest/api/3/issue" @{
  fields = @{
    project     = @{ key = $Project }
    issuetype   = @{ id = $IssueTypeIds["Story"] }
    summary     = $r15.summary
    description = (New-AdfDoc $r15.description)
    parent      = @{ key = "G20-2" }
    assignee    = @{ id = $AccountIds[$r15.assignee] }
  }
}
$k15 = $c15.key
Invoke-JiraApi "PUT" "/rest/api/3/issue/$k15" @{ fields = @{ priority = @{ name = $r15.priority } } } | Out-Null
Set-IssueDone $k15
Write-Host "  [CREATED] GR-015 -> $k15 (Story, Parent=G20-2, Priority=$($r15.priority), Done)" -ForegroundColor Green

# Create GR-016..GR-018 Subtasks under $k15
foreach ($tid in @("GR-016", "GR-017", "GR-018")) {
  $r = $rowByTaskId[$tid]
  $c = Invoke-JiraApi "POST" "/rest/api/3/issue" @{
    fields = @{
      project     = @{ key = $Project }
      issuetype   = @{ id = $IssueTypeIds["Sub-task"] }
      summary     = $r.summary
      description = (New-AdfDoc $r.description)
      parent      = @{ key = $k15 }
      assignee    = @{ id = $AccountIds[$r.assignee] }
    }
  }
  Set-IssueDone $c.key
  Write-Host "  [CREATED] $tid -> $($c.key) (Subtask, Parent=$k15, Done)" -ForegroundColor Green
}

Write-Host "`nRe-running read-only final validation..." -ForegroundColor Cyan
$env:JIRA_EMAIL = $Email
$env:JIRA_API_TOKEN = $Token
& (Join-Path $ScriptDir "audit_jira_vs_sheet.ps1")
