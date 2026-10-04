# 阅读器验证

日期和目录测试不需要安装依赖：

```powershell
pwsh -NoProfile -File tests/article-metadata.Tests.ps1
pwsh -NoProfile -File scripts/generate-catalog.ps1
node --test tests/catalog.test.cjs tests/typography.test.cjs
node --check article-markdown.js
node --check reader.js
node --check app.js
```

`tests/reader.browser.js` 是接受 Playwright `page` 参数的异步函数。在仓库根目录启动静态 HTTP 服务，监听 `127.0.0.1:4173`，然后用 Playwright MCP 的 `browser_run_code_unsafe` 工具，指定 `filename: "tests/reader.browser.js"`。也可以在现有 Playwright 环境中读取文件，求值为函数并调用，断言返回的 `failed` 等于 0。测试不访问线上站点，不修改文章文件。

浏览器用例覆盖：

- 《正义》重复标题去除、六节目录、章节定位、保留文章 hash。
- 明确发布日期和缺失日期、修订日期的呈现。
- NIGHT/PAPER 的不透明背景及跳转后主题保留。
- 复制成功反馈与剪贴板拒绝后的手动复制；测试替换剪贴板 API，不覆盖系统剪贴板。
- 相关文章排除自身、无关内容，点击后与重新加载后的正文一致。
- 390px 手机目录、320px 控件布局、键盘焦点循环和目录展开。
- 《夏夜同游》等无章节短文，以及同名章节、引用标题、代码中的标题和不同开篇标题。

最后一组测试使用页面级临时目录数据，结束后移除路由拦截，恢复真实目录。截图还应检查桌面 NIGHT、手机 PAPER 和文末相关文章。

2026-10-03 验证：21 项浏览器用例通过，3 项目录测试通过，日期格式/有效性/先后顺序测试通过。生成前后都是 92 篇；除 `publishedAt`、`updatedAt`、`year` 外，所有文章记录字段完全一致。

## 全量排版检查

`tests/typography.audit.js` 同样接受 Playwright `page` 参数，使用上述本地服务，通过 INDEX 按标题逐篇打开真实目录。它以 1280×900、390×844 两种窗口和 NIGHT/PAPER 两种主题检查全部文章，返回 `report` 明细及汇总。全量检查应确认 `overflow`、`rawFormulas`、`formulaErrors` 都为空，`rawMetadata`、`imageFailures`、`duplicateTitles`、`mismatchedDirectories` 都为 0。`missingImages` 记录缺图占位数量，不等于成功恢复了资源。

`tests/typography.test.cjs` 覆盖缩进段落、中文标题、紧凑列表、非连续编号、诗集分节、元数据、公式、表格、嵌套列表、代码、诗歌换行、缺图提示和 HTML/链接转义，以及已知导出表格的续行错列修复。

自动检查之外，还应抽查《动态依赖》长公式、《2026中国女性主义运动报告》章节、《关于AI的十一个猜想》编号、《公子风雅录》诗题与诗行、《在人性与性别标签之间自适应》表格和《卫健数据流通交易盒外部分》长文。表格的男性/女性列须对齐，手机长标题应均衡换行。

2026-10-04 验证结果及缺图清单见 [全量排版报告](../audits/2026-10-04-formatting.md)。原文与 `data/articles.js` 未在这轮排版工作中修改。
