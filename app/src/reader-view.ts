import {
  getCachedLocalImageUrl,
  isRemoteOrInlineUrl,
  isSafeImageSrc,
  resolveLocalImageUrl,
} from './image-utils';
import {
  renderMarkdownToHtml,
  safeSetHTML,
  scrollContainerToElement,
  splitLinkAndHash,
  toggleTaskAtIndex,
  writePlainTextClipboard,
} from './markdown-utils';
import { openExternalUrl } from './tauri-bridge';

export interface ReaderViewOptions {
  container: HTMLElement;
  onMarkdownChange: (nextMarkdown: string) => void;
  onOpenLocalLink?: (targetPath: string, hash: string | null, basePath: string | null) => void;
}

export class ReaderView {
  private readonly container: HTMLElement;
  private readonly article: HTMLElement;
  private readonly onMarkdownChange: (nextMarkdown: string) => void;
  private currentMarkdown = '';
  private currentBasePath: string | null = null;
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
          return;
        }
        event.preventDefault();
        const { path, hash } = splitLinkAndHash(href);
        if (path) {
          options.onOpenLocalLink?.(path, hash, this.currentBasePath);
        } else if (hash) {
          this.scrollToSlug(hash);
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

    this.article.addEventListener('copy', this.handleCopy);
    document.addEventListener('copy', this.handleDocumentCopy);
  }

  private readonly handleCopy = (event: ClipboardEvent): void => {
    if (event.defaultPrevented || this.container.hidden) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const anchor = selection.anchorNode;
    if (!anchor || !this.article.contains(anchor)) return;
    writePlainTextClipboard(event, selection.toString());
  };

  private readonly handleDocumentCopy = (event: ClipboardEvent): void => {
    if (!this.article.isConnected) return;
    this.handleCopy(event);
  };

  destroy(): void {
    this.article.removeEventListener('copy', this.handleCopy);
    document.removeEventListener('copy', this.handleDocumentCopy);
  }

  async render(markdown: string, basePath: string | null = null): Promise<void> {
    this.currentMarkdown = markdown;
    this.currentBasePath = basePath;
    const token = ++this.renderToken;
    const html = renderMarkdownToHtml(markdown);
    const preImageSources = this.extractPreSanitizeImageSources(html);
    await safeSetHTML(this.article, html);
    if (token !== this.renderToken) return;

    this.enhanceCodeBlocks();
    await this.resolveImages(token, preImageSources);
  }

  private extractPreSanitizeImageSources(html: string): (string | null)[] {
    if (!/<img\b/i.test(html)) return [];
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('img')).map((img) => img.getAttribute('src'));
  }

  private async resolveImages(token: number, preSources: (string | null)[]): Promise<void> {
    const imgs = Array.from(this.article.querySelectorAll<HTMLImageElement>('img'));
    if (imgs.length === 0) return;

    const tasks = imgs.map(async (img, index) => {
      let rawSrc = img.getAttribute('src');
      if (!rawSrc && preSources.length === imgs.length) {
        const pre = preSources[index];
        if (pre && isSafeImageSrc(pre) && !isRemoteOrInlineUrl(pre) && /^(file:|([a-z]:[\\/]))/i.test(pre)) {
          rawSrc = pre;
        }
      }
      if (!rawSrc || isRemoteOrInlineUrl(rawSrc) || !isSafeImageSrc(rawSrc)) {
        return;
      }

      const cached = getCachedLocalImageUrl(rawSrc, this.currentBasePath);
      if (cached) {
        img.src = cached;
        return;
      }

      const resolved = await resolveLocalImageUrl(rawSrc, this.currentBasePath);
      if (token !== this.renderToken) return;
      if (resolved) {
        img.src = resolved;
      }
    });

    await Promise.all(tasks);
  }

  scrollToSlug(slug: string): void {
    const heading = this.article.querySelector<HTMLElement>(`#${CSS.escape(slug)}`);
    if (heading) {
      scrollContainerToElement(this.container, heading);
    }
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
