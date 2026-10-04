const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const context = { window: {}, URL, console };
context.window = context;
for (const filename of ['assets/vendor/marked/marked.umd.js', 'assets/vendor/katex/katex.min.js', 'article-markdown.js']) {
  if (!fs.existsSync(path.join(root, filename))) continue;
  vm.runInNewContext(fs.readFileSync(path.join(root, filename), 'utf8'), context, { filename });
}
const render = (markdown, extra = {}) => {
  assert.ok(context.MoriatyMarkdown, 'The full article formatting renderer is missing');
  return context.MoriatyMarkdown.render({ title: '测试', displayTitle: '测试', markdown, ...extra });
};

test('Chinese prose indentation is preserved as text, not mistaken for code', () => {
  const html = render('# 测试\n\n一、前言\n\n        这是正文。\n\n二、结语\n\n        这是结语。');
  assert.match(html, /<h2[^>]*>一、前言/);
  assert.match(html, /<p>这是正文/);
  assert.doesNotMatch(html, /<pre>/);
});
test('compact numeric and Chinese lists retain numbering; dates remain prose', () => {
  const html = render('1.第一项\n\n2.第二项\n\n3、第三项\n\n9.30日市场上涨。\n\n2024.11');
  assert.match(html, /<ol/);
  assert.match(html, /<li[^>]*>[\s\S]*第一项/);
  assert.match(html, /9\.30日市场上涨/);
  assert.doesNotMatch(html, /start="(?:9|2024)"/);
});
test('original nonconsecutive list numbers remain explicit', () => {
  const html = render('2. 第二步\n4. 第四步\n5. 第五步');
  assert.match(html, /<li value="4">/);
});
test('a poetry anthology keeps poem titles and groups short verse lines', () => {
  const html = render('诗词篇\n\n乡村田园\n\n春日百花齐斗艳，\n\n夏日瓜藤绕满墙。\n\n2021', { sourceFiles: ['公子风雅录.md'] });
  assert.match(html, /<h2>诗词篇/);
  assert.match(html, /<h3>乡村田园/);
  assert.match(html, /<h2>2021/);
  assert.match(html, /齐斗艳，<br>[\s\S]*夏日/);
});
test('header metadata becomes a separate definition list; body metadata-like prose stays', () => {
  const html = render('# 测试\n\n作品状态: 草稿\n作者: Moriaty\n发布日期: 2026-03-15\n类别: 哲学\n\n正文\n\n作者: 这是正文里的角色。');
  assert.match(html, /article-metadata/);
  assert.match(html, /<dt>作品状态<\/dt><dd>草稿/);
  assert.match(html, /<p>作者: 这是正文里的角色/);
  assert.doesNotMatch(html, /<dd>2026-03-15/);
});
test('display and inline formulas render without eating subscripts or arrows', () => {
  const html = render('变量 \\(K_{ij,t}\\) 和 $x$。\n\n\\[\nU_{i,t}=\\frac{x_i}{y_t} \\rightarrow 1\n\\]\n\n$$y=2$$');
  assert.match(html, /class="katex"/);
  assert.match(html, /katex-display/);
  assert.match(html, /<math/);
  assert.equal((html.match(/class="katex"/g) || []).length, 4);
  assert.doesNotMatch(html, /katex-error|math-error/);
});
test('Markdown tables, nested lists, ordered starts, and code remain structured', () => {
  const html = render('段落\n| A | B |\n| --- | --- |\n| a | b |\n\n3. 第三项\n   - 子项\n\n```js\nconst x_y = "**not bold**";\n```');
  assert.match(html, /table-wrap[\s\S]*<table/);
  assert.match(html, /<ol start="3">/);
  assert.match(html, /<ul>[\s\S]*子项/);
  assert.match(html, /x_y = &quot;\*\*not bold\*\*&quot;/);
  const cover = render('|  |\n| --- |\n| 理论体系 |');
  assert.match(cover, /table-wrap--single/);
  assert.match(cover, /<td>理论体系<\/td>/);
  assert.doesNotMatch(cover, /<thead>/);
});
test('poetry line breaks and text emphasis survive parsing', () => {
  const html = render('春日百花齐斗艳，\n夏日瓜藤绕满墙。\n\n**诗心**与 `x_y`', { type: 'POETRY' });
  assert.match(html, /齐斗艳，[\s\S]*<br>[\s\S]*夏日/);
  assert.match(html, /<strong>诗心<\/strong>/);
  assert.match(html, /<code>x_y<\/code>/);
});

test('the known exported comparison table restores continuation cells without shifting labels', () => {
  const markdown = '|  |  |  |\n| --- | --- | --- |\n|  | 男性 | 女性 |\n| 行为与性格 | 坚强 | 温柔 |\n| 理性 | 无私 |';
  const html = render(markdown, { sourceFiles: ['在人性与性别标签之间自适应.md'] });
  assert.match(html, /<th>男性<\/th>[\s\S]*<th>女性<\/th>/);
  assert.match(html, /<td><\/td>\s*<td>理性<\/td>\s*<td>无私<\/td>/);
  const unrelated = render(markdown);
  assert.match(unrelated, /<td>理性<\/td>\s*<td>无私<\/td>\s*<td><\/td>/);
});
test('missing image placeholders are explicit; valid embedded images remain images', () => {
  const html = render('![](data:image/png;base64...)\n\n![图](data:image/png;base64,aGVsbG8=)');
  assert.match(html, /image-missing/);
  assert.match(html, /原文图片资源缺失/);
  assert.match(html, /<img[^>]+data:image\/png;base64,aGVsbG8=/);
});
test('raw HTML and dangerous links are not executed', () => {
  const html = render('<script>alert(1)</script>\n\n[危险](javascript:alert)\n\n![危险](javascript:alert)');
  assert.doesNotMatch(html, /<script>|href="javascript:|src="javascript:/);
});
