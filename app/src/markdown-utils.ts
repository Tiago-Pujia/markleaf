import hljs from 'highlight.js/lib/common';
import { Marked, type Tokens } from 'marked';
import type { DocumentStats, HeadingItem } from './types';

const SAFE_ELEMENTS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'div', 'span',
  'strong', 'b', 'em', 'i', 'del', 's', 'u', 'mark', 'kbd', 'sup', 'sub',
  'blockquote', 'pre', 'code',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'a', 'img', 'input', 'details', 'summary',
];

const SAFE_ATTRIBUTES = [
  'id', 'class', 'href', 'title', 'target', 'rel',
  'src', 'alt', 'width', 'height',
  'type', 'checked', 'start', 'align', 'colspan', 'rowspan', 'open',
];

const ALERT_LABELS: Record<string, { label: string; cls: string }> = {
  NOTE: { label: 'Nota', cls: 'markdown-alert-note' },
  TIP: { label: 'Consejo', cls: 'markdown-alert-tip' },
  IMPORTANT: { label: 'Importante', cls: 'markdown-alert-important' },
  WARNING: { label: 'Advertencia', cls: 'markdown-alert-warning' },
  CAUTION: { label: 'Precaución', cls: 'markdown-alert-caution' },
};

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
}

class SlugTracker {
  private counts = new Map<string, number>();

  next(text: string): string {
    const base = slugifyHeading(text);
    const seen = this.counts.get(base) ?? 0;
    this.counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  }
}

export function extractHeadings(markdown: string): HeadingItem[] {
  const lines = markdown.split(/\r?\n/);
  const headings: HeadingItem[] = [];
  const slugs = new SlugTracker();
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (match) {
      const level = match[1].length;
      const rawText = match[2].replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1').trim();
      if (rawText) {
        headings.push({
          level,
          text: rawText,
          slug: slugs.next(rawText),
          line: i + 1,
        });
      }
    }
  }

  return headings;
}

export function computeStats(markdown: string): DocumentStats {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return { words: 0, chars: 0, readingMinutes: 0 };
  }
  const plain = trimmed
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|>-]/g, ' ');
  const words = plain.split(/\s+/).filter(Boolean).length;
  const chars = markdown.length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, readingMinutes };
}

export function toggleTaskAtIndex(markdown: string, targetIndex: number, checked: boolean): string {
  const lines = markdown.split(/\r?\n/);
  let current = 0;
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const taskMatch = line.match(/^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\]\s.*)$/);
    if (taskMatch) {
      if (current === targetIndex) {
        lines[i] = `${taskMatch[1]}${checked ? 'x' : ' '}${taskMatch[3]}`;
        return lines.join('\n');
      }
      current += 1;
    }
  }

  return markdown;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMarkdownToHtml(markdown: string): string {
  const slugs = new SlugTracker();

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  marked.use({
    renderer: {
      heading(this, { tokens, depth }: Tokens.Heading): string {
        const inner = this.parser.parseInline(tokens);
        const plain = inner.replace(/<[^>]+>/g, '');
        const id = slugs.next(plain);
        return `<h${depth} id="${escapeHtml(id)}">${inner}</h${depth}>\n`;
      },

      code({ text, lang }: Tokens.Code): string {
        const rawLang = (lang ?? '').trim().split(/\s+/)[0] ?? '';
        const validLang = rawLang && hljs.getLanguage(rawLang) ? rawLang : '';
        const highlighted = validLang
          ? hljs.highlight(text, { language: validLang, ignoreIllegals: true }).value
          : escapeHtml(text);
        const badge = rawLang ? `<span class="code-lang">${escapeHtml(rawLang)}</span>` : '<span class="code-lang">text</span>';
        return `<div class="code-block-wrap"><div class="code-block-header">${badge}</div><pre><code class="hljs${validLang ? ` language-${escapeHtml(validLang)}` : ''}">${highlighted}</code></pre></div>\n`;
      },

      blockquote(this, { tokens }: Tokens.Blockquote): string {
        const first = tokens[0];
        if (first && first.type === 'paragraph') {
          const alertMatch = first.text.match(/^\\?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[\s\r\n]+([\s\S]*))?$/);
          if (alertMatch) {
            const kind = alertMatch[1];
            const meta = ALERT_LABELS[kind];
            const restText = (alertMatch[2] ?? '').trim();
            const restTokens = tokens.slice(1);
            let bodyHtml = restText ? `<p>${this.parser.parseInline(marked.Lexer.lexInline(restText))}</p>\n` : '';
            if (restTokens.length > 0) {
              bodyHtml += this.parser.parse(restTokens);
            }
            return `<div class="markdown-alert ${meta.cls}"><p class="markdown-alert-title">${escapeHtml(meta.label)}</p>${bodyHtml}</div>\n`;
          }
        }
        return `<blockquote>\n${this.parser.parse(tokens)}</blockquote>\n`;
      },

      checkbox({ checked }: Tokens.Checkbox): string {
        return `<input type="checkbox" class="task-list-item-checkbox"${checked ? ' checked' : ''} /> `;
      },

      link(this, { href, title, tokens }: Tokens.Link): string {
        const safeHref = /^(https?:|mailto:|#|\/|\.)/i.test(href) ? href : '#';
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        const isExternal = /^https?:/i.test(safeHref);
        const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(safeHref)}"${titleAttr}${extra}>${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });

  return marked.parse(markdown) as string;
}

let domPurifyPromise: Promise<typeof import('dompurify')['default']> | null = null;

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

export async function safeSetHTML(el: HTMLElement, html: string): Promise<void> {
  type SetHTMLFn = (html: string, options?: { sanitizer?: { elements: string[]; attributes: string[] } }) => void;
  const target = el as HTMLElement & { setHTML?: SetHTMLFn };

  if ('setHTML' in Element.prototype && typeof target.setHTML === 'function') {
    target.setHTML(html, {
      sanitizer: {
        elements: SAFE_ELEMENTS,
        attributes: SAFE_ATTRIBUTES,
      },
    });
    return;
  }

  const DOMPurify = await loadDOMPurify();
  el.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...SAFE_ELEMENTS, '#text'],
    ALLOWED_ATTR: SAFE_ATTRIBUTES,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });
}
