import { describe, expect, it, vi } from 'vitest';
import { LiveEditor } from './live-editor';

describe('LiveEditor navigation', () => {
  it('scrolls to matching headings from outline slugs, indices, and internal #anchor links', async () => {
    const container = document.createElement('div');
    const scrollToSpy = vi.fn();
    Object.defineProperty(container, 'scrollTo', {
      value: scrollToSpy,
      configurable: true,
      writable: true,
    });

    const md = [
      '# Bienvenido :sparkles:',
      '',
      'Saltar a [Atajos](#atajos-de-teclado).',
      '',
      '### Enlaces, navegación y notas',
      '',
      '## Atajos de teclado',
    ].join('\n');

    const editor = new LiveEditor({
      container,
      initialMarkdown: md,
      onChange: () => {},
    });

    await editor.scrollToSlug('enlaces-navegación-y-notas', 1);
    expect(scrollToSpy).toHaveBeenCalledTimes(1);

    // Heading with unexpanded :sparkles: shortcode falls back cleanly via index
    await editor.scrollToSlug('bienvenido', 0);
    expect(scrollToSpy).toHaveBeenCalledTimes(2);

    // Internal #anchor link click inside Editor mode scrolls to target heading
    const anchor = container.querySelector<HTMLAnchorElement>('a[href="#atajos-de-teclado"]');
    expect(anchor).not.toBeNull();
    anchor!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    // scrollToSlug is async; await microtask/readyPromise flush
    await new Promise((r) => setTimeout(r, 0));
    expect(scrollToSpy).toHaveBeenCalledTimes(3);

    await editor.destroy();
  });

  it('copies and cuts formatted content as plain text without HTML styles', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const editor = new LiveEditor({
      container,
      initialMarkdown: 'Hola **mundo** *cruel*.',
      onChange: () => {},
    });

    await editor.focus();

    const prose = container.querySelector<HTMLElement>('.ProseMirror')!;
    const p = prose.querySelector('p')!;
    const range = document.createRange();
    range.selectNodeContents(p);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((r) => setTimeout(r, 20));

    const copyStore = new Map<string, string>([['text/html', '<b>stale</b>']]);
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(copyEvent, 'clipboardData', {
      value: {
        clearData: () => copyStore.clear(),
        setData: (type: string, value: string) => copyStore.set(type, value),
      },
    });

    prose.dispatchEvent(copyEvent);
    expect(copyEvent.defaultPrevented).toBe(true);
    expect(copyStore.get('text/plain')).toBe('Hola mundo cruel.');
    expect(copyStore.has('text/html')).toBe(false);

    const cutStore = new Map<string, string>([['text/html', '<b>stale</b>']]);
    const cutEvent = new Event('cut', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(cutEvent, 'clipboardData', {
      value: {
        clearData: () => cutStore.clear(),
        setData: (type: string, value: string) => cutStore.set(type, value),
      },
    });

    prose.dispatchEvent(cutEvent);
    expect(cutEvent.defaultPrevented).toBe(true);
    expect(cutStore.get('text/plain')).toBe('Hola mundo cruel.');
    expect(cutStore.has('text/html')).toBe(false);
    expect(await editor.getMarkdown()).toBe('');

    selection.removeAllRanges();
    await editor.destroy();
    container.remove();
  });

  it('flushes synchronous edits, suppresses stale debounce across setMarkdown, and accepts immediate post-reset edits', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const changes: string[] = [];
    const dirtyHints: boolean[] = [];

    const editor = new LiveEditor({
      container,
      initialMarkdown: '',
      onChange: (next) => changes.push(next),
      onDirtyHint: (dirty) => dirtyHints.push(dirty),
    });

    await editor.insertImage('foto.png', 'Foto');
    expect(dirtyHints).toContain(true);

    // Immediate synchronous read before debounce timer expires captures the edit
    expect(editor.getMarkdownSync()).toContain('![Foto](foto.png)');

    // Switching document immediately must not leak stale pre-switch onChange callbacks
    const countBeforeSwitch = changes.length;
    await editor.setMarkdown('# Documento 2');
    await new Promise((r) => setTimeout(r, 120));
    expect(changes.slice(countBeforeSwitch)).toEqual([]);

    // User edit immediately after setMarkdown must still notify onChange cleanly
    await editor.insertImage('nueva.png', 'Nueva');
    await new Promise((r) => setTimeout(r, 100));
    expect(changes[changes.length - 1]).toContain('![Nueva](nueva.png)');

    // Reverting back to '# Documento 2' must not be skipped after an edit
    await editor.setMarkdown('# Documento 2');
    expect(await editor.getMarkdown()).toBe('# Documento 2');

    await editor.destroy();
    container.remove();
  });
});
