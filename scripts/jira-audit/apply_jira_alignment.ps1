<#
.SYNOPSIS
  Applies user-approved Jira alignments for GrainRise 2.0 (G20) and runs
  Section 9 Final Validation against spreadsheet_truth.json.

.USAGE
  powershell -ExecutionPolicy Bypass -File ".\scripts\jira-audit\apply_jira_alignment.ps1"
#>

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$BaseUrl   = "https://grainrise.atlassian.net"
$Project   = "G20"
$BoardId   = 35
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TruthPath = Join-Path $ScriptDir "spreadsheet_truth.json"
$AuditPath = Join-Path $ScriptDir "audit_summary.json"
$ResPath   = Join-Path $ScriptDir "alignment_results.json"
$ValPath   = Join-Path $ScriptDir "final_validation_summary.json"

if (-not (Test-Path -LiteralPath $TruthPath)) { throw "Missing $TruthPath" }
if (-not (Test-Path -LiteralPath $AuditPath)) { throw "Missing $AuditPath" }

# --- 1. Credentials ---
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

$pair = "${Email}:${Token}"
$auth = "Basic " + [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($pair))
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

function New-AdfDoc([string]$Text) {
  if (-not $Text) { $Text = "" }
  return @{
    type    = "doc"
    version = 1
    content = @(
      @{
        type    = "paragraph"
        content = @(
          @{ type = "text"; text = $Text }
        )
      }
    )
  }
}

function Set-IssueDone([string]$Key) {
  $tr = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/issue/$Key/transitions"
  $doneTr = $tr.transitions | Where-Object { $_.name -eq "Done" -or $_.to.name -eq "Done" } | Select-Object -First 1
  if ($doneTr) {
    Invoke-JiraApi -Method "POST" -Path "/rest/api/3/issue/$Key/transitions" -Body @{
      transition = @{ id = [string]$doneTr.id }
    } | Out-Null
    return $true
  }
  return $false
}

function Convert-AdfToText($node) {
  if ($null -eq $node) { return "" }
  if ($node -is [string]) { return $node }
  $parts = New-Object System.Collections.Generic.List[string]
  if ($node.PSObject.Properties.Name -contains "text" -and $null -ne $node.text) { $parts.Add([string]$node.text) }
  if ($node.PSObject.Properties.Name -contains "content" -and $null -ne $node.content) {
    foreach ($child in $node.content) {
      $t = Convert-AdfToText $child
      if ($t -ne "") { $parts.Add($t) }
    }
  }
  return ($parts -join "")
}

function Normalize-Text([string]$s) {
  if ([string]::IsNullOrWhiteSpace($s)) { return "" }
  return ($s.Trim() -replace '\s+', ' ').ToLowerInvariant()
}

# --- 2. Verify Auth & Load Data ---
Write-Host "Verifying Jira authentication..." -ForegroundColor Cyan
$me = Invoke-JiraApi -Method "GET" -Path "/rest/api/3/myself"
Write-Host "Authenticated as: $($me.displayName) ($($me.emailAddress))" -ForegroundColor Green

$truth = Get-Content -LiteralPath $TruthPath -Raw -Encoding UTF8 | ConvertFrom-Json
$audit = Get-Content -LiteralPath $AuditPath -Raw -Encoding UTF8 | ConvertFrom-Json

$rowByTaskId = @{}
foreach ($r in $truth.tasks) { $rowByTaskId[$r.taskId] = $r }

