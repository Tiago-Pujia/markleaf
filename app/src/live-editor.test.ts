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
});
