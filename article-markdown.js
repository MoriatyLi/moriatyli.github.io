(function (root) {
  'use strict';

  const escape = text => String(text || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const normalize = text => String(text || '').normalize('NFKC').replace(/\s+/g, '');

  function prepare(article) {
    const lines = String(article.markdown || '').replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
    const metadata = [];
    let start = lines.findIndex(line => line.trim());
    if (start < 0) return { markdown: '', metadata };
    const title = lines[start].trim().replace(/^#\s+/, '').replace(/\s+#+$/, '');
    if ([article.title, article.displayTitle].some(value => normalize(value) === normalize(title))) {
      lines[start++] = '';
    } else if (/^#\s+/.test(lines[start])) {
      // An unrelated opening heading belongs to the body.
      start = -1;
    }
    if (start >= 0) {
      for (let index = start; index < lines.length; index++) {
        if (!lines[index].trim()) continue;
        const match = lines[index].trim().match(/^(作品状态|作者|类别|发布日期|修订日期|更新日期)\s*[:：]\s*(.*)$/);
        if (!match) break;
        if (!/日期$/.test(match[1])) metadata.push([match[1], match[2]]);
        lines[index] = '';
      }
    }

    let fence = '';
    const poetry = article.type === 'POETRY' || article.sourceFiles?.includes('公子风雅录.md');
    const anthology = article.sourceFiles?.includes('公子风雅录.md');
    const output = lines.map((line, index) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1][0];
        else if (marker[1][0] === fence) fence = '';
        return line;
      }
      if (fence) return line;
      // Exported Chinese paragraphs use leading spaces as indentation, not code.
      if (/^\s{4,}[\p{Script=Han}“‘（《]/u.test(line)) line = line.trimStart();
      const isolated = !lines[index - 1]?.trim() && !lines[index + 1]?.trim();
      const text = line.trim();
      if (anthology && isolated && /^(?:诗词篇|散文篇|20\d{2})$/.test(text)) return `## ${text}`;
      const nextText = lines.slice(index + 1).find(value => value.trim())?.trim() || '';
      if (anthology && isolated && text.length >= 2 && text.length <= 22 &&
          /^[\p{Script=Han}·\d]+$/u.test(text) && nextText.length <= 42 && /[，。！？；]$/.test(nextText)) {
        return `### ${text}`;
      }
      if (isolated && text.length <= 48 && !/[。！？；]$/.test(text) &&
          /^(?:[一二三四五六七八九十百]+[、．]|[（(][一二三四五六七八九十]+[）)])\S/.test(text)) {
        return `${/^[（(]/.test(text) ? '###' : '##'} ${text}`;
      }
      if (isolated && /^\*\*[^*]{1,40}\*\*$/.test(text) && !/[。！？；]\*\*$/.test(text)) {
        return `### ${text.slice(2, -2)}`;
      }
      // Numeric dates (9.30, 2024.11) must not become list markers.
      line = line.replace(/^(\s*)(\d{1,3})([.)、])(?=[^\d\s])/, '$1$2. ');
      if (poetry && text && !text.startsWith('#')) line += '  ';
      return line;
    });
    // Compact consecutive short verse paragraphs into a stanza without merging titles.
    if (poetry) {
      for (let index = 1; index < output.length - 1; index++) {
        if (!output[index].trim() &&
            output[index - 1].trim().length <= 42 && output[index + 1].trim().length <= 42 &&
            /[，。！？；]$/.test(output[index - 1].trim()) && /[，。！？；]$/.test(output[index + 1].trim())) {
          output[index] = null;
        }
      }
    }
    // This exported comparison table lost its empty category cells on continuation rows.
    // Scope the repair to the known source; incomplete tables elsewhere keep their meaning.
    if (article.sourceFiles?.includes('在人性与性别标签之间自适应.md')) {
      const tableStart = output.findIndex(line => /^\|\s*\|\s*\|\s*\|$/.test(line || ''));
      if (tableStart >= 0 && /^\|\s*\|\s*男性\s*\|\s*女性\s*\|$/.test(output[tableStart + 2] || '')) {
        output[tableStart] = output[tableStart + 2];
        output[tableStart + 2] = null;
        for (let index = tableStart + 3; index < output.length && /^\|/.test(output[index] || ''); index++) {
          if (output[index].split('|').length === 4) output[index] = output[index].replace(/^\|/, '|  |');
        }
      }
    }
    return { markdown: output.filter(line => line !== null).join('\n'), metadata, poetry };
  }

  function math(tex, display) {
    try {
      const html = root.katex.renderToString(tex.trim(), {
        displayMode: display, throwOnError: true, strict: false,
        trust: false, output: 'htmlAndMathml', maxExpand: 1000
      });
      return display ? `<div class="math-block" tabindex="0" aria-label="数学公式">${html}</div>\n` : html;
    } catch (error) {
      return `<${display ? 'pre' : 'code'} class="math-error" title="公式无法排版，保留原式">${escape(tex)}</${display ? 'pre' : 'code'}>`;
    }
  }

  const parser = new root.marked.Marked({ gfm: true, breaks: false });
  parser.use({
    extensions: [
      {
        name: 'mathBlock', level: 'block',
        start: source => source.match(/(?:^|\n) {0,3}(?:\\\[|\$\$)/)?.index,
        tokenizer(source) {
          const match = /^(?: {0,3}\\\[([\s\S]*?)\\\]| {0,3}\$\$([\s\S]*?)\$\$)(?:\n|$)/.exec(source);
          if (match) return { type: 'mathBlock', raw: match[0], tex: match[1] ?? match[2] };
        },
        renderer: token => math(token.tex, true)
      },
      {
        name: 'mathInline', level: 'inline',
        start: source => { const index = source.search(/\\\(|\$(?!\s)/); return index >= 0 ? index : undefined; },
        tokenizer(source) {
          const match = /^(?:\\\(([\s\S]*?)\\\)|\$(?!\s)([^$\n]*?\S)\$(?!\d))/.exec(source);
          if (match) return { type: 'mathInline', raw: match[0], tex: match[1] ?? match[2] };
        },
        renderer: token => math(token.tex, false)
      }
    ],
    renderer: {
      html(token) { return escape(token.text); },
      heading(token) {
        const depth = Math.max(2, token.depth);
        return `<h${depth}>${this.parser.parseInline(token.tokens)}</h${depth}>\n`;
      },
      table(token) {
        let html = root.marked.Renderer.prototype.table.call(this, token);
        if (token.header.every(cell => !cell.text.trim())) html = html.replace(/<thead>[\s\S]*?<\/thead>\n?/, '');
        const single = token.header.length === 1;
        return `<div class="table-wrap${single ? ' table-wrap--single' : ''}" tabindex="0" role="region" aria-label="${single ? '表格' : '可横向滚动的表格'}">${html}</div>\n`;
      },
      listitem(token) {
        const html = root.marked.Renderer.prototype.listitem.call(this, token);
        const number = token.raw.match(/^\s*(\d+)[.)]\s+/)?.[1];
        return number ? html.replace('<li>', `<li value="${Number(number)}">`) : html;
      },
      link(token) {
        const label = this.parser.parseInline(token.tokens);
        const href = String(token.href || '').trim();
        try {
          const url = new URL(href, 'https://moriatyli.github.io/');
          if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return label;
          const external = /^https?:/i.test(href);
          return `<a href="${escape(href)}"${token.title ? ` title="${escape(token.title)}"` : ''}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
        } catch (_) { return label; }
      },
      image(token) {
        const source = String(token.href || '').trim();
        const embedded = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(source);
        const local = /^(?:\/?assets\/|\/?raw\/|\/?Ariticle_written\/)/.test(source) && !source.split('/').includes('..');
        if (embedded || local || /^https:\/\//i.test(source)) {
          return `<img src="${escape(source)}" alt="${escape(token.text)}" loading="lazy" decoding="async">`;
        }
        return '<span class="image-missing" role="note">原文图片资源缺失</span>';
      }
    }
  });

  function render(article) {
    const prepared = prepare(article);
    const metadata = prepared.metadata.length ? `<dl class="article-metadata">${prepared.metadata.map(([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>\n` : '';
    return metadata + parser.parse(prepared.markdown, { breaks: Boolean(prepared.poetry) });
  }

  root.MoriatyMarkdown = { render, prepare };
}(typeof window === 'object' ? window : globalThis));