$AccountIds = @{
  "Gamilla"              = "712020:9c18c337-99d6-437f-9ba3-b45cd2187373"
  "Carl Roy Gamilla"     = "712020:9c18c337-99d6-437f-9ba3-b45cd2187373"
  "Abanid"               = "712020:7eec61b8-54c5-42e3-b956-c887d75f6202"
  "Kerbie Hector Abanid" = "712020:7eec61b8-54c5-42e3-b956-c887d75f6202"
  "Belmonte"             = "712020:411e8460-fded-423b-9418-2abdbd06e9dd"
  "Lnceey"               = "712020:411e8460-fded-423b-9418-2abdbd06e9dd"
  "Serva"                = "712020:13323396-ada8-4ca3-b841-f5dd09d103fe"
  "Riggie"               = "712020:13323396-ada8-4ca3-b841-f5dd09d103fe"
}
$IssueTypeIds = @{
  "Epic"     = "10045"
  "Story"    = "10046"
  "Task"     = "10048"
  "Sub-task" = "10044"
  "Subtask"  = "10044"
}
$SprintIds = @{}
foreach ($sp in $audit.sprints) { $SprintIds[$sp.name] = [int]$sp.id }

$Log = [ordered]@{
  executedAt               = (Get-Date).ToString("o")
  deletedDuplicates        = @()
  createdIssues            = @()
  renamedIssues            = @()
  updatedAssignees         = @()
  updatedDescriptions      = @()
  updatedParents           = @()
  convertedTaskToStory     = @()
  updatedPriorities        = @()
  priorityBlockedByScreen  = @()
  subtaskConversionAttempt = [ordered]@{ supported = $null; converted = 0; blockedCount = 0; sampleError = "" }
  errors                   = @()
}

# --- STEP 1: Delete Approved Duplicates (G20-120, G20-283) ---
Write-Host "`n[1/7] Deleting approved duplicates (G20-120, G20-283)..." -ForegroundColor Cyan
foreach ($delKey in @("G20-120", "G20-283")) {
  try {
    Invoke-JiraApi -Method "DELETE" -Path "/rest/api/3/issue/$delKey" | Out-Null
    Write-Host "  [DELETED] $delKey" -ForegroundColor Green
    $Log.deletedDuplicates += $delKey
  } catch {
    Write-Warning "  Could not delete $delKey : $_"
    $Log.errors += "DELETE $delKey : $_"
  }
}

# --- STEP 2: Rename G20-82 -> GR-085 ---
Write-Host "`n[2/7] Renaming G20-82 to match GR-085..." -ForegroundColor Cyan
$r85 = $rowByTaskId["GR-085"]
try {
  Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/G20-82" -Body @{
    fields = @{
      summary     = $r85.summary
      description = (New-AdfDoc $r85.description)
    }
  } | Out-Null
  Write-Host "  [RENAMED] G20-82 -> $($r85.summary)" -ForegroundColor Green
  $Log.renamedIssues += [PSCustomObject]@{ key = "G20-82"; taskId = "GR-085"; summary = $r85.summary }
} catch {
  Write-Warning "  Failed to rename G20-82: $_"
  $Log.errors += "RENAME G20-82: $_"
}

