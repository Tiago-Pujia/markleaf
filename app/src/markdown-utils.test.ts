import { describe, expect, it } from 'vitest';
import {
  computeStats,
  extractHeadings,
  renderMarkdownToHtml,
  safeSetHTML,
  toggleTaskAtIndex,
} from './markdown-utils';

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
    const dirtyMd = 'Hola <script>alert(1)</script> <img src="x" onerror="alert(2)"> [link](javascript:alert(3))';
    const html = renderMarkdownToHtml(dirtyMd);
    const host = document.createElement('div');
    await safeSetHTML(host, html);

    expect(host.querySelector('script')).toBeNull();
    expect(host.innerHTML).not.toContain('onerror');
    const link = host.querySelector('a');
    expect(link?.getAttribute('href')).toBe('#');
  });
});
