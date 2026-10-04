# 文章添加与同步

返回 [维护指南目录](README.md)。以下步骤基于当前站点实现，命令在完整仓库根目录执行。

## 1. 了解实际加载关系

`Ariticle_written/*.md` → `scripts/generate-catalog.ps1` → `data/articles.js` → `index.html` / `app.js` / `article-markdown.js` / `reader.js` → 书架、Search、Index 和阅读器。

`Ariticle_written` 是仓库现有拼写，请保持一致。网页实际读取 `window.MORIATY_ARTICLES`，目录中包含正文；浏览器不会自动扫描 Markdown 文件，也不会在打开文章时重新读取源文件。因此新增和修改原文后都要同步生成目录。

## 2. 放入原文

将 UTF-8 Markdown 放到 `Ariticle_written/` 的直接下一层。当前脚本不递归扫描子目录。文件名尽量稳定：文章 ID 由路径和文件名生成，改名会改变 ID、链接和书脊标签映射。

网页标题优先采用正文前 1600 字符内符合规则的 H1（长度 2–100）；否则采用清理后的文件名。推荐写法：

```markdown
# 文章完整标题

发布日期: 2026-03-15
修订日期: 2026-10-03

正文……
```

示例日期仅用于说明格式，请填入真实日期；日期未知时省略对应行。生成器只读取文章开头（可选 H1 后）的元数据区，允许 `作品状态`、`作者`、`类别`、`发布日期`、`修订日期`（或 `更新日期`），遇到正文或章节标题便停止。日期支持 `2026-03-15`、`2026年3月15日`、`2026/3/15`；无效日期、冲突日期和早于发布日期的修订日期会阻止生成，并报告文件名。

生成记录包含 `publishedAt` 和 `updatedAt`，格式为 `YYYY-MM-DD`，缺失时为空字符串。阅读器不使用引用年份、文件创建/修改时间或上传时间推测日期；没有发布日期时显示“发布日期未记录”，没有修订日期时不显示修订项。只有已确认的发布日期参与 Index 年份筛选。

当前脚本仍不解析 YAML front matter，不要假设写入 `title:`、`date:`、`tags:` 即可指定元数据。也不要把操作说明放进文章目录，它会被当成文章扫描。

## 3. 计算 ID，补上必填书脊短名

在 PowerShell 7 中运行下面的片段，只替换第一行文件名，包含 `.md`，不要带上目录前缀：

```powershell
$sourceName = '新文章.md'
$normalizedName = $sourceName.Normalize([Text.NormalizationForm]::FormC)
$idInput = ('Ariticle_written/' + $normalizedName).ToLowerInvariant()
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $bytes = [Text.Encoding]::UTF8.GetBytes($idInput)
    $bookId = [Convert]::ToHexString($sha.ComputeHash($bytes)).ToLowerInvariant().Substring(0, 12)
    $bookId
} finally {
    $sha.Dispose()
}
```

编辑 `scripts/generate-catalog.ps1` 顶部的 `$spineLabels`，在已有条目之间加入一行，将示例 ID 替换成实际输出：

```powershell
    '实际的12位ID' = '书脊短名'
```

书脊短名应易读且不超过 6 个字符。缺少映射会报 `Missing curated spine label`，超过长度会报 `Spine label exceeds six characters`；两者都会使本次生成失败。不能只看到旧目录还在，就认为新文章已生成成功。

本次已登记的两篇文章可作参照：

| 原文 | ID | 书脊短名 | 书架 |
| --- | --- | --- | --- |
| `公平.md` | `a0c24b6306ee` | 公平正义 | `thought` |
| `从静态互利到动态依赖_交换能力存量与合作共赢的跨期经济学模型.md` | `77b7e070bb9a` | 动态依赖 | `policy` |

## 4. 检查分类规则

`$shelves` 按顺序匹配文章标题中的关键词，首次命中即确定书架；它不读取全文来判断书架。

| 值 | 对应方向 |
| --- | --- |
| `thought` | 思想、认知、自我 |
| `society` | 社会、文化、群体 |
| `policy` | 政策、经济、治理 |
| `technology` | 科技、数据、医疗 |
| `literature` | 文学、创作 |
| `archive` | 未匹配时的档案、学习、杂记 |

如果标题无法命中合适规则，可在对应关键词列表中补充有针对性的词。本次为《公平》加入了 `thought` 的“公平”关键词。规则改动会影响所有匹配标题，应检查生成后的分类变化。

类型由 `Get-ArticleType` 按标题关键词生成；标签来自标题和正文前 3200 字符，按 `$tagRules` 顺序最多取 4 个。需要长期调整时修改生成规则，避免仅改 `data/articles.js`，否则下次生成会覆盖。

## 5. 生成目录

```powershell
pwsh -File scripts/generate-catalog.ps1
```

需要 PowerShell 7（命令名 `pwsh`），不建议改用 Windows PowerShell 5.1。脚本成功后会写入：

- `data/articles.js`：含元数据及正文的目录。
- `data/review-needed.json`：空标题或疑似乱码标题的复核名单；正常情况下为 `[]`。

脚本会跳过 `$excludedSourceNames` 中的文件。同标题且内容哈希相同的文件会合并到一条记录；同标题但内容不同会生成版本区分。因此目录条数不一定等于文件数，也不一定每次恰好增加上传数量。

不要删除或解除原有的排除规则来解决新文章不显示的问题。

## 6. 回读生成结果