# --- STEP 3: Create Missing Issues (GR-015..GR-018, GR-051) ---
Write-Host "`n[3/7] Creating 5 missing issues (GR-015..GR-018, GR-051)..." -ForegroundColor Cyan
$newGr015Key = $null
$createSpecs = @(
  @{ taskId = "GR-015"; parentKey = "G20-2";  sprintName = "G20 Sprint 1" },
  @{ taskId = "GR-016"; parentKey = "NEW_GR015"; sprintName = "G20 Sprint 1" },
  @{ taskId = "GR-017"; parentKey = "NEW_GR015"; sprintName = "G20 Sprint 1" },
  @{ taskId = "GR-018"; parentKey = "NEW_GR015"; sprintName = "G20 Sprint 1" },
  @{ taskId = "GR-051"; parentKey = "G20-47"; sprintName = "G20 Sprint 2" }
)
foreach ($spec in $createSpecs) {
  $r = $rowByTaskId[$spec.taskId]
  $pKey = if ($spec.parentKey -eq "NEW_GR015") { $newGr015Key } else { $spec.parentKey }
  if (-not $pKey) {
    $Log.errors += "CREATE $($spec.taskId): skipped because parent GR-015 failed to create"
    continue
  }
  $fields = @{
    project     = @{ key = $Project }
    issuetype   = @{ id = $IssueTypeIds[$r.issueType] }
    summary     = $r.summary
    description = (New-AdfDoc $r.description)
    parent      = @{ key = $pKey }
    assignee    = @{ id = $AccountIds[$r.assignee] }
  }
  if ($r.issueType -eq "Story" -and $SprintIds.ContainsKey($spec.sprintName)) {
    $fields["customfield_10020"] = $SprintIds[$spec.sprintName]
  }
  try {
    $created = Invoke-JiraApi -Method "POST" -Path "/rest/api/3/issue" -Body @{ fields = $fields }
    $k = $created.key
    if ($spec.taskId -eq "GR-015") { $newGr015Key = $k }
    Set-IssueDone $k | Out-Null
    Write-Host "  [CREATED] $($spec.taskId) -> $k ($($r.issueType), Parent=$pKey, Done)" -ForegroundColor Green
    $Log.createdIssues += [PSCustomObject]@{ taskId = $spec.taskId; key = $k; issueType = $r.issueType; parentKey = $pKey; summary = $r.summary }
  } catch {
    Write-Warning "  Failed to create $($spec.taskId): $_"
    $Log.errors += "CREATE $($spec.taskId): $_"
  }
}

# --- STEP 4: Update Assignees (4 clear fixes; 19 [BL] disregarded per approval) ---
Write-Host "`n[4/7] Updating 4 clear assignees (G20-10, G20-80, G20-307, G20-349)..." -ForegroundColor Cyan
$assigneeFixes = @(
  @{ key = "G20-10";  target = "Riggie" },
  @{ key = "G20-80";  target = "Carl Roy Gamilla" },
  @{ key = "G20-307"; target = "Carl Roy Gamilla" },
  @{ key = "G20-349"; target = "Carl Roy Gamilla" }
)
foreach ($af in $assigneeFixes) {
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$($af.key)" -Body @{
      fields = @{ assignee = @{ id = $AccountIds[$af.target] } }
    } | Out-Null
    Write-Host "  [ASSIGNEE] $($af.key) -> $($af.target)" -ForegroundColor Green
    $Log.updatedAssignees += "$($af.key)->$($af.target)"
  } catch {
    Write-Warning "  Failed assignee $($af.key): $_"
    $Log.errors += "ASSIGNEE $($af.key): $_"
  }
}

# --- STEP 5: Update Descriptions (8) & Sprint 9 Epic Re-parents (G20-471, G20-475 -> G20-467) & 14 Task->Story ---
Write-Host "`n[5/7] Updating 8 descriptions, 2 Epic parents, and 14 Task->Story conversions..." -ForegroundColor Cyan
$descFixes = @(
  @{ key = "G20-18";  taskId = "GR-020" },
  @{ key = "G20-52";  taskId = "GR-055" },
  @{ key = "G20-106"; taskId = "GR-109" },
  @{ key = "G20-109"; taskId = "GR-112" },
  @{ key = "G20-177"; taskId = "GR-179" },
  @{ key = "G20-315"; taskId = "GR-316" },
  @{ key = "G20-397"; taskId = "GR-395" },
  @{ key = "G20-478"; taskId = "GR-476" }
)
foreach ($df in $descFixes) {
  $r = $rowByTaskId[$df.taskId]
  if ([string]::IsNullOrWhiteSpace($r.description)) { continue }
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$($df.key)" -Body @{
      fields = @{ description = (New-AdfDoc $r.description) }
    } | Out-Null
    Write-Host "  [DESC] $($df.key) updated" -ForegroundColor Green
    $Log.updatedDescriptions += $df.key
  } catch {
    Write-Warning "  Failed description $($df.key): $_"
    $Log.errors += "DESC $($df.key): $_"
  }
}

