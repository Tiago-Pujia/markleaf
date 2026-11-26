import { renderMarkdownToHtml, safeSetHTML, toggleTaskAtIndex } from './markdown-utils';
import { openExternalUrl } from './tauri-bridge';

export interface ReaderViewOptions {
  container: HTMLElement;
  onMarkdownChange: (nextMarkdown: string) => void;
}

export class ReaderView {
  private readonly container: HTMLElement;
  private readonly article: HTMLElement;
  private readonly onMarkdownChange: (nextMarkdown: string) => void;
  private currentMarkdown = '';
  private renderToken = 0;

  constructor(options: ReaderViewOptions) {
    this.container = options.container;
    this.onMarkdownChange = options.onMarkdownChange;
    this.article = document.createElement('article');
    this.article.className = 'markdown-body doc-surface';
    this.container.replaceChildren(this.article);

    this.article.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const link = target.closest('a');
      if (link) {
        const href = link.getAttribute('href') ?? '';
        if (href.startsWith('#')) {
          event.preventDefault();
          this.scrollToSlug(href.slice(1));
          return;
        }
        if (/^https?:|^mailto:/i.test(href)) {
          event.preventDefault();
          void openExternalUrl(href);
        }
      }
    });

    this.article.addEventListener('change', (event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target || !target.matches('input.task-list-item-checkbox')) return;
      const checkboxes = Array.from(
        this.article.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox'),
      );
      const index = checkboxes.indexOf(target);
      if (index === -1) return;

      const updated = toggleTaskAtIndex(this.currentMarkdown, index, target.checked);
      if (updated !== this.currentMarkdown) {
        this.currentMarkdown = updated;
        this.onMarkdownChange(updated);
      }
    });
  }

  async render(markdown: string): Promise<void> {
    this.currentMarkdown = markdown;
    const token = ++this.renderToken;
    const html = renderMarkdownToHtml(markdown);
    await safeSetHTML(this.article, html);
    if (token !== this.renderToken) return;

    this.enhanceCodeBlocks();
  }

  scrollToSlug(slug: string): void {
    const heading = this.article.querySelector<HTMLElement>(`#${CSS.escape(slug)}`);
    heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private enhanceCodeBlocks(): void {
    const headers = this.article.querySelectorAll<HTMLElement>('.code-block-header');
    for (const header of headers) {
      if (header.querySelector('.code-copy-btn')) continue;
      const wrap = header.closest('.code-block-wrap');
      const codeEl = wrap?.querySelector('pre > code');
      if (!codeEl) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy-btn';
      btn.textContent = 'Copiar';
      btn.setAttribute('aria-label', 'Copiar bloque de código');

      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent ?? '');
          btn.textContent = 'Copiado';
          window.setTimeout(() => {
            btn.textContent = 'Copiar';
          }, 1500);
        } catch {
          btn.textContent = 'Error';
        }
      });

      header.append(btn);
    }
  }
}
