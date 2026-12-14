<#
.SYNOPSIS
  STRICTLY READ-ONLY Jira vs. Spreadsheet Audit Script for GrainRise 2.0 (G20).
  Performs ZERO create/update/delete calls. Fetches live Jira G20 issues, sprints,
  and assignable users, saves a local snapshot, and compares all 909 Spreadsheet rows
  against Jira.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-audit\audit_jira_vs_sheet.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl   = "https://grainrise.atlassian.net"
$Project   = "G20"
$BoardId   = 35
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TruthPath = Join-Path $ScriptDir "spreadsheet_truth.json"
$SnapPath  = Join-Path $ScriptDir "jira_live_snapshot.json"
$SumPath   = Join-Path $ScriptDir "audit_summary.json"
$ReportMd  = Join-Path $ScriptDir "audit_report.md"

if (-not (Test-Path -LiteralPath $TruthPath)) {
  throw "Spreadsheet truth file not found: $TruthPath"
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

$pair = "${Email}:${Token}"
$auth = "Basic " + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($pair))
$Headers = @{
  "Authorization" = $auth
  "Accept"        = "application/json"
  "Content-Type"  = "application/json; charset=utf-8"
}

function Invoke-JiraReadApi {
  param(
    [ValidateSet("GET", "POST")]
    [string]$Method,
    [string]$Path,
    [object]$Body = $null
  )
  # Safety guard: only GET or POST to /rest/api/3/search/jql allowed
  if ($Method -eq "POST" -and $Path -ne "/rest/api/3/search/jql") {
    throw "BLOCKED: Read-only audit script attempted POST to $Path"
  }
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

function Convert-AdfToText($node) {
  if ($null -eq $node) { return "" }
  if ($node -is [string]) { return $node }
  $parts = New-Object System.Collections.Generic.List[string]
  if ($node.PSObject.Properties.Name -contains "text" -and $null -ne $node.text) {
    $parts.Add([string]$node.text)
  }
  if ($node.PSObject.Properties.Name -contains "content" -and $null -ne $node.content) {
    foreach ($child in $node.content) {
      $t = Convert-AdfToText $child
      if ($t -ne "") { $parts.Add($t) }
    }
  }
  $sep = ""
  if ($node.PSObject.Properties.Name -contains "type" -and ($node.type -in @("doc", "bulletList", "orderedList", "listItem", "blockquote"))) {
    $sep = "`n"
  }
  return ($parts -join $sep)
}

function Normalize-Text([string]$s) {
  if ([string]::IsNullOrWhiteSpace($s)) { return "" }
  $t = $s.Trim() -replace '\s+', ' '
  return $t.ToLowerInvariant()
}

# --- 2. Verify Auth ---
Write-Host "Verifying Jira authentication (READ-ONLY)..." -ForegroundColor Cyan
$me = Invoke-JiraReadApi -Method "GET" -Path "/rest/api/3/myself"
Write-Host "Authenticated as: $($me.displayName) ($($me.emailAddress))" -ForegroundColor Green

# --- 3. Fetch Assignable Users ---
Write-Host "Fetching assignable users for project $Project..." -ForegroundColor Cyan
$assignableUsers = Invoke-JiraReadApi -Method "GET" -Path "/rest/api/3/user/assignable/search?project=$Project&maxResults=100"
$userList = @()
foreach ($u in $assignableUsers) {
  $userList += [PSCustomObject][ordered]@{
    accountId   = $u.accountId
    displayName = $u.displayName
    active      = $u.active
  }
}
Write-Host "  Found $($userList.Count) assignable users." -ForegroundColor Gray

# --- 4. Fetch Sprints on Board 35 ---
Write-Host "Fetching sprints on Board $BoardId..." -ForegroundColor Cyan
$allSprints = @()
$startAt = 0
while ($true) {
  $spResp = Invoke-JiraReadApi -Method "GET" -Path "/rest/agile/1.0/board/$BoardId/sprint?startAt=$startAt&maxResults=50"
  foreach ($sp in $spResp.values) {
    $allSprints += [PSCustomObject][ordered]@{
      id            = [int]$sp.id
      name          = $sp.name
      state         = $sp.state
      startDate     = $sp.startDate
      endDate       = $sp.endDate
      completeDate  = $sp.completeDate
      originBoardId = $sp.originBoardId
    }
  }
  if ($spResp.isLast -or $spResp.values.Count -eq 0) { break }
  $startAt += $spResp.values.Count
}
Write-Host "  Found $($allSprints.Count) sprints." -ForegroundColor Gray

# --- 5. Fetch ALL Issues in Project G20 ---
Write-Host "Fetching all issues in project $Project..." -ForegroundColor Cyan
$allIssues = @()
$nextToken = $null
$page = 0
while ($true) {
  $page++
  $body = @{
    jql        = "project = $Project ORDER BY key ASC"
    maxResults = 100
    fields     = @("summary", "description", "issuetype", "status", "priority", "assignee", "parent", "customfield_10020", "duedate", "customfield_10015", "labels")
  }
  if ($nextToken) { $body["nextPageToken"] = $nextToken }
  $resp = Invoke-JiraReadApi -Method "POST" -Path "/rest/api/3/search/jql" -Body $body
  foreach ($iss in $resp.issues) {
    $f = $iss.fields
    $spNames = @()
    $spIds = @()
    if ($null -ne $f.customfield_10020) {
      foreach ($s in $f.customfield_10020) {
        if ($s.name) { $spNames += [string]$s.name }
        if ($s.id)   { $spIds   += [int]$s.id }
      }
    }
    $descText = (Convert-AdfToText $f.description).Trim()
    $allIssues += [PSCustomObject][ordered]@{
      key             = $iss.key
      id              = $iss.id
      summary         = if ($f.summary) { [string]$f.summary } else { "" }
      description     = $descText
      issueType       = if ($f.issuetype) { [string]$f.issuetype.name } else { "" }
      issueTypeId     = if ($f.issuetype) { [string]$f.issuetype.id } else { "" }
      status          = if ($f.status) { [string]$f.status.name } else { "" }
      priority        = if ($f.priority) { [string]$f.priority.name } else { "" }
      assigneeName    = if ($f.assignee) { [string]$f.assignee.displayName } else { "Unassigned" }
      assigneeId      = if ($f.assignee) { [string]$f.assignee.accountId } else { "" }
      parentKey       = if ($f.parent) { [string]$f.parent.key } else { "" }
      parentSummary   = if ($f.parent -and $f.parent.fields) { [string]$f.parent.fields.summary } else { "" }
      parentType      = if ($f.parent -and $f.parent.fields -and $f.parent.fields.issuetype) { [string]$f.parent.fields.issuetype.name } else { "" }
      sprints         = $spNames
      sprintIds       = $spIds
      startDate       = if ($f.customfield_10015) { [string]$f.customfield_10015 } else { "" }
      dueDate         = if ($f.duedate) { [string]$f.duedate } else { "" }
      labels          = if ($f.labels) { @($f.labels) } else { @() }
    }
  }
  Write-Host "  Page $page fetched ($($allIssues.Count) total issues so far)..." -ForegroundColor Gray
  if (-not $resp.nextPageToken -or $resp.isLast) { break }
  $nextToken = $resp.nextPageToken
}

# Save raw live snapshot
$snapshot = [ordered]@{
  fetchedAt       = (Get-Date).ToString("o")
  project         = $Project
  boardId         = $BoardId
  totalIssues     = $allIssues.Count
  totalSprints    = $allSprints.Count
  assignableUsers = $userList
  sprints         = $allSprints
  issues          = $allIssues
}
$snapJson = $snapshot | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($SnapPath, $snapJson, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Saved live Jira snapshot ($($allIssues.Count) issues, $($allSprints.Count) sprints) to $SnapPath" -ForegroundColor Green

# --- 6. Run Comparison Against Spreadsheet Truth ---
Write-Host "`nRunning comparison against Spreadsheet Truth..." -ForegroundColor Cyan
$truth = Get-Content -LiteralPath $TruthPath -Raw -Encoding UTF8 | ConvertFrom-Json
$sheetRows = $truth.tasks

# Build Jira lookup structures
$jiraByKey = @{}
$jiraByNormSummary = @{}
foreach ($j in $allIssues) {
  $jiraByKey[$j.key] = $j
  $ns = Normalize-Text $j.summary
  if (-not $jiraByNormSummary.ContainsKey($ns)) {
    $jiraByNormSummary[$ns] = New-Object System.Collections.Generic.List[object]
  }
  $jiraByNormSummary[$ns].Add($j)
}

# Assignee mapping (Spreadsheet -> Jira displayName)
$SheetAssigneeToJira = @{
  "Gamilla"  = "Carl Roy Gamilla"
  "Abanid"   = "Kerbie Hector Abanid"
  "Belmonte" = "Lnceey"
  "Serva"    = "Riggie"
}

function Get-GuidelineAssignee($row) {
  $t = $row.issueType
  $s = $row.summary
  if ($t -eq "Epic")  { return "Carl Roy Gamilla" }
  if ($t -eq "Story") { return "Carl Roy Gamilla" }
  if ($s -match '^UI/UX Design:' -or $s -match '^\[UI/UX\]') { return "Kerbie Hector Abanid" }
  if ($s -match '^\[FE\]') { return "Lnceey" }
  if ($s -match '^Requirements Analysis:' -or $s -match '^\[QA\]' -or $s -match 'UAT|Testing|Project Management|Sprint Review|Deployment Checklist') { return "Carl Roy Gamilla" }
  if ($s -match '^Database Schema:' -or $s -match '^\[BE\]' -or $s -match '^\[API\]' -or $s -match '^\[VAL\]' -or $s -match '^\[BL\]') { return "Riggie" }
  return "" # ambiguous / check spreadsheet
}

function Map-SheetIssueType([string]$t) {
  if ($t -eq "Sub-task") { return "Subtask" }
  return $t
}

# Track matched Jira keys
$matchedJiraKeys = @{}
$wbsToJiraKey = @{}
$wbsToRow = @{}
foreach ($r in $sheetRows) { $wbsToRow[$r.wbsId] = $r }

# Pass 1: Match Epics first
$epicMatches = @{}
foreach ($r in ($sheetRows | Where-Object { $_.issueType -eq "Epic" })) {
  $ns = Normalize-Text $r.summary
  if ($jiraByNormSummary.ContainsKey($ns)) {
    $cands = @($jiraByNormSummary[$ns] | Where-Object { $_.issueType -eq "Epic" -and -not $matchedJiraKeys.ContainsKey($_.key) })
    if ($cands.Count -eq 0) {
      $cands = @($jiraByNormSummary[$ns] | Where-Object { -not $matchedJiraKeys.ContainsKey($_.key) })
    }
    if ($cands.Count -ge 1) {
      $picked = $cands[0]
      $epicMatches[$r.taskId] = $picked
      $matchedJiraKeys[$picked.key] = $r.taskId
      $wbsToJiraKey[$r.wbsId] = $picked.key
    }
  }
}

# Pass 2: Match Stories & Tasks (children of Epics)
$nonEpicMatches = @{}
foreach ($r in ($sheetRows | Where-Object { $_.issueType -in @("Story", "Task") })) {
  $ns = Normalize-Text $r.summary
  $expectedParentKey = if ($r.parentWbs -and $wbsToJiraKey.ContainsKey($r.parentWbs)) { $wbsToJiraKey[$r.parentWbs] } else { "" }
  if ($jiraByNormSummary.ContainsKey($ns)) {
    $cands = @($jiraByNormSummary[$ns] | Where-Object { -not $matchedJiraKeys.ContainsKey($_.key) })
    $picked = $null
    if ($expectedParentKey) {
      $byParent = @($cands | Where-Object { $_.parentKey -eq $expectedParentKey })
      if ($byParent.Count -ge 1) { $picked = $byParent[0] }
    }
    if (-not $picked -and $cands.Count -ge 1) {
      # Try matching by sprint
      $expSp = "G20 " + $r.sprint
      $bySp = @($cands | Where-Object { $_.sprints -contains $expSp })
      if ($bySp.Count -ge 1) { $picked = $bySp[0] } else { $picked = $cands[0] }
    }
    if ($picked) {
      $nonEpicMatches[$r.taskId] = $picked
      $matchedJiraKeys[$picked.key] = $r.taskId
      $wbsToJiraKey[$r.wbsId] = $picked.key
    }
  }
}

# Pass 3: Match Sub-tasks
foreach ($r in ($sheetRows | Where-Object { $_.issueType -eq "Sub-task" })) {
  $ns = Normalize-Text $r.summary
  $expectedParentKey = if ($r.parentWbs -and $wbsToJiraKey.ContainsKey($r.parentWbs)) { $wbsToJiraKey[$r.parentWbs] } else { "" }
  # Also find expected Epic key (grandparent)
  $expectedEpicKey = ""
  if ($r.parentWbs -and $wbsToRow.ContainsKey($r.parentWbs)) {
    $pRow = $wbsToRow[$r.parentWbs]
    if ($pRow.parentWbs -and $wbsToJiraKey.ContainsKey($pRow.parentWbs)) {
      $expectedEpicKey = $wbsToJiraKey[$pRow.parentWbs]
    }
  }
  if ($jiraByNormSummary.ContainsKey($ns)) {
    $cands = @($jiraByNormSummary[$ns] | Where-Object { -not $matchedJiraKeys.ContainsKey($_.key) })
    $picked = $null
    if ($expectedParentKey) {
      $byParent = @($cands | Where-Object { $_.parentKey -eq $expectedParentKey })
      if ($byParent.Count -ge 1) { $picked = $byParent[0] }
    }
    if (-not $picked -and $expectedEpicKey) {
      $byEpic = @($cands | Where-Object { $_.parentKey -eq $expectedEpicKey })
      if ($byEpic.Count -ge 1) { $picked = $byEpic[0] }
    }
    if (-not $picked -and $cands.Count -ge 1) {
      $expSp = "G20 " + $r.sprint
      $bySp = @($cands | Where-Object { $_.sprints -contains $expSp })
      if ($bySp.Count -ge 1) { $picked = $bySp[0] } else { $picked = $cands[0] }
    }
    if ($picked) {
      $nonEpicMatches[$r.taskId] = $picked
      $matchedJiraKeys[$picked.key] = $r.taskId
      $wbsToJiraKey[$r.wbsId] = $picked.key
    }
  }
}

# Build audit findings
$findings = @()
$counts = [ordered]@{
  MATCHED                = 0
  NEEDS_UPDATE           = 0
  MISSING_IN_JIRA        = 0
  MISSING_IN_SPREADSHEET = 0
  DUPLICATE              = 0
  NEEDS_VERIFICATION     = 0
}
$discCounts = [ordered]@{
  issueTypeMismatch         = 0
  parentMismatch            = 0
  sprintMismatch            = 0
  assigneeMismatch          = 0
  assigneeRuleConflict      = 0
  priorityMismatch          = 0
  statusMismatch            = 0
  descriptionMismatch       = 0
}

foreach ($r in $sheetRows) {
  $j = if ($r.issueType -eq "Epic") { $epicMatches[$r.taskId] } else { $nonEpicMatches[$r.taskId] }
  if (-not $j) {
    $counts.MISSING_IN_JIRA++
    $findings += [PSCustomObject][ordered]@{
      category          = "MISSING IN JIRA"
      taskId            = $r.taskId
      wbsId             = $r.wbsId
      jiraKey           = ""
      sprint            = $r.sprint
      issueType         = $r.issueType
      summary           = $r.summary
      spreadsheetData   = "$($r.issueType) | $($r.sprint) | Assignee: $($r.assignee) | Priority: $($r.priority) | Status: $($r.status)"
      currentJiraData   = "Not found in Jira"
      discrepancies     = @("Missing in Jira")
      recommendedAction = "Create $($r.issueType) in $($r.sprint)"
    }
    continue
  }

  $discs = New-Object System.Collections.Generic.List[string]
  $needsVerify = $false

  # 1. Issue Type
  $expType = Map-SheetIssueType $r.issueType
  if ($j.issueType -ne $expType) {
    $discs.Add("IssueType: Sheet='$expType' vs Jira='$($j.issueType)'")
    $discCounts.issueTypeMismatch++
  }

  # 2. Parent-Child
  if ($r.issueType -ne "Epic" -and $r.parentWbs) {
    $expParentKey = if ($wbsToJiraKey.ContainsKey($r.parentWbs)) { $wbsToJiraKey[$r.parentWbs] } else { "(unresolved $($r.parentWbs))" }
    if ($j.parentKey -ne $expParentKey) {
      $discs.Add("Parent: Expected='$expParentKey' ($($r.parentWbs)) vs Jira='$($j.parentKey)'")
      $discCounts.parentMismatch++
    }
  }

  # 3. Sprint (for Stories/Tasks; for Subtasks check parent's sprint or own sprint; Epics don't require sprint in Jira Scrum)
  $expSprint = "G20 " + $r.sprint
  if ($r.issueType -in @("Story", "Task")) {
    if (-not ($j.sprints -contains $expSprint)) {
      $curSp = if ($j.sprints.Count -gt 0) { ($j.sprints -join ", ") } else { "None" }
      $discs.Add("Sprint: Expected='$expSprint' vs Jira='$curSp'")
      $discCounts.sprintMismatch++
    }
  }

  # 4. Assignee (check both Spreadsheet col H and Section 5 Guidelines)
  $sheetMappedAssignee = if ($SheetAssigneeToJira.ContainsKey($r.assignee)) { $SheetAssigneeToJira[$r.assignee] } else { $r.assignee }
  $guideAssignee = Get-GuidelineAssignee $r
  if ($r.assignee -eq "Team") {
    # Sheet says Team, guideline says Gamilla
    if ($j.assigneeName -ne "Carl Roy Gamilla") {
      $discs.Add("Assignee: Sheet='Team' (Guideline='Carl Roy Gamilla') vs Jira='$($j.assigneeName)'")
      $discCounts.assigneeRuleConflict++
      $needsVerify = $true
    }
  } else {
    if ($guideAssignee -and $guideAssignee -ne $sheetMappedAssignee) {
      # Conflict between Sheet col H and Section 5 Guidelines
      if ($j.assigneeName -ne $sheetMappedAssignee) {
        $discs.Add("Assignee conflict: Sheet='$sheetMappedAssignee' vs Guideline='$guideAssignee' vs Jira='$($j.assigneeName)'")
        $discCounts.assigneeRuleConflict++
        $needsVerify = $true
      }
    } elseif ($j.assigneeName -ne $sheetMappedAssignee) {
      $discs.Add("Assignee: Expected='$sheetMappedAssignee' vs Jira='$($j.assigneeName)'")
      $discCounts.assigneeMismatch++
    }
  }

  # 5. Priority
  if ($r.priority -and $j.priority -ne $r.priority) {
    $discs.Add("Priority: Sheet='$($r.priority)' vs Jira='$($j.priority)'")
    $discCounts.priorityMismatch++
  }

  # 6. Status
  if ($r.status -and $j.status -ne $r.status) {
    $discs.Add("Status: Sheet='$($r.status)' vs Jira='$($j.status)'")
    $discCounts.statusMismatch++
  }

  # 7. Description
  if ($r.description) {
    $nSheetDesc = Normalize-Text $r.description
    $nJiraDesc  = Normalize-Text $j.description
    if ($nJiraDesc -ne $nSheetDesc -and -not $nJiraDesc.Contains($nSheetDesc)) {
      $discs.Add("Description differs (Jira len=$($j.description.Length), Sheet len=$($r.description.Length))")
      $discCounts.descriptionMismatch++
    }
  }

  if ($discs.Count -eq 0) {
    $counts.MATCHED++
    $findings += [PSCustomObject][ordered]@{
      category          = "MATCHED"
      taskId            = $r.taskId
      wbsId             = $r.wbsId
      jiraKey           = $j.key
      sprint            = $r.sprint
      issueType         = $r.issueType
      summary           = $r.summary
      spreadsheetData   = "$($r.issueType) | $($r.sprint) | $($r.assignee) | $($r.priority) | $($r.status)"
      currentJiraData   = "$($j.issueType) | $($j.sprints -join ',') | $($j.assigneeName) | $($j.priority) | $($j.status)"
      discrepancies     = @()
      recommendedAction = "None"
    }
  } else {
    $cat = if ($needsVerify) { "NEEDS VERIFICATION" } else { "NEEDS UPDATE" }
    if ($needsVerify) { $counts.NEEDS_VERIFICATION++ } else { $counts.NEEDS_UPDATE++ }
    $findings += [PSCustomObject][ordered]@{
      category          = $cat
      taskId            = $r.taskId
      wbsId             = $r.wbsId
      jiraKey           = $j.key
      sprint            = $r.sprint
      issueType         = $r.issueType
      summary           = $r.summary
      spreadsheetData   = "$($r.issueType) | $($r.sprint) | $($r.assignee) | $($r.priority) | $($r.status) | ParentWBS=$($r.parentWbs)"
      currentJiraData   = "$($j.issueType) | $($j.sprints -join ',') | $($j.assigneeName) | $($j.priority) | $($j.status) | Parent=$($j.parentKey)"
      discrepancies     = @($discs)
      recommendedAction = if ($needsVerify) { "Verify assignee/hierarchy rule before updating $($j.key)" } else { "Update $($j.key): " + ($discs -join "; ") }
    }
  }
}

# Check unmatched Jira issues -> DUPLICATE vs MISSING IN SPREADSHEET
$sheetNormSummaries = @{}
foreach ($r in $sheetRows) { $sheetNormSummaries[(Normalize-Text $r.summary)] = $r.taskId }

foreach ($j in $allIssues) {
  if ($matchedJiraKeys.ContainsKey($j.key)) { continue }
  $ns = Normalize-Text $j.summary
  if ($sheetNormSummaries.ContainsKey($ns)) {
    $counts.DUPLICATE++
    $findings += [PSCustomObject][ordered]@{
      category          = "DUPLICATE"
      taskId            = $sheetNormSummaries[$ns]
      wbsId             = ""
      jiraKey           = $j.key
      sprint            = ($j.sprints -join ", ")
      issueType         = $j.issueType
      summary           = $j.summary
      spreadsheetData   = "Matches summary of $($sheetNormSummaries[$ns]) (already mapped to another Jira key)"
      currentJiraData   = "$($j.issueType) | $($j.sprints -join ',') | $($j.assigneeName) | $($j.status) | Parent=$($j.parentKey)"
      discrepancies     = @("Possible duplicate of $($sheetNormSummaries[$ns])")
      recommendedAction = "Review manually; confirm if duplicate before archiving/deleting"
    }
  } else {
    $counts.MISSING_IN_SPREADSHEET++
    $findings += [PSCustomObject][ordered]@{
      category          = "MISSING IN SPREADSHEET"
      taskId            = ""
      wbsId             = ""
      jiraKey           = $j.key
      sprint            = ($j.sprints -join ", ")
      issueType         = $j.issueType
      summary           = $j.summary
      spreadsheetData   = "Not found in Spreadsheet"
      currentJiraData   = "$($j.issueType) | $($j.sprints -join ',') | $($j.assigneeName) | $($j.status) | Parent=$($j.parentKey)"
      discrepancies     = @("Exists in Jira but not in Spreadsheet")
      recommendedAction = "Verify whether to keep, rename, or remove manually"
    }
  }
}

# Save summary JSON
$auditOut = [ordered]@{
  auditedAt         = (Get-Date).ToString("o")
  spreadsheetTotal  = $sheetRows.Count
  jiraTotal         = $allIssues.Count
  categoryCounts    = $counts
  discrepancyCounts = $discCounts
  sprints           = $allSprints
  findings          = $findings
}
$sumJson = $auditOut | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($SumPath, $sumJson, (New-Object System.Text.UTF8Encoding($false)))

# Build Markdown Audit Report
$md = New-Object System.Text.StringBuilder
[void]$md.AppendLine("# Jira vs. Spreadsheet Audit Report — GrainRise 2.0 (G20)")
[void]$md.AppendLine("")
[void]$md.AppendLine("- **Audited At:** $($auditOut.auditedAt)")
[void]$md.AppendLine("- **Spreadsheet Rows:** $($sheetRows.Count) (`GR-001` to `GR-909`)")
[void]$md.AppendLine("- **Live Jira Issues in G20:** $($allIssues.Count)")
[void]$md.AppendLine("")
[void]$md.AppendLine("## Summary by Category")
[void]$md.AppendLine("| Category | Count |")
[void]$md.AppendLine("|---|---:|")
foreach ($k in $counts.Keys) {
  [void]$md.AppendLine("| $k | $($counts[$k]) |")
}
[void]$md.AppendLine("")
[void]$md.AppendLine("## Discrepancy Breakdown")
[void]$md.AppendLine("| Discrepancy Type | Count |")
[void]$md.AppendLine("|---|---:|")
foreach ($k in $discCounts.Keys) {
  [void]$md.AppendLine("| $k | $($discCounts[$k]) |")
}
[void]$md.AppendLine("")
[void]$md.AppendLine("## Non-Matched Findings")
[void]$md.AppendLine("| Category | Ticket | Spreadsheet Data | Current Jira Data | Discrepancy | Recommended Action |")
[void]$md.AppendLine("|---|---|---|---|---|---|")
foreach ($f in ($findings | Where-Object { $_.category -ne "MATCHED" })) {
  $tkt = if ($f.taskId -and $f.jiraKey) { "$($f.taskId) / $($f.jiraKey)" } elseif ($f.taskId) { $f.taskId } else { $f.jiraKey }
  $dStr = ($f.discrepancies -join "; ") -replace '\|', '/'
  $sData = $f.spreadsheetData -replace '\|', '/'
  $jData = $f.currentJiraData -replace '\|', '/'
  $rec   = $f.recommendedAction -replace '\|', '/'
  [void]$md.AppendLine("| $($f.category) | $tkt | $sData | $jData | $dStr | $rec |")
}
[System.IO.File]::WriteAllText($ReportMd, $md.ToString(), (New-Object System.Text.UTF8Encoding($false)))

Write-Host "`n================ AUDIT COMPLETE (READ-ONLY) ================" -ForegroundColor Green
Write-Host "Spreadsheet Rows : $($sheetRows.Count)"
Write-Host "Jira Issues      : $($allIssues.Count)"
foreach ($k in $counts.Keys) {
  Write-Host ("  {0,-24}: {1}" -f $k, $counts[$k])
}
Write-Host "`nDiscrepancy Breakdown:"
foreach ($k in $discCounts.Keys) {
  Write-Host ("  {0,-24}: {1}" -f $k, $discCounts[$k])
}
Write-Host "`nSaved:"
Write-Host "  Snapshot : $SnapPath"
Write-Host "  JSON     : $SumPath"
Write-Host "  Report   : $ReportMd"
