async (page) => {
  const results = [];
  async function check(name, run) {
    try { await run(); results.push({ name, passed: true }); }
    catch (error) { results.push({ name, passed: false, error: error.message }); }
  }
  function assert(value, message) { if (!value) throw new Error(message); }
  const base = 'http://127.0.0.1:4173/';
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${base}#book-a721704521f4`);
  await page.reload();
  await page.locator('#reader.is-open').waitFor();
  await page.locator('#themeNight').click();

  await check('article title appears only once', async () => {
    assert(await page.locator('#reader').getByRole('heading', { name: '正义', exact: true }).count() === 1, 'Duplicate article title');
  });
  await check('chapter directory navigates inside the reader without losing article link', async () => {
    assert(await page.locator('#readerTocList button').count() === 6, 'Expected six chapters');
    await page.locator('#readerTocList button').nth(2).click();
    const state = await page.evaluate(() => ({
      hash: location.hash,
      focused: document.activeElement.textContent,
      y: document.activeElement.getBoundingClientRect().top,
      toolbar: document.querySelector('.reader__top').getBoundingClientRect().bottom
    }));
    assert(state.hash === '#book-a721704521f4', 'Article URL changed');
    assert(state.focused === '三、恰当的位置由什么决定', 'Chapter did not receive focus');
    assert(state.y >= state.toolbar && state.y < 350, 'Chapter obscured by toolbar');
  });
  await check('unknown publication date is honest', async () => {
    assert((await page.locator('#readerMeta').innerText()).includes('发布日期未记录'), 'Missing date is not explained');
  });
  await check('night surface is opaque', async () => {
    const color = await page.locator('#reader').evaluate(node => getComputedStyle(node).backgroundColor);
    assert(color === 'rgb(5, 5, 5)', `Unexpected background: ${color}`);
  });
  await check('copy link action exists', async () => {
    assert(await page.getByRole('button', { name: '复制链接', exact: true }).count() === 1, 'Missing copy-link control');
  });
  await check('related articles omit the current article', async () => {
    const links = await page.locator('#readerRelatedList a').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
    assert(links.length > 0 && links.length <= 3, 'Expected one to three recommendations');
    assert(!links.includes('#book-a721704521f4'), 'Self-recommendation');
  });
  await check('copy success writes the article deep link and reports success', async () => {
    await page.evaluate(() => {
      window.testOriginalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async value => { window.testCopiedLink = value; }
      } });
    });
    await page.locator('#readerCopy').click();
    await page.waitForFunction(() => document.getElementById('readerCopy').textContent === '已复制');
    assert(await page.evaluate(() => window.testCopiedLink) === `${base}#book-a721704521f4`, 'Incorrect copied link');
  });
  await check('clipboard denial offers a focused, fully selected manual link', async () => {
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('Denied'); }; });
    await page.locator('#readerCopy').click();
    await page.locator('#readerManualCopy').waitFor({ state: 'visible' });
    const state = await page.locator('#readerLink').evaluate(input => ({
      value: input.value, selected: input.selectionEnd - input.selectionStart,
      focused: document.activeElement === input
    }));
    assert(state.value === `${base}#book-a721704521f4` && state.selected === state.value.length && state.focused, 'Manual fallback is not usable');
    await page.evaluate(() => {
      if (window.testOriginalClipboard) Object.defineProperty(navigator, 'clipboard', window.testOriginalClipboard);
      else delete navigator.clipboard;
    });
  });
  await check('paper theme is opaque and retains chapter navigation', async () => {
    await page.locator('#themePaper').click();
    assert(await page.locator('#themePaper').getAttribute('aria-pressed') === 'true', 'Paper is not selected');
    assert(await page.locator('#reader').evaluate(node => getComputedStyle(node).backgroundColor) === 'rgb(232, 224, 209)', 'Incorrect paper surface');
    await page.locator('#readerTocButton').click();
    assert(await page.locator('#readerToc').evaluate(node => node.open), 'Directory cannot be reopened');
  });
  let relatedHash;
  await check('related link opens its article and preserves the selected theme', async () => {
    const link = page.locator('#readerRelatedList a').first();
    relatedHash = await link.getAttribute('href');
    const title = await link.locator('strong').innerText();
    await link.click();
    assert(await page.locator('#readerTitle').innerText() === title, 'Related article was not opened');
    assert(new URL(page.url()).hash === relatedHash, 'Incorrect related deep link');
    assert(await page.locator('#themePaper').getAttribute('aria-pressed') === 'true', 'Theme changed on navigation');
    assert(await page.locator('#readerManualCopy').isHidden(), 'Copy fallback leaked into the next article');
  });
  await check('reloading a related deep link opens the same article', async () => {
    const title = await page.locator('#readerTitle').innerText();
    await page.reload();
    await page.locator('#reader.is-open').waitFor();
    assert(await page.locator('#readerTitle').innerText() === title && new URL(page.url()).hash === relatedHash, 'Deep link reload failed');
  });
  await check('real metadata displays a publication date without fabricating a revision', async () => {
    const slug = await page.evaluate(() => window.MORIATY_ARTICLES.find(item => item.title === '关于AI的十一个猜想').slug);
    await page.goto(`${base}#${slug}`);
    await page.reload();
    assert(await page.locator('#readerMeta time').getAttribute('datetime') === '2026-03-15', 'Publication metadata lost');
    assert(!(await page.locator('#readerMeta').innerText()).includes('修订'), 'Invented revision');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}#book-a721704521f4`);
  await page.reload();
  await check('mobile directory starts collapsed and toolbar has no horizontal overflow', async () => {
    assert(!(await page.locator('#readerToc').evaluate(node => node.open)), 'Mobile directory starts expanded');
    assert(await page.locator('#reader').evaluate(node => node.scrollWidth <= node.clientWidth), 'Mobile overflow');
    assert(await page.locator('#readerCopy').isVisible() && await page.locator('#themePaper').isVisible(), 'Mobile controls missing');
  });
  await check('mobile chapter jump closes the directory and focuses an unobscured heading', async () => {
    await page.locator('#readerTocButton').click();
    await page.locator('#readerTocList button').nth(3).click();
    const state = await page.evaluate(() => ({
      y: document.activeElement.getBoundingClientRect().top,
      toolbar: document.querySelector('.reader__top').getBoundingClientRect().bottom,
      open: document.getElementById('readerToc').open,
      hash: location.hash
    }));
    assert(!state.open && state.y >= state.toolbar && state.y < 350 && state.hash === '#book-a721704521f4', 'Mobile jump is obscured or lost article state');
  });
  await check('keyboard focus stays in the reader and includes the directory summary', async () => {
    await page.locator('#readerBack').focus();
    await page.keyboard.press('Shift+Tab');
    assert(await page.evaluate(() => document.activeElement.id) === 'bookNext', 'Reverse focus escaped the reader');
    await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement.id) === 'readerBack', 'Forward focus escaped the reader');
    await page.locator('#readerToc summary').focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('#readerToc').evaluate(node => node.open), 'Keyboard cannot expand directory');
  });
  await check('320px viewport fits all controls', async () => {
    await page.setViewportSize({ width: 320, height: 740 });
    const state = await page.locator('#reader').evaluate(node => ({ width: node.clientWidth, scroll: node.scrollWidth }));
    assert(state.scroll <= state.width, 'Overflow at 320px');
    for (const id of ['readerCopy', 'readerTocButton', 'themeNight', 'themePaper']) {
      const box = await page.locator(`#${id}`).boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= 320, `${id} extends outside viewport`);
    }
  });
  await check('a short poem hides empty chapter navigation and preserves its verse', async () => {
    const slug = await page.evaluate(() => window.MORIATY_ARTICLES.find(item => item.title === '夏夜同游').slug);
    await page.goto(`${base}#${slug}`);
    await page.reload();
    assert(await page.locator('#readerToc').isHidden() && await page.locator('#readerTocButton').isHidden(), 'Empty directory shown');
    assert((await page.locator('#readerContent').innerText()).includes('忙趁杜康迭意兴'), 'Verse removed');
  });

  // Exercise revision metadata and ambiguous headings using an isolated catalog fixture.
  const template = await page.evaluate(() => window.MORIATY_ARTICLES[0]);
  const fixture = { ...template, id: 'aa0000000001', slug: 'book-aa0000000001', title: '测试文章', displayTitle: '测试文章',
    publishedAt: '2026-03-15', updatedAt: '2026-10-03', year: '2026', tags: [],
    markdown: '# 测试文章\n\n## 同名章节\n\n第一段。\n\n## 同名章节\n\n第二段。\n\n> # 引文标题\n\n~~~\n# 代码中的标题\n~~~' };
  await page.route('**/data/articles.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.MORIATY_ARTICLES = ${JSON.stringify([fixture])};` }));
  try {
    await page.goto(`${base}#${fixture.slug}`);
    await page.reload();
    await check('publication and revision use explicit semantic dates', async () => {
      const dates = await page.locator('#readerMeta time').evaluateAll(nodes => nodes.map(node => node.dateTime));
      assert(JSON.stringify(dates) === JSON.stringify(['2026-03-15', '2026-10-03']), 'Date pair is incorrect');
    });
    await check('duplicate chapter names have distinct targets; quotations and code are excluded', async () => {
      const controls = await page.locator('#readerTocList button').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-controls')));
      assert(controls.length === 2 && new Set(controls).size === 2, 'Ambiguous chapter targets or non-chapter entries');
      assert((await page.locator('#readerContent').innerText()).includes('引文标题'), 'Quoted heading was removed');
      assert((await page.locator('#readerContent pre').innerText()).includes('# 代码中的标题'), 'Code was altered');
    });
    await check('no unrelated recommendations are invented', async () => {
      assert(await page.locator('#readerRelated').isHidden(), 'Recommendations should be empty');
    });
    fixture.markdown = '# 不同的开篇标题\n\n真实正文。';
    await page.reload();
    await check('a nonmatching leading heading remains part of the article', async () => {
      assert(await page.locator('#readerContent').getByRole('heading', { name: '不同的开篇标题' }).count() === 1, 'Nonduplicate heading was removed');
    });
  } finally {
    await page.unroute('**/data/articles.js');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}#book-a721704521f4`);
    await page.reload();
    await page.locator('#themePaper').click();
  }
  return { passed: results.filter(result => result.passed).length, failed: results.filter(result => !result.passed).length, results };
}