以下片段只读取生成结果，不执行目录中的 JavaScript：

```powershell
$catalogText = Get-Content -LiteralPath 'data/articles.js' -Raw -Encoding UTF8
$catalogJson = $catalogText -replace '^\s*window\.MORIATY_ARTICLES\s*=\s*', '' -replace ';\s*$', ''
$records = @($catalogJson | ConvertFrom-Json)
$sourceName = '新文章.md'
$book = @($records | Where-Object { $_.sourceFiles -contains $sourceName })
if ($book.Count -ne 1) { throw '未找到唯一的新文章记录，请检查复核名单、去重和文件名。' }
$book | Select-Object id, slug, title, displayTitle, shelf, type, publishedAt, updatedAt, year, tags, spineLabel, wordCount, readingTime
Get-Content -LiteralPath 'data/review-needed.json' -Raw -Encoding UTF8
```

确认正文非空、首尾完整，ID 无冲突，分类、标题、书脊短名正确。`year` 只取 `publishedAt` 的年份；缺少发布日期时为空。旧规则曾把经济学文章引用的 Arrow (1962) 识别为文章年份，该推测规则已移除。

阅读器会去除与文章标题相同的首个正文标题，源 Markdown 保持原样。章节目录取正文标题，排除引用块和代码中的标题；没有章节的短文不显示空目录。手机目录默认收起，顶部“目录”可以重新展开。相关文章优先根据共同标签及同一书架选取最多三篇，不推荐自身或无关联内容。

日期解析和生成结果可用以下命令检查：

```powershell
pwsh -NoProfile -File tests/article-metadata.Tests.ps1
pwsh -NoProfile -File scripts/generate-catalog.ps1
node --test tests/catalog.test.cjs
```

完整阅读器浏览器回归步骤及用例见 [阅读器测试说明](../testing/reader.md)。

## 阅读排版规则

`article-markdown.js` 使用本地 Marked 和 KaTeX 渲染，依赖及许可证在 `assets/vendor/`。无需外部 CDN。它只调整显示，保留 Markdown 原文、目录记录与文章 ID。

建议使用 `## 章节`、`### 小节` 和标准 `1. 项目` 列表。阅读器也识别独立的短中文章节名（例如 `一、前言`、`（一）背景`）和独立加粗标题，修复中文段落的导出缩进及紧凑数字列表。原有列表编号会保留，不会把 `9.30` 等日期改为列表。诗歌保留逐行换行，《公子风雅录》按篇章、诗题和短诗句组织。

公式支持 `\(...\)`、`\[...\]`、`$...$`、`$$...$$`；显示公式、表格和代码块超宽时在各自容器内滚动。公式无法解析时保留原式。原始 HTML 按文本显示，链接与图片地址经过筛选。

图片可以使用完整的 PNG/JPEG/GIF/WebP base64 数据、站内 `assets/`、`raw/`、`Ariticle_written/` 路径或 HTTPS 地址。相对文件名应改成实际站内路径，并提交相应资源；`data:image/...;base64...` 是截断占位，不能还原图片。2026-10-04 按用户要求删除了 10 篇文章中全部 19 处缺失图片引用，并同步目录；这些位置不再显示缺图提示。初始扫描记录见 [排版检查报告](../audits/2026-10-04-formatting.md)。

《在人性与性别标签之间自适应》的导出表格缺少续行首个空白单元格，渲染器对该源文件做了定向修复。新表格应为每行补齐单元格，不要依赖这一特例。阅读样式同时保存在 `styles.css` 和 `index.html` 的内嵌样式中，修改时保持一致。

## 7. 页面检查与发布

1. 打开本地 `index.html`，在 Library 的 Search 输入标题中的独特词。
2. 在 Index 中检查新条目与分类筛选，再点击进入正文。
3. 旋转到对应书架，检查短名和预览卡，再打开文章。
4. 确认阅读器的标题、正文首尾、目录（如有）、图片与链接正常。含公式的文章应另外查看公式显示；目录收录成功不代表公式排版已验证。
5. 当前文章深链接形式为 `#book-<ID>`，可直接打开或刷新验证。本次例子：[公平](https://moriatyli.github.io/#book-a0c24b6306ee)、[动态依赖](https://moriatyli.github.io/#book-77b7e070bb9a)。
6. 按 [通用发布步骤](README.md#通用发布步骤) 发布。提交范围应包含新原文、生成器规则（如有修改）、`data/articles.js`，以及发生变化的 `data/review-needed.json`。

如果只是修改既有文章：保持文件名稳定，修改原文后重新运行生成器，检查并一起提交原文和目录。

## 常见问题

| 现象 | 排查方向 |
| --- | --- |
| 原文在 GitHub，但网页没有 | 是否重新生成并提交 `data/articles.js`，Pages 是否部署了这次提交 |
| 生成报缺少书脊名 | 按报错中的 ID 补入 `$spineLabels`，然后重新生成 |
| 标题乱码或缺席 | 检查 UTF-8、首个 H1 和 `data/review-needed.json` |
| 出现在错误书架 | 检查标题关键词及 `$shelves` 的先后顺序 |
| 改名后旧链接失效 | ID 依赖源文件名；核对新 ID、标签映射和已有引用 |
| 发布日期未记录 | 在文章开头的元数据区补充真实 `发布日期`，再重新生成目录；不要使用正文引用年份 |
| 本地正常但线上还是旧内容 | 核对推送分支、部署提交 SHA、部署结果，再排除浏览器缓存 |

