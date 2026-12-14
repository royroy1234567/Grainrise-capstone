$ErrorActionPreference = "Stop"

$xlsxPath = "C:\Users\Tin\.gemini\antigravity\brain\60abf83d-7889-4181-b9f6-324917e3f5d3\.user_uploaded\media_1797166076324_d436c086.xlsx"
$outDir = "c:\Users\Tin\OneDrive\Desktop\Roy Files\Grainrise-capstone\scripts\jira-audit"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($xlsxPath)

function Read-ZipXml($entryPath) {
    $entry = $zip.GetEntry($entryPath)
    if (-not $entry) { return $null }
    $sr = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
    $content = $sr.ReadToEnd()
    $sr.Close()
    return [xml]$content
}

# Load shared strings
$sstXml = Read-ZipXml "xl/sharedStrings.xml"
$sharedStrings = @()
if ($sstXml) {
    foreach ($si in $sstXml.sst.si) {
        if ($null -ne $si.t) {
            if ($si.t -is [string]) { $sharedStrings += $si.t }
            else { $sharedStrings += $si.t.'#text' }
        } elseif ($null -ne $si.r) {
            $sb = New-Object System.Text.StringBuilder
            foreach ($r in $si.r) {
                if ($r.t -is [string]) { [void]$sb.Append($r.t) }
                elseif ($null -ne $r.t.'#text') { [void]$sb.Append($r.t.'#text') }
            }
            $sharedStrings += $sb.ToString()
        } else {
            $sharedStrings += ""
        }
    }
}

# Map sheet names to file paths via workbook.xml + workbook.xml.rels
$wbXml = Read-ZipXml "xl/workbook.xml"
$relsXml = Read-ZipXml "xl/_rels/workbook.xml.rels"
$relMap = @{}
foreach ($rel in $relsXml.Relationships.Relationship) {
    $relMap[$rel.Id] = $rel.Target
}
$sheetFiles = @{}
foreach ($s in $wbXml.workbook.sheets.sheet) {
    $target = $relMap[$s.id]
    if ($target -notlike "xl/*") { $target = "xl/$target" }
    $sheetFiles[$s.name] = $target
}

function Convert-ColToIndex($colLetters) {
    $idx = 0
    foreach ($ch in $colLetters.ToCharArray()) {
        $idx = $idx * 26 + ([int][char]$ch - [int][char]'A' + 1)
    }
    return $idx - 1
}

