(function () {
  'use strict';

  function create({ reader, articles, openBook }) {
    const find = id => reader.querySelector(`#${id}`);
    const content = find('readerContent');
    const meta = find('readerMeta');
    const toc = find('readerToc');
    const tocList = find('readerTocList');
    const tocButton = find('readerTocButton');
    const copyButton = find('readerCopy');
    const copyStatus = find('readerCopyStatus');
    const manualCopy = find('readerManualCopy');
    const linkInput = find('readerLink');
    const related = find('readerRelated');
    const relatedList = find('readerRelatedList');
    const narrow = window.matchMedia('(max-width: 759px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = null;
    let revision = 0;

    const element = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };

    function scrollTo(target) {
      const toolbar = reader.querySelector('.reader__top');
      target.style.scrollMarginTop = `${Math.ceil(toolbar.getBoundingClientRect().height) + 24}px`;
      target.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      target.focus({ preventScroll: true });
    }

    function renderMeta(article) {
      const pieces = [];
      for (const [key, label] of [['publishedAt', '发布'], ['updatedAt', '修订']]) {
        if (!article[key]) continue;
        const item = element('span', 'reader-book__date', `${label} `);
        const time = element('time', '', article[key]);
        time.dateTime = article[key];
        item.append(time);
        pieces.push(item);
      }
      if (!article.publishedAt) pieces.unshift(element('span', '', '发布日期未记录'));
      pieces.push(element('span', '', `${article.wordCount.toLocaleString('en-US')} 字`));
      pieces.push(element('span', '', `${article.readingTime} 分钟阅读`));
      meta.replaceChildren(...pieces);
    }

    function renderDirectory(article) {
      const first = content.firstElementChild;
      const normalize = value => String(value || '').normalize('NFKC').replace(/\s+/g, '');
      if (first && /^H[1-6]$/.test(first.tagName) &&
          [article.title, article.displayTitle].some(title => normalize(title) === normalize(first.textContent))) {
        first.remove();
      }
      const headings = [...content.querySelectorAll('h2, h3, h4, h5, h6')]
        .filter(heading => !heading.closest('blockquote') && heading.textContent.trim());
      toc.hidden = tocButton.hidden = headings.length === 0;
      toc.open = !narrow.matches;
      find('readerTocCount').textContent = `${headings.length} 节`;
      const baseLevel = Math.min(...headings.map(heading => Number(heading.tagName.slice(1))));
      tocList.replaceChildren(...headings.map((heading, index) => {
        heading.id = `${article.slug}-section-${index + 1}`;
        heading.tabIndex = -1;
        const item = element('li');
        const button = element('button', 'reader-toc__link', heading.textContent);
        button.type = 'button';
        button.setAttribute('aria-controls', heading.id);
        item.style.setProperty('--chapter-depth', Math.min(3, Number(heading.tagName.slice(1)) - baseLevel));
        button.addEventListener('click', () => {
          if (narrow.matches) toc.open = false;
          scrollTo(heading);
        });
        item.append(button);
        return item;
      }));
    }

    function renderRelated(article) {
      const recommendations = articles
        .filter(candidate => candidate.id !== article.id)
        .map(candidate => ({
          article: candidate,
          sharedTags: [...new Set(candidate.tags || [])].filter(tag => article.tags.includes(tag))
        }))
        .map(item => ({ ...item, score: item.sharedTags.length * 2 + (item.article.shelf === article.shelf ? 3 : 0) }))
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score || a.article.displayTitle.localeCompare(b.article.displayTitle, 'zh-CN') || a.article.id.localeCompare(b.article.id))
        .slice(0, 3);
      related.hidden = recommendations.length === 0;
      relatedList.replaceChildren(...recommendations.map(({ article: candidate, sharedTags }) => {
        const item = element('li');
        const link = element('a', 'reader-related__link');
        link.href = `#${candidate.slug}`;
        link.append(element('strong', '', candidate.displayTitle));
        const reason = sharedTags.length ? sharedTags.join(' · ') : '同一书架';
        link.append(element('span', '', `${reason} · ${candidate.readingTime} 分钟阅读`));
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          openBook(candidate, null);
        });
        item.append(link);
        return item;
      }));
    }

    tocButton.addEventListener('click', () => {
      toc.open = true;
      scrollTo(toc.querySelector('summary'));
    });

    copyButton.addEventListener('click', async () => {
      if (!current) return;
      const requestRevision = revision;
      const url = new URL(window.location.href);
      url.hash = current.slug;
      // Query strings are not needed to identify an article.
      url.search = '';
      try {
        if (!navigator.clipboard || !window.isSecureContext) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(url.href);
        if (requestRevision !== revision) return;
        copyButton.textContent = '已复制';
        copyStatus.textContent = '文章链接已复制。';
        manualCopy.hidden = true;
      } catch (_) {
        if (requestRevision !== revision) return;
        copyButton.textContent = '复制链接';
        copyStatus.textContent = '无法自动复制，请手动复制下方链接。';
        manualCopy.hidden = false;
        linkInput.value = url.href;
        linkInput.focus();
        linkInput.select();
      }
    });

    return {
      update(article) {
        current = article;
        revision++;
        copyButton.textContent = '复制链接';
        copyStatus.textContent = '';
        manualCopy.hidden = true;
        linkInput.value = '';
        renderMeta(article);
        renderDirectory(article);
        renderRelated(article);
      },
      close() {
        current = null;
        revision++;
      }
    };
  }

  window.MoriatyReader = { create };
}());