foreach ($pk in @("G20-471", "G20-475")) {
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$pk" -Body @{
      fields = @{ parent = @{ key = "G20-467" } }
    } | Out-Null
    Write-Host "  [PARENT] $pk -> G20-467" -ForegroundColor Green
    $Log.updatedParents += "$pk->G20-467"
  } catch {
    Write-Warning "  Failed parent $pk : $_"
    $Log.errors += "PARENT $pk : $_"
  }
}

$taskToStoryKeys = @("G20-63","G20-265","G20-294","G20-324","G20-334","G20-380","G20-387","G20-402","G20-409","G20-439","G20-446","G20-459","G20-471","G20-475")
foreach ($sk in $taskToStoryKeys) {
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$sk" -Body @{
      fields = @{ issuetype = @{ id = $IssueTypeIds["Story"] } }
    } | Out-Null
    Write-Host "  [TYPE] $sk Task -> Story" -ForegroundColor Green
    $Log.convertedTaskToStory += $sk
  } catch {
    Write-Warning "  Failed Task->Story $sk : $_"
    $Log.errors += "TYPE $sk : $_"
  }
}

# --- STEP 6: Priority Updates ---
Write-Host "`n[6/7] Updating Priorities..." -ForegroundColor Cyan
$prioFindings = $audit.findings | Where-Object { ($_.discrepancies -join ' ') -match 'Priority:' -and $_.jiraKey }
$storyPrioritySupported = $null
$subtaskPrioritySupported = $null

foreach ($f in $prioFindings) {
  $r = $rowByTaskId[$f.taskId]
  if (-not $r -or -not $r.priority) { continue }
  if ($f.issueType -eq "Story" -and $storyPrioritySupported -eq $false) {
    $Log.priorityBlockedByScreen += "$($f.jiraKey) (Story)"
    continue
  }
  if ($f.issueType -eq "Sub-task" -and $subtaskPrioritySupported -eq $false) {
    $Log.priorityBlockedByScreen += "$($f.jiraKey) (Sub-task)"
    continue
  }
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$($f.jiraKey)" -Body @{
      fields = @{ priority = @{ name = $r.priority } }
    } | Out-Null
    $Log.updatedPriorities += "$($f.jiraKey)->$($r.priority)"
    if ($f.issueType -eq "Story") { $storyPrioritySupported = $true }
  } catch {
    $msg = "$_"
    if ($msg -match "Field 'priority' cannot be set") {
      if ($f.issueType -eq "Story") {
        $storyPrioritySupported = $false
        Write-Warning "  Jira Story Edit screen does not expose Priority field (skipping remaining Stories cleanly)."
      } elseif ($f.issueType -eq "Sub-task") {
        $subtaskPrioritySupported = $false
      }
      $Log.priorityBlockedByScreen += "$($f.jiraKey) ($($f.issueType))"
    } else {
      Write-Warning "  Failed Priority $($f.jiraKey): $msg"
      $Log.errors += "PRIORITY $($f.jiraKey): $msg"
    }
  }
}
Write-Host "  Priorities updated: $($Log.updatedPriorities.Count) | Blocked by Jira screen: $($Log.priorityBlockedByScreen.Count)" -ForegroundColor Gray

# --- STEP 7: Option A — Test In-Place Task->Subtask Conversion for Sprints 1-9 ---
Write-Host "`n[7/7] Option A: Testing in-place Task->Subtask conversion on Sprints 1-9..." -ForegroundColor Cyan
$subFindings = @($audit.findings | Where-Object { ($_.discrepancies -join ' ') -match "IssueType: Sheet='Subtask' vs Jira='Task'" -and $_.jiraKey })
# Build WBS->JiraKey map from audit findings
$wbsMap = @{}
foreach ($f in $audit.findings) {
  if ($f.wbsId -and $f.jiraKey) { $wbsMap[$f.wbsId] = $f.jiraKey }
}
$wbsMap["3.2.4.2"] = "G20-82"

