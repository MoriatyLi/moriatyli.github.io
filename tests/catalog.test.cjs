const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../data/articles.js'), 'utf8');
const articles = JSON.parse(source.replace(/^\s*window\.MORIATY_ARTICLES\s*=\s*/, '').replace(/;\s*$/, ''));

test('explicit publication metadata is retained as a calendar date', () => {
  const article = articles.find(item => item.title === '关于AI的十一个猜想');
  assert.equal(article.publishedAt, '2026-03-15');
  assert.equal(article.updatedAt, '');
  assert.equal(article.year, '2026');
});

test('missing dates and citation years are never presented as publication dates', () => {
  for (const id of ['a721704521f4', '77b7e070bb9a']) {
    const article = articles.find(item => item.id === id);
    assert.equal(article.publishedAt, '');
    assert.equal(article.updatedAt, '');
    assert.equal(article.year, '');
  }
});

test('regenerating metadata preserves the catalog and owner exclusion', () => {
  assert.equal(articles.length, 92);
  assert.equal(new Set(articles.map(item => item.id)).size, 92);
  assert.ok(articles.every(item => item.slug === `book-${item.id}` && item.markdown));
  assert.ok(!articles.some(item => item.sourceFiles.includes('数聚新潮——医疗健康合成数据交易的经纪商培育创业模式.md')));
  assert.ok(!articles.some(item => item.sourceFiles.includes('计划书.md')));
});
