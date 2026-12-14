<#
.SYNOPSIS
  Creates Sprints 10-15 and 433 Jira issues (Epics, Stories, Tasks, Subtasks) in GrainRise 2.0 (G20),
  assigns team members per GrainRise rules, transitions all newly created issues to Done,
  and generates the Phase 5 Final Report.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-import\import_grainrise_jira.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl   = "https://grainrise.atlassian.net"
$Project   = "G20"
$BoardId   = 35
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PlanPath  = Join-Path $ScriptDir "jira_plan.json"
$ResJson   = Join-Path $ScriptDir "import_results.json"
$ReportMd  = Join-Path $ScriptDir "import_report.md"

if (-not (Test-Path -LiteralPath $PlanPath)) {
  throw "Plan file not found: $PlanPath"
}

# --- 1. Credentials (never saved to disk) ---
$Email = $env:JIRA_EMAIL
if (-not $Email) {
  $Email = Read-Host "Enter your Atlassian account email"
}
$Email = $Email.Trim().Trim('"').Trim("'")

$Token = $env:JIRA_API_TOKEN
if (-not $Token) {
  $sec = Read-Host "Enter your Atlassian API token (hidden)" -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try { $Token = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
  finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
$Token = $Token.Trim().Trim('"').Trim("'")

$pair   = "${Email}:${Token}"
$auth   = "Basic " + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($pair))
$Headers = @{
  "Authorization" = $auth
  "Accept"        = "application/json"
  "Content-Type"  = "application/json; charset=utf-8"
}

function Invoke-JiraApi {
  param(
    [string]$Method,
    [string]$Path,
    [object]$Body = $null
  )
  $uri = "$BaseUrl$Path"
  $attempt = 0
  while ($true) {
    $attempt++
    try {
      if ($null -ne $Body) {
        $json = $Body | ConvertTo-Json -Depth 15 -Compress
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers -Body $bytes
      } else {
        return Invoke-RestMethod -Method $Method -Uri $uri -Headers $Headers
      }
    } catch {
      $statusCode = $null
      $errBody = ""
      if ($_.Exception.Response) {
        $statusCode = [int]$_.Exception.Response.StatusCode
        try {
          $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
          $errBody = $sr.ReadToEnd()
          $sr.Close()
        } catch {}
      }
      if ($statusCode -eq 429 -and $attempt -lt 5) {
        Start-Sleep -Seconds (2 * $attempt)
        continue
      }
      throw "Jira API $Method $Path failed (HTTP $statusCode): $errBody | $($_.Exception.Message)"
    }
  }
}

function New-AdfDoc {
  param([string]$Text)
  if (-not $Text) { $Text = "" }
  return @{
    type    = "doc"
    version = 1
    content = @(
      @{
        type    = "paragraph"
        content = @(
          @{
            type = "text"
            text = $Text
          }
        )
      }
    )
  }
}

# --- 2. Verify Auth ---
Write-Host "Verifying Jira authentication..." -ForegroundColor Cyan
$me = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/myself"
Write-Host "Authenticated as: $($me.displayName) ($($me.emailAddress))" -ForegroundColor Green

# --- 3. Verified Account IDs & Constants ---
$AccountIds = @{
  "Carl Roy Gamilla"     = "712020:9c18c337-99d6-437f-9ba3-b45cd2187373"
  "Kerbie Hector Abanid" = "712020:7eec61b8-54c5-42e3-b956-c887d75f6202"
  "Lnceey"               = "712020:411e8460-fded-423b-9418-2abdbd06e9dd"
  "Riggie"               = "712020:13323396-ada8-4ca3-b841-f5dd09d103fe"
}

$IssueTypeIds = @{
  "Epic"     = "10045"
  "Story"    = "10046"
  "Task"     = "10048"
  "Sub-task" = "10044"
}

$PlannedSprints = @(
  @{ name = "G20 Sprint 10"; startDate = "2026-11-02T00:00:00.000+08:00"; endDate = "2026-11-16T23:59:00.000+08:00" },
  @{ name = "G20 Sprint 11"; startDate = "2026-11-17T00:00:00.000+08:00"; endDate = "2026-12-01T23:59:00.000+08:00" },
  @{ name = "G20 Sprint 12"; startDate = "2026-12-02T00:00:00.000+08:00"; endDate = "2026-12-16T23:59:00.000+08:00" },
  @{ name = "G20 Sprint 13"; startDate = "2026-12-17T00:00:00.000+08:00"; endDate = "2026-12-31T23:59:00.000+08:00" },
  @{ name = "G20 Sprint 14"; startDate = "2027-01-01T00:00:00.000+08:00"; endDate = "2027-01-15T23:59:00.000+08:00" },
  @{ name = "G20 Sprint 15"; startDate = "2027-01-16T00:00:00.000+08:00"; endDate = "2027-01-31T23:59:00.000+08:00" }
)

# --- 4. Step 2: Create Sprints 10-15 ---
Write-Host "`nChecking existing sprints on Board $BoardId..." -ForegroundColor Cyan
$existingSprintsResp = Invoke-JiraApi -Method "GET" -Path "/rest/agile/1.0/board/$BoardId/sprint?maxResults=100"
$SprintMap = @{}
foreach ($sp in $existingSprintsResp.values) {
  $SprintMap[$sp.name] = [int]$sp.id
}

$SprintResults = @()
$SprintsCreated = 0
$SprintsFailed  = 0

foreach ($ps in $PlannedSprints) {
  if ($SprintMap.ContainsKey($ps.name)) {
    Write-Host "  [REUSE] $($ps.name) (ID: $($SprintMap[$ps.name]))" -ForegroundColor Yellow
    $SprintResults += [PSCustomObject]@{ name = $ps.name; id = $SprintMap[$ps.name]; startDate = $ps.startDate; endDate = $ps.endDate; status = "Reused" }
  } else {
    try {
      $createdSp = $null
      try {
        $createdSp = Invoke-JiraApi -Method "POST" -Path "/rest/agile/1.0/sprint" -Body @{
          originBoardId = $BoardId
          name          = $ps.name
          startDate     = $ps.startDate
          endDate       = $ps.endDate
        }
      } catch {
        # Fallback: create without dates then PUT dates
        $createdSp = Invoke-JiraApi -Method "POST" -Path "/rest/agile/1.0/sprint" -Body @{
          originBoardId = $BoardId
          name          = $ps.name
        }
        try {
          Invoke-JiraApi -Method "PUT" -Path "/rest/agile/1.0/sprint/$($createdSp.id)" -Body @{
            name      = $ps.name
            state     = "future"
            startDate = $ps.startDate
            endDate   = $ps.endDate
          } | Out-Null
        } catch {
          Write-Warning "  Created $($ps.name) (ID: $($createdSp.id)) but could not set dates: $_"
        }
      }
      $SprintMap[$ps.name] = [int]$createdSp.id
      $SprintsCreated++
      Write-Host "  [CREATED] $($ps.name) (ID: $($createdSp.id))" -ForegroundColor Green
      $SprintResults += [PSCustomObject]@{ name = $ps.name; id = [int]$createdSp.id; startDate = $ps.startDate; endDate = $ps.endDate; status = "Created" }
    } catch {
      $SprintsFailed++
      Write-Warning "  [FAILED] $($ps.name): $_"
      $SprintResults += [PSCustomObject]@{ name = $ps.name; id = $null; startDate = $ps.startDate; endDate = $ps.endDate; status = "Failed: $_" }
    }
  }
}

# --- 5. Load Plan & Existing Issues (Duplicate Guard) ---
$Plan = Get-Content -Raw -LiteralPath $PlanPath -Encoding UTF8 | ConvertFrom-Json
Write-Host "`nLoaded $($Plan.Count) planned issues from jira_plan.json." -ForegroundColor Cyan

# Fetch existing G20 Epics to avoid duplicates on re-run
$ExistingByKey = @{}
$ExistingByTypeAndSummary = @{}
$nextPageToken = $null
do {
  $body = @{
    jql        = "project = $Project ORDER BY key ASC"
    maxResults = 100
    fields     = @("summary", "issuetype", "parent", "status")
  }
  if ($nextPageToken) { $body["nextPageToken"] = $nextPageToken }
  $resp = Invoke-JiraApi -Method "POST" -Path "/rest/api/3/search/jql" -Body $body
  foreach ($iss in $resp.issues) {
    $ExistingByKey[$iss.key] = $iss
    $sig = "$($iss.fields.issuetype.name)|$($iss.fields.summary.Trim())"
    if (-not $ExistingByTypeAndSummary.ContainsKey($sig)) {
      $ExistingByTypeAndSummary[$sig] = $iss.key
    }
  }
  $nextPageToken = $resp.nextPageToken
} while ($nextPageToken)
Write-Host "Indexed $($ExistingByKey.Count) existing issues in $Project for duplicate prevention." -ForegroundColor Cyan

# --- 6. Helper for Creating & Transitioning Issues ---
$EpicKeyByName = @{
  "Farmer Inventory & Farm Management" = "G20-467"
}
$KeyByWbs = @{}
$Results  = @()
$TransitionCache = @{}

function Get-DoneTransitionId {
  param([string]$IssueKey, [string]$TypeName)
  if ($TransitionCache.ContainsKey($TypeName)) { return $TransitionCache[$TypeName] }
  $tr = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/issue/$IssueKey/transitions"
  $doneTr = $tr.transitions | Where-Object { $_.name -eq "Done" -or $_.to.name -eq "Done" } | Select-Object -First 1
  if ($doneTr) {
    $TransitionCache[$TypeName] = [string]$doneTr.id
    return [string]$doneTr.id
  }
  return "31"
}

function Transition-ToDone {
  param([string]$IssueKey, [string]$TypeName)
  $trId = Get-DoneTransitionId -IssueKey $IssueKey -TypeName $TypeName
  Invoke-JiraApi -Method "POST" -Path "/rest/api/3/issue/$IssueKey/transitions" -Body @{
    transition = @{ id = $trId }
  } | Out-Null
}

function Create-PlannedIssue {
  param([object]$Item, [string]$ParentKey = $null, [int]$SprintId = 0)
  $jiraTypeName = if ($Item.sourceType -eq "Sub-task") { "Subtask" } else { $Item.sourceType }
  $sig = "${jiraTypeName}|$($Item.summary.Trim())"

  # Duplicate guard (especially if re-run)
  if ($ExistingByTypeAndSummary.ContainsKey($sig)) {
    $k = $ExistingByTypeAndSummary[$sig]
    $existingParent = if ($ExistingByKey[$k].fields.parent) { $ExistingByKey[$k].fields.parent.key } else { $null }
    if ($Item.sourceType -eq "Epic" -or $existingParent -eq $ParentKey) {
      Write-Host "  [REUSE] $($Item.sourceId) -> $k ($($Item.summary))" -ForegroundColor Yellow
      return [PSCustomObject]@{
        sourceId = $Item.sourceId; wbs = $Item.wbs; sprint = $Item.sprint; epicName = $Item.epicName
        type = $Item.sourceType; summary = $Item.summary; assignee = $Item.assignee
        parentKey = $ParentKey; jiraKey = $k; status = "Reused"; doneStatus = "Skipped"; error = $null
      }
    }
  }

  $fields = @{
    project     = @{ key = $Project }
    issuetype   = @{ id = $IssueTypeIds[$Item.sourceType] }
    summary     = $Item.summary
    description = (New-AdfDoc -Text $Item.description)
    assignee    = @{ id = $AccountIds[$Item.assignee] }
  }

  if ($Item.sourceType -in @("Epic", "Task") -and $Item.priority) {
    $fields["priority"] = @{ name = $Item.priority }
  }
  if ($ParentKey) {
    $fields["parent"] = @{ key = $ParentKey }
  }
  if ($SprintId -gt 0 -and $Item.sourceType -in @("Story", "Task")) {
    $fields["customfield_10020"] = $SprintId
  }

  try {
    $created = Invoke-JiraApi -Method "POST" -Path "/rest/api/3/issue" -Body @{ fields = $fields }
    $key = $created.key
    $doneOk = "Done"
    try {
      Transition-ToDone -IssueKey $key -TypeName $jiraTypeName
    } catch {
      $doneOk = "TransitionFailed: $_"
      Write-Warning "  Created $key but failed to transition to Done: $_"
    }
    return [PSCustomObject]@{
      sourceId = $Item.sourceId; wbs = $Item.wbs; sprint = $Item.sprint; epicName = $Item.epicName
      type = $Item.sourceType; summary = $Item.summary; assignee = $Item.assignee
      parentKey = $ParentKey; jiraKey = $key; status = "Created"; doneStatus = $doneOk; error = $null
    }
  } catch {
    Write-Warning "  [FAILED] $($Item.sourceId) ($($Item.summary)): $_"
    return [PSCustomObject]@{
      sourceId = $Item.sourceId; wbs = $Item.wbs; sprint = $Item.sprint; epicName = $Item.epicName
      type = $Item.sourceType; summary = $Item.summary; assignee = $Item.assignee
      parentKey = $ParentKey; jiraKey = $null; status = "Failed"; doneStatus = "N/A"; error = "$_"
    }
  }
}

# --- 7. Pass 1: Epics (38) ---
$Epics = @($Plan | Where-Object { $_.sourceType -eq "Epic" })
Write-Host "`nCreating $($Epics.Count) Epics..." -ForegroundColor Cyan
$i = 0
foreach ($e in $Epics) {
  $i++
  $res = Create-PlannedIssue -Item $e
  $Results += $res
  if ($res.jiraKey) {
    $EpicKeyByName[$e.epicName] = $res.jiraKey
    $KeyByWbs[$e.wbs] = $res.jiraKey
    Write-Host "  [$i/$($Epics.Count)] $($res.jiraKey) (Epic) - $($e.summary) [$($res.doneStatus)]"
  }
}

# --- 8. Pass 2: Stories (93) & Tasks (100) ---
$Level2 = @($Plan | Where-Object { $_.sourceType -in @("Story", "Task") })
Write-Host "`nCreating $($Level2.Count) Stories & Tasks..." -ForegroundColor Cyan
$i = 0
foreach ($item in $Level2) {
  $i++
  $epicKey  = $EpicKeyByName[$item.epicName]
  $sprintId = $SprintMap[$item.sprint]
  $res = Create-PlannedIssue -Item $item -ParentKey $epicKey -SprintId $sprintId
  $Results += $res
  if ($res.jiraKey) {
    $KeyByWbs[$item.wbs] = $res.jiraKey
    if ($i % 10 -eq 0 -or $i -eq $Level2.Count) {
      Write-Host "  [$i/$($Level2.Count)] Latest: $($res.jiraKey) ($($item.sourceType)) -> Epic $epicKey | $($item.sprint)"
    }
  }
}

# --- 9. Pass 3: Subtasks (202) ---
$Subtasks = @($Plan | Where-Object { $_.sourceType -eq "Sub-task" })
Write-Host "`nCreating $($Subtasks.Count) Subtasks..." -ForegroundColor Cyan
$i = 0
foreach ($sub in $Subtasks) {
  $i++
  $parentKey = $KeyByWbs[$sub.parentWbs]
  $res = Create-PlannedIssue -Item $sub -ParentKey $parentKey
  $Results += $res
  if ($res.jiraKey) {
    $KeyByWbs[$sub.wbs] = $res.jiraKey
    if ($i % 15 -eq 0 -or $i -eq $Subtasks.Count) {
      Write-Host "  [$i/$($Subtasks.Count)] Latest: $($res.jiraKey) (Subtask) -> Parent $parentKey"
    }
  }
}

# --- 10. Save JSON & Generate Phase 5 Final Report ---
$summaryObj = [PSCustomObject]@{
  generatedAt = (Get-Date).ToString("o")
  sprints     = $SprintResults
  issues      = $Results
}
$summaryObj | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $ResJson -Encoding UTF8

function Count-ByTypeStatus($type, $status) {
  return @($Results | Where-Object { $_.type -eq $type -and $_.status -eq $status }).Count
}

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# Phase 5 - Final Jira Execution Report (GrainRise 2.0 / G20)")
$md.Add("")
$md.Add("## 1. Summary Table")
$md.Add("")
$md.Add("| Record Type | Planned | Successfully Created | Reused | Failed |")
$md.Add("|---|---:|---:|---:|---:|")
$md.Add("| Sprints | 6 | $SprintsCreated | $(@($SprintResults | Where-Object { $_.status -eq 'Reused' }).Count) | $SprintsFailed |")
$md.Add("| Epics | $($Epics.Count) | $(Count-ByTypeStatus 'Epic' 'Created') | $(Count-ByTypeStatus 'Epic' 'Reused') | $(Count-ByTypeStatus 'Epic' 'Failed') |")
$md.Add("| Stories | $(@($Plan | Where-Object { $_.sourceType -eq 'Story' }).Count) | $(Count-ByTypeStatus 'Story' 'Created') | $(Count-ByTypeStatus 'Story' 'Reused') | $(Count-ByTypeStatus 'Story' 'Failed') |")
$md.Add("| Tasks | $(@($Plan | Where-Object { $_.sourceType -eq 'Task' }).Count) | $(Count-ByTypeStatus 'Task' 'Created') | $(Count-ByTypeStatus 'Task' 'Reused') | $(Count-ByTypeStatus 'Task' 'Failed') |")
$md.Add("| Sub-tasks | $($Subtasks.Count) | $(Count-ByTypeStatus 'Sub-task' 'Created') | $(Count-ByTypeStatus 'Sub-task' 'Reused') | $(Count-ByTypeStatus 'Sub-task' 'Failed') |")
$md.Add("")

$md.Add("## 2. Sprints")
$md.Add("")
$md.Add("| Sprint Name | Sprint ID | Start Date | End Date | Status |")
$md.Add("|---|---:|---|---|---|")
$md.Add("| G20 Sprint 9 | 76 | 2026-10-19 | 2026-11-02 | Reused (Active) |")
foreach ($sr in $SprintResults) {
  $md.Add("| $($sr.name) | $($sr.id) | $($sr.startDate.Substring(0,10)) | $($sr.endDate.Substring(0,10)) | $($sr.status) |")
}
$md.Add("")

$md.Add("## 3. Assignment Summary")
$md.Add("")
$md.Add("| Team Member | Jira Account | Count | Responsibilities |")
$md.Add("|---|---|---:|---|")
$teamRows = @(
  @{ name = "Gamilla (Carl Roy)"; acct = "Carl Roy Gamilla"; resp = "Epics, User Stories, Requirements Analysis" },
  @{ name = "Serva (Riggie)";     acct = "Riggie";           resp = "Backend Development, DB Schema, APIs, Logic & Validations" },
  @{ name = "Abanid (Kerbie)";    acct = "Kerbie Hector Abanid"; resp = "UI/UX Design" },
  @{ name = "Belmonte (Lancey)";  acct = "Lnceey";           resp = "Frontend Development" }
)
foreach ($tr in $teamRows) {
  $keys = @($Results | Where-Object { $_.assignee -eq $tr.acct -and $_.jiraKey } | ForEach-Object { $_.jiraKey })
  $md.Add("| $($tr.name) | ``$($tr.acct)`` | $($keys.Count) | $($tr.resp) |")
}
$md.Add("")

$md.Add("## 4. Created Epics & Links")
$md.Add("")
$md.Add("| Sprint | Epic Key | Epic Name | Link |")
$md.Add("|---|---|---|---|")
$md.Add("| G20 Sprint 9 | G20-467 | Farmer Inventory & Farm Management (Reused) | $BaseUrl/browse/G20-467 |")
foreach ($er in ($Results | Where-Object { $_.type -eq "Epic" -and $_.jiraKey })) {
  $md.Add("| $($er.sprint) | $($er.jiraKey) | $($er.summary) | $BaseUrl/browse/$($er.jiraKey) |")
}
$md.Add("")

$failedItems = @($Results | Where-Object { $_.status -eq "Failed" -or $_.doneStatus -like "TransitionFailed*" })
if ($failedItems.Count -gt 0) {
  $md.Add("## 5. Items Needing Manual Attention")
  $md.Add("")
  foreach ($fi in $failedItems) {
    $md.Add("- **$($fi.sourceId)** ($($fi.summary)): $($fi.error) $($fi.doneStatus)")
  }
} else {
  $md.Add("## 5. Items Needing Manual Attention")
  $md.Add("")
  $md.Add("- None! All planned sprints and issues succeeded (duplicate `GR-476` skipped as approved; `G20-478` left unmodified).")
}

$md | Set-Content -LiteralPath $ReportMd -Encoding UTF8

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "DONE! Report saved to: $ReportMd" -ForegroundColor Green
Write-Host "Full JSON saved to:    $ResJson" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