$canConvertSubtask = $null
foreach ($sf in $subFindings) {
  $r = $rowByTaskId[$sf.taskId]
  $pKey = if ($r.parentWbs -and $wbsMap.ContainsKey($r.parentWbs)) { $wbsMap[$r.parentWbs] } else { "" }
  if (-not $pKey) { continue }
  if ($canConvertSubtask -eq $false) {
    $Log.subtaskConversionAttempt.blockedCount++
    continue
  }
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/$($sf.jiraKey)" -Body @{
      fields = @{
        issuetype = @{ id = $IssueTypeIds["Subtask"] }
        parent    = @{ key = $pKey }
      }
    } | Out-Null
    $canConvertSubtask = $true
    $Log.subtaskConversionAttempt.supported = $true
    $Log.subtaskConversionAttempt.converted++
  } catch {
    if ($null -eq $canConvertSubtask) {
      $canConvertSubtask = $false
      $Log.subtaskConversionAttempt.supported = $false
      $Log.subtaskConversionAttempt.sampleError = "$_"
      $Log.subtaskConversionAttempt.blockedCount++
      Write-Warning "  Jira Cloud API blocks cross-level Task->Subtask conversion via PUT. Preserving all $($subFindings.Count) existing keys per Option A."
    } else {
      $Log.errors += "SUBTASK $($sf.jiraKey): $_"
    }
  }
}

# If Task->Subtask was blocked, at least fix G20-478's wrong Epic parent (G20-436 -> G20-467)
if ($canConvertSubtask -eq $false) {
  try {
    Invoke-JiraApi -Method "PUT" -Path "/rest/api/3/issue/G20-478" -Body @{
      fields = @{ parent = @{ key = "G20-467" } }
    } | Out-Null
    Write-Host "  [PARENT] G20-478 moved from wrong Epic G20-436 -> G20-467" -ForegroundColor Green
    $Log.updatedParents += "G20-478->G20-467"
  } catch {
    Write-Warning "  Failed parent fix G20-478: $_"
    $Log.errors += "PARENT G20-478: $_"
  }
}

$resJson = $Log | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($ResPath, $resJson, (New-Object System.Text.UTF8Encoding($false)))

# --- STEP 8: Re-run Read-Only Audit for Section 9 Final Validation ---
Write-Host "`nRunning Section 9 Final Validation (re-fetching live Jira G20)..." -ForegroundColor Cyan
$env:JIRA_EMAIL = $Email
$env:JIRA_API_TOKEN = $Token
& (Join-Path $ScriptDir "audit_jira_vs_sheet.ps1")

Write-Host "`n================ ALIGNMENT + FINAL VALIDATION COMPLETE ================" -ForegroundColor Green
Write-Host "Deleted duplicates      : $($Log.deletedDuplicates.Count)"
Write-Host "Created missing issues  : $($Log.createdIssues.Count)"
Write-Host "Renamed issues          : $($Log.renamedIssues.Count)"
Write-Host "Updated assignees       : $($Log.updatedAssignees.Count)"
Write-Host "Updated descriptions    : $($Log.updatedDescriptions.Count)"
Write-Host "Updated parents         : $($Log.updatedParents.Count)"
Write-Host "Converted Task->Story   : $($Log.convertedTaskToStory.Count)"
Write-Host "Updated priorities      : $($Log.updatedPriorities.Count) (Blocked by screen: $($Log.priorityBlockedByScreen.Count))"
Write-Host "Task->Subtask (Option A): Supported=$($Log.subtaskConversionAttempt.supported), Converted=$($Log.subtaskConversionAttempt.converted), Preserved=$($Log.subtaskConversionAttempt.blockedCount)"
Write-Host "Errors                  : $($Log.errors.Count)"
Write-Host "Results saved to        : $ResPath"