function Convert-ExcelSerialDate($val) {
    if ([string]::IsNullOrWhiteSpace($val)) { return "" }
    $num = 0.0
    if ([double]::TryParse($val, [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$num)) {
        if ($num -gt 40000 -and $num -lt 60000) {
            $dt = ([datetime]"1899-12-30").AddDays($num)
            return $dt.ToString("yyyy-MM-dd")
        }
    }
    return $val
}

function Parse-SheetRows($entryPath) {
    $xml = Read-ZipXml $entryPath
    $rows = @()
    foreach ($row in $xml.worksheet.sheetData.row) {
        $rowDict = @{}
        $maxCol = -1
        foreach ($c in $row.c) {
            $ref = $c.r
            $colLetters = [regex]::Replace($ref, '\d+', '')
            $colIdx = Convert-ColToIndex $colLetters
            if ($colIdx -gt $maxCol) { $maxCol = $colIdx }
            $val = ""
            if ($c.t -eq "s") {
                $sIdx = [int]$c.v
                if ($sIdx -ge 0 -and $sIdx -lt $sharedStrings.Count) {
                    $val = $sharedStrings[$sIdx]
                }
            } elseif ($c.t -eq "inlineStr") {
                $val = $c.is.t
            } elseif ($null -ne $c.v) {
                $val = [string]$c.v
            }
            $rowDict[$colIdx] = $val
        }
        $arr = New-Object string[] ($maxCol + 1)
        for ($i = 0; $i -le $maxCol; $i++) {
            if ($rowDict.ContainsKey($i)) { $arr[$i] = $rowDict[$i] } else { $arr[$i] = "" }
        }
        $rows += ,@([int]$row.r, $arr)
    }
    return $rows
}

# 1. Parse Task Management
$tmRaw = Parse-SheetRows $sheetFiles["Task Management"]
$headerRowIdx = -1
$headers = @()
for ($i = 0; $i -lt $tmRaw.Count; $i++) {
    $cells = $tmRaw[$i][1]
    if ($cells.Length -gt 0 -and $cells[0] -eq "Task ID") {
        $headerRowIdx = $i
        $headers = $cells
        break
    }
}
Write-Host "Task Management header at row $($tmRaw[$headerRowIdx][0]): $($headers -join ' | ')"

$tasks = @()
for ($i = $headerRowIdx + 1; $i -lt $tmRaw.Count; $i++) {
    $rowNum = $tmRaw[$i][0]
    $cells = $tmRaw[$i][1]
    if ($cells.Length -eq 0 -or [string]::IsNullOrWhiteSpace($cells[0])) { continue }
    $taskId = $cells[0].Trim()
    if ($taskId -notmatch '^GR-\d+$') { continue }

    $getVal = {
        param($idx)
        if ($idx -lt $cells.Length -and $null -ne $cells[$idx]) { return $cells[$idx].Trim() }
        return ""
    }

    $wbs = & $getVal 1
    $iType = & $getVal 6
    $parentWbs = ""
    if ($iType -ne "Epic" -and $wbs -match '^(.+)\.[^.]+$') {
        $parentWbs = $Matches[1]
    }

    $obj = [ordered]@{
        rowNumber            = $rowNum
        taskId               = $taskId
        wbsId                = $wbs
        parentWbs            = $parentWbs
        sprint               = & $getVal 2
        epicModule           = & $getVal 3
        summary              = & $getVal 4
        description          = & $getVal 5
        issueType            = $iType
        assignee             = & $getVal 7
        reporter             = & $getVal 8
        priority             = & $getVal 9
        status               = & $getVal 10
        startDate            = Convert-ExcelSerialDate (& $getVal 11)
        dueDate              = Convert-ExcelSerialDate (& $getVal 12)
        actualCompletionDate = Convert-ExcelSerialDate (& $getVal 13)
        progressPercent      = & $getVal 14
        storyPoints          = & $getVal 15
        dependencies         = & $getVal 16
        acceptanceCriteria   = & $getVal 17
        remarks              = & $getVal 18
    }
    $tasks += [PSCustomObject]$obj
}

# 2. Parse Sprint Monitoring
$smRaw = Parse-SheetRows $sheetFiles["Sprint Monitoring"]
$sprints = @()
foreach ($r in $smRaw) {
    $cells = $r[1]
    if ($cells.Length -ge 3 -and $cells[0] -match '^Sprint\s+\d+$') {
        $sprints += [PSCustomObject][ordered]@{
            sprint    = $cells[0].Trim()
            startDate = Convert-ExcelSerialDate $cells[1]
            endDate   = Convert-ExcelSerialDate $cells[2]
            rawCells  = $cells
        }
    }
}

$zip.Dispose()

$result = [ordered]@{
    sourceFile   = $xlsxPath
    extractedAt  = (Get-Date).ToString("o")
    totalTasks   = $tasks.Count
    headers      = $headers
    sprints      = $sprints
    tasks        = $tasks
}

$outJson = Join-Path $outDir "spreadsheet_truth.json"
$jsonText = $result | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText($outJson, $jsonText, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Extracted $($tasks.Count) tasks and $($sprints.Count) sprint rows to $outJson"
Write-Host "Issue Type breakdown:"
$tasks | Group-Object issueType | Select-Object Name, Count | Format-Table -AutoSize
Write-Host "Assignee breakdown:"
$tasks | Group-Object assignee | Select-Object Name, Count | Format-Table -AutoSize
Write-Host "Status breakdown:"
$tasks | Group-Object status | Select-Object Name, Count | Format-Table -AutoSize
Write-Host "Sprint breakdown:"
$tasks | Group-Object sprint | Select-Object Name, Count | Format-Table -AutoSize
