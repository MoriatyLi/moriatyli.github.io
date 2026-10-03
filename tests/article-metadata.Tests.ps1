$ErrorActionPreference = 'Stop'
$parserPath = Join-Path $PSScriptRoot '../scripts/article-metadata.ps1'
if (-not (Test-Path -LiteralPath $parserPath)) { throw 'Explicit article date parser has not been implemented.' }
. $parserPath

function Assert-Equal($actual, $expected, [string]$message) {
    if ($actual -cne $expected) { throw "$message - expected '$expected', got '$actual'" }
}
function Assert-Invalid([string]$markdown) {
    $threw = $false
    try { Get-ArticleDates $markdown | Out-Null } catch { $threw = $true }
    if (-not $threw) { throw 'Invalid metadata must not be silently published.' }
}

$dates = Get-ArticleDates "# 测试`n`n作品状态: 完成`n作者: 作者`n发布日期: 2026年3月15日`n修订日期：2026-10-03`n类别: 随笔`n`n正文"
Assert-Equal $dates.publishedAt '2026-03-15' 'Chinese publication date'
Assert-Equal $dates.updatedAt '2026-10-03' 'ISO revision date'
$dates = Get-ArticleDates "发布日期: 2024/2/29`n更新日期: 2024-3-1`n`n正文"
Assert-Equal $dates.publishedAt '2024-02-29' 'Leap day without a title'
Assert-Equal $dates.updatedAt '2024-03-01' 'Revision alias'
$dates = Get-ArticleDates "# 文献讨论`n`nArrow (1962)`n`n发布日期: 1999-01-01"
Assert-Equal $dates.publishedAt '' 'Body citations must not be metadata'
$dates = Get-ArticleDates '# 2026展望'
Assert-Equal $dates.publishedAt '' 'Title years must not be metadata'
$dates = Get-ArticleDates "# 程序`n`n~~~`n发布日期: 1999-01-01`n~~~"
Assert-Equal $dates.publishedAt '' 'Code blocks must not be metadata'
$dates = Get-ArticleDates "# 无日期`n`n正文"
Assert-Equal $dates.updatedAt '' 'No inferred revision date'
Assert-Invalid "发布日期: 2026-02-29"
Assert-Invalid "发布日期: 2026-13-01"
Assert-Invalid "发布日期: 昨天"
Assert-Invalid "发布日期: 2026-03-15`n修订日期: 2026-03-14"
Write-Output 'PASS: explicit article date formats, chronology, missing dates, and citation/code exclusion.'
