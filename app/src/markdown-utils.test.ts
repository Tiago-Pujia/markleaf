import { describe, expect, it } from 'vitest';
import {
  computeStats,
  extractHeadings,
  renderMarkdownToHtml,
  safeSetHTML,
  toggleTaskAtIndex,
  writePlainTextClipboard,
} from './markdown-utils';
import { ReaderView } from './reader-view';
import { WELCOME_MARKDOWN } from './welcome';

describe('extractHeadings', () => {
  it('extracts H1-H4 headings, deduplicates slugs, and ignores fenced code blocks', () => {
    const md = [
      '# Título Principal',
      '```bash',
      '# Comentario dentro de código',
      '```',
      '## Sección',
      '### Subsección',
      '## Sección',
      '##### Demasiado profundo',
    ].join('\n');

    const headings = extractHeadings(md);
    expect(headings).toEqual([
      { level: 1, text: 'Título Principal', slug: 'título-principal', line: 1 },
      { level: 2, text: 'Sección', slug: 'sección', line: 5 },
      { level: 3, text: 'Subsección', slug: 'subsección', line: 6 },
      { level: 2, text: 'Sección', slug: 'sección-1', line: 7 },
    ]);
  });
});

describe('computeStats', () => {
  it('counts words, chars, and estimated reading time accurately', () => {
    expect(computeStats('')).toEqual({ words: 0, chars: 0, readingMinutes: 0 });

    const stats = computeStats('# Hola\n\nEsto tiene **cinco** palabras.');
    expect(stats.words).toBe(5);
    expect(stats.readingMinutes).toBe(1);
    expect(stats.chars).toBeGreaterThan(20);
  });
});

describe('toggleTaskAtIndex', () => {
  it('toggles only the target task outside code fences', () => {
    const md = [
      '```md',
      '- [ ] Ignorar en código',
      '```',
      '- [ ] Primera tarea',
      '- [x] Segunda tarea',
    ].join('\n');

    const toggled = toggleTaskAtIndex(md, 0, true);
    expect(toggled).toContain('- [ ] Ignorar en código');
    expect(toggled).toContain('- [x] Primera tarea');
    expect(toggled).toContain('- [x] Segunda tarea');

    const untoggled = toggleTaskAtIndex(toggled, 1, false);
    expect(untoggled).toContain('- [ ] Segunda tarea');
  });
});

