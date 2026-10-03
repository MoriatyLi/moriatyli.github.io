# Only a leading metadata block is authoritative; prose and source timestamps are not.
function ConvertTo-ArticleDate([string]$value) {
    $normalized = $value.Trim().Replace('年', '-').Replace('月', '-').Replace('日', '').Replace('/', '-')
    if ($normalized -notmatch '^(\d{4})-(\d{1,2})-(\d{1,2})$') {
        throw "Invalid article date '$value'. Use YYYY-MM-DD or YYYY年M月D日."
    }
    try {
        return ([datetime]::new([int]$Matches[1], [int]$Matches[2], [int]$Matches[3])).ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
    } catch {
        throw "Invalid calendar date '$value'."
    }
}

function Get-ArticleDates([string]$markdown) {
    $dates = @{ publishedAt = ''; updatedAt = '' }
    $atStart = $true
    foreach ($line in ($markdown -split '\r?\n')) {
        $text = $line.Trim().TrimStart([char]0xfeff)
        if (-not $text) { continue }
        if ($atStart -and $text -match '^#\s+') { $atStart = $false; continue }
        $atStart = $false
        if ($text -notmatch '^(作品状态|作者|类别|发布日期|修订日期|更新日期)\s*[:：]\s*(.*?)\s*$') { break }
        $label = $Matches[1]
        $value = $Matches[2]
        if ($label -in @('发布日期', '修订日期', '更新日期')) {
            $key = if ($label -eq '发布日期') { 'publishedAt' } else { 'updatedAt' }
            $date = ConvertTo-ArticleDate $value
            if ($dates[$key] -and $dates[$key] -ne $date) { throw "Conflicting article dates for '$label'." }
            $dates[$key] = $date
        }
    }
    if ($dates.publishedAt -and $dates.updatedAt -and $dates.updatedAt -lt $dates.publishedAt) {
        throw 'Article revision date precedes its publication date.'
    }
    return [pscustomobject]$dates
}
