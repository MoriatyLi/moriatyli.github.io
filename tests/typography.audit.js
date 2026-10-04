async (page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:4173/#library');
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  const report = [];
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const records = await page.evaluate(async ({ width }) => {
      const ids = window.MORIATY_ARTICLES.map(article => ({ id: article.id, title: article.displayTitle }));
      const results = [];
      if (document.getElementById('reader').classList.contains('is-open')) document.getElementById('readerBack').click();
      const indexButton = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'INDEX');
      for (const article of ids) {
        indexButton.click();
        const result = [...document.querySelectorAll('#indexResults .result-item')].find(item => item.querySelector('.result-item__title').textContent === article.title);
        if (!result) throw new Error(`Cannot open ${article.title}`);
        result.click();
        await new Promise(resolve => requestAnimationFrame(resolve));
        const content = document.getElementById('readerContent');
        const reader = document.getElementById('reader');
        const tables = [...content.querySelectorAll('table')];
        const headings = [...content.querySelectorAll('h2,h3,h4,h5,h6')];
        const rawText = content.innerText;
        const themes = [];
        for (const theme of ['themeNight', 'themePaper']) {
          document.getElementById(theme).click();
          themes.push({ theme, overflow: reader.scrollWidth - reader.clientWidth, textColor: getComputedStyle(content).color });
        }
        results.push({ ...article, width, headings: headings.length,
          directory: document.querySelectorAll('#readerTocList button').length,
          formulaSourceVisible: /\\\(|\\\[|\\frac\{|\\begin\{/.test(rawText),
          formulaErrors: content.querySelectorAll('.katex-error, .math-error').length,
          formulas: content.querySelectorAll('.katex').length,
          rawMetadata: /(?:作品状态|发布日期|类别)[:：]/.test(rawText.slice(0,400)),
          missingImages: content.querySelectorAll('.image-unavailable, .image-missing').length,
          brokenImages: [...content.querySelectorAll('img')].filter(image => image.complete && !image.naturalWidth).length,
          images: content.querySelectorAll('img').length,
          paragraphs: content.querySelectorAll('p').length,
          lists: content.querySelectorAll('ol,ul').length,
          tables: tables.length,
          tableWidths: tables.map(table => ({ width: table.scrollWidth, container: table.parentElement.clientWidth, scrollable: getComputedStyle(table.parentElement).overflowX })),
          duplicateTitle: headings.some(heading => heading.textContent.replace(/\s/g,'') === article.title.replace(/\s/g,'')),
          themes
        });
        document.getElementById('readerBack').click();
      }
      return results;
    }, { width: viewport.width });
    report.push(...records);
  }
  const result = { articles: report.length / 2, checks: report.length * 2, overflow: report.filter(record => record.themes.some(theme => theme.overflow > 1)).map(record => ({id:record.id,title:record.title,width:record.width})), rawFormulas: report.filter(record => record.formulaSourceVisible).map(record => record.id), report };
  return { articles: result.articles, checks: result.checks, overflow: result.overflow, rawFormulas: result.rawFormulas,
    formulaErrors: report.filter(record => record.formulaErrors).map(record => ({id:record.id,count:record.formulaErrors})),
    rawMetadata: report.filter(record => record.rawMetadata).length,
    missingImages: report.filter(record => record.width===390).reduce((sum,record)=>sum+record.missingImages,0),
    imageFailures: report.filter(record=>record.brokenImages).length,
    duplicateTitles: report.filter(record=>record.duplicateTitle).length,
    mismatchedDirectories: report.filter(record=>record.headings!==record.directory).length,
    report
  };
}