describe('renderMarkdownToHtml & safeSetHTML', () => {
  it('renders GitHub alerts, tables, task lists, and syntax-highlighted code', () => {
    const md = [
      '> [!NOTE]',
      '> Información importante.',
      '',
      '| A | B |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '- [x] Hecho',
      '',
      '```js',
      'const x = 42;',
      '```',
    ].join('\n');

    const html = renderMarkdownToHtml(md);
    expect(html).toContain('markdown-alert-note');
    expect(html).toContain('Información importante.');
    expect(html).toContain('<table>');
    expect(html).toContain('task-list-item-checkbox');
    expect(html).toContain('language-js');

    const escapedAlert = renderMarkdownToHtml('> \\[!TIP] Consejo rápido.');
    expect(escapedAlert).toContain('markdown-alert-tip');
    expect(escapedAlert).toContain('Consejo rápido.');
  });

  it('strips dangerous scripts, event handlers, and javascript: links', async () => {
    const dirtyMd = 'Hola <script>alert(1)</script> <img src="x" onerror="alert(2)"> ![bad](javascript:alert(4)) [link](javascript:alert(3))';
    const html = renderMarkdownToHtml(dirtyMd);
    const host = document.createElement('div');
    await safeSetHTML(host, html);

    expect(host.querySelector('script')).toBeNull();
    expect(host.innerHTML).not.toContain('onerror');
    const imgs = host.querySelectorAll('img');
    expect(imgs[1]?.getAttribute('src')).toBeNull();
    const link = host.querySelector('a');
    expect(link?.getAttribute('href')).toBe('#');
  });

  it('renders Markdown images and includes an image example in WELCOME_MARKDOWN', async () => {
    const html = renderMarkdownToHtml('![Logo de Markleaf](/icon.svg)');
    const host = document.createElement('div');
    await safeSetHTML(host, html);

    const img = host.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/icon.svg');
    expect(img?.getAttribute('alt')).toBe('Logo de Markleaf');

    expect(WELCOME_MARKDOWN).toContain('![Logo de Markleaf](/icon.svg)');
    const welcomeHost = document.createElement('div');
    await safeSetHTML(welcomeHost, renderMarkdownToHtml(WELCOME_MARKDOWN));
    expect(welcomeHost.querySelector('#atajos-de-teclado')).not.toBeNull();
    expect(welcomeHost.querySelectorAll('.footnotes ol > li')).toHaveLength(2);
    expect(welcomeHost.querySelectorAll('details')).toHaveLength(1);
    expect(welcomeHost.querySelector('mark')?.textContent).toBe('texto resaltado');
  });

  it('renders GitHub footnotes, common :emoji: shortcodes, details, and relative links', async () => {
    const md = [
      'Texto con nota[^nota] y segunda[^1] :rocket: y `:rocket:` literal.',
      '',
      '[Guía](docs/guia.md#inicio)',
      '',
      '<details><summary>Detalles</summary>',
      '',
      'Contenido oculto',
      '',
      '</details>',
      '',
      '[^1]: Segunda referencia.',
      '[^nota]: Primera con **énfasis**.',
      '[^sin-uso]: No debería mostrarse.',
    ].join('\n');

    const html = renderMarkdownToHtml(md);
    const host = document.createElement('div');
    await safeSetHTML(host, html);

    const refs = host.querySelectorAll('a.footnote-ref');
    expect(refs).toHaveLength(2);
    expect(refs[0].textContent).toBe('1');
    expect(refs[0].getAttribute('href')).toBe('#fn-1');
    expect(refs[1].textContent).toBe('2');
    expect(refs[1].getAttribute('href')).toBe('#fn-2');

    const footnoteItems = host.querySelectorAll('.footnotes ol > li');
    expect(footnoteItems).toHaveLength(2);
    expect(footnoteItems[0].textContent).toContain('Primera con énfasis.');
    expect(footnoteItems[1].textContent).toContain('Segunda referencia.');
    expect(host.textContent).not.toContain('No debería mostrarse.');

    expect(host.textContent).toContain('🚀');
    expect(host.querySelector('code')?.textContent).toBe(':rocket:');
    expect(host.querySelector('a[href="docs/guia.md#inicio"]')?.textContent).toBe('Guía');
    expect(host.querySelector('details > summary')?.textContent).toBe('Detalles');
  });
});

describe('plain-text copy', () => {
  it('writePlainTextClipboard clears previous clipboard data and sets only text/plain', () => {
    const store = new Map<string, string>([['text/html', '<b>styled</b>']]);
    const clipboardData = {
      clearData: () => store.clear(),
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? '',
    };
    const event = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, 'clipboardData', { value: clipboardData });

    const handled = writePlainTextClipboard(event, 'solo texto');
    expect(handled).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(store.get('text/plain')).toBe('solo texto');
    expect(store.has('text/html')).toBe(false);
  });

  it('ReaderView copies selected rich HTML as plain text only', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const view = new ReaderView({
      container,
      onMarkdownChange: () => {},
    });

    await view.render('# Título\n\nTexto con **negrita** y [enlace](https://example.com).');

    const paragraph = container.querySelector('p')!;
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    const store = new Map<string, string>([['text/html', '<b>preexisting</b>']]);
    const clipboardData = {
      clearData: () => store.clear(),
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? '',
    };
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(copyEvent, 'clipboardData', { value: clipboardData });

    paragraph.dispatchEvent(copyEvent);

    expect(copyEvent.defaultPrevented).toBe(true);
    expect(store.get('text/plain')).toBe('Texto con negrita y enlace.');
    expect(store.has('text/html')).toBe(false);

    selection.removeAllRanges();
    view.destroy();
    container.remove();
  });
});
