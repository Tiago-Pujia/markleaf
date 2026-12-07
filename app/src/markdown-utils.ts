import hljs from 'highlight.js/lib/common';
import { Marked, type Tokens } from 'marked';
import { isSafeImageSrc, normalizeImageHref } from './image-utils';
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

const GITHUB_EMOJIS: Record<string, string> = {
  '+1': '👍',
  '-1': '👎',
  '100': '💯',
  art: '🎨',
  arrow_down: '⬇️',
  arrow_left: '⬅️',
  arrow_right: '➡️',
  arrow_up: '⬆️',
  book: '📖',
  bookmark: '🔖',
  bug: '🐛',
  bulb: '💡',
  calendar: '📅',
  check: '✔️',
  clap: '👏',
  computer: '💻',
  construction: '🚧',
  cross_mark: '❌',
  desktop_computer: '🖥️',
  exclamation: '❗',
  eyes: '👀',
  file_folder: '📁',
  fire: '🔥',
  gear: '⚙️',
  globe_with_meridians: '🌐',
  grin: '😁',
  hammer: '🔨',
  heart: '❤️',
  heavy_check_mark: '✔️',
  hourglass: '⏳',
  information_source: 'ℹ️',
  joy: '😂',
  key: '🔑',
  label: '🏷️',
  link: '🔗',
  lock: '🔒',
  mag: '🔍',
  memo: '📝',
  package: '📦',
  page_facing_up: '📄',
  pencil: '✏️',
  pushpin: '📌',
  question: '❓',
  recycle: '♻️',
  rocket: '🚀',
  rotating_light: '🚨',
  shield: '🛡️',
  smile: '😄',
  sparkles: '✨',
  star: '⭐',
  stopwatch: '⏱️',
  sunglasses: '😎',
  tada: '🎉',
  thinking: '🤔',
  thumbsdown: '👎',
  thumbsup: '👍',
  trash: '🗑️',
  warning: '⚠️',
  wave: '👋',
  white_check_mark: '✅',
  wrench: '🔧',
  x: '❌',
  zap: '⚡',
};

export function isSafeLinkHref(href: string): boolean {
  const clean = href.trim();
  if (!clean) return false;
  if (/^[a-z]:[\\/]/i.test(clean)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) {
    return /^(https?:|mailto:|file:)/i.test(clean);
  }
  return true;
}

export function splitLinkAndHash(href: string): { path: string; hash: string | null } {
  const clean = normalizeImageHref(href);
  const hashIdx = clean.indexOf('#');
  if (hashIdx === -1) {
    return { path: clean, hash: null };
  }
  return {
    path: clean.slice(0, hashIdx),
    hash: clean.slice(hashIdx + 1) || null,
  };
}

function extractFootnotes(markdown: string): {
  body: string;
  definitions: Map<string, string>;
} {
  const lines = markdown.split(/\r?\n/);
  const keptLines: string[] = [];
  const definitions = new Map<string, string>();
  let inFence = false;
  let fenceChar = '';
  let activeId: string | null = null;
  let activeLines: string[] = [];

  const flushActive = () => {
    if (activeId !== null) {
      while (activeLines.length > 0 && activeLines[activeLines.length - 1].trim() === '') {
        activeLines.pop();
      }
      if (!definitions.has(activeId)) {
        definitions.set(activeId, activeLines.join('\n'));
      }
      activeId = null;
      activeLines = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      flushActive();
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      keptLines.push(line);
      continue;
    }

    if (inFence) {
      keptLines.push(line);
      continue;
    }

    const defMatch = line.match(/^\[\^([^\s\]]+)\]:(?:[ \t]+(.*))?$/);
    if (defMatch) {
      flushActive();
      activeId = defMatch[1];
      activeLines = [defMatch[2] ?? ''];
      continue;
    }

    if (activeId !== null) {
      if (/^(?: {2,}|\t)/.test(line)) {
        activeLines.push(line.replace(/^(?: {1,4}|\t)/, ''));
        continue;
      }
      if (line.trim() === '') {
        const nextLine = lines[i + 1];
        if (nextLine !== undefined && /^(?: {2,}|\t)/.test(nextLine)) {
          activeLines.push('');
          continue;
        }
      }
      flushActive();
    }

    keptLines.push(line);
  }

  flushActive();
  return { body: keptLines.join('\n'), definitions };
}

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

function replaceEmojiShortcodesOutsideCode(text: string): string {
  return text.replace(/`[^`]*`|:([a-z0-9_+-]+):/gi, (full, name?: string) => {
    if (!name) return full;
    return GITHUB_EMOJIS[name.toLowerCase()] ?? full;
  });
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
      const rawText = replaceEmojiShortcodesOutsideCode(
        match[2].replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1').trim(),
      );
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

export function scrollContainerToElement(container: HTMLElement, target: HTMLElement): void {
  if (typeof container.scrollTo === 'function') {
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const nextTop = container.scrollTop + (targetRect.top - containerRect.top) - 16;
    container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
    return;
  }
  target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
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

/**
 * Forces clipboard copy/cut events to store only `text/plain` so HTML/CSS styles are omitted.
 */
export function writePlainTextClipboard(event: ClipboardEvent, text: string): boolean {
  if (!text || !event.clipboardData) return false;
  event.preventDefault();
  event.clipboardData.clearData?.();
  event.clipboardData.setData('text/plain', text);
  return true;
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
  const { body, definitions } = extractFootnotes(markdown);

  interface FootnoteEntry {
    id: string;
    num: number;
    refIds: string[];
  }
  const orderedFootnotes: FootnoteEntry[] = [];
  const footnotesById = new Map<string, FootnoteEntry>();

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  marked.use({
    extensions: [
      {
        name: 'footnoteRef',
        level: 'inline',
        start(src: string) {
          return src.indexOf('[^');
        },
        tokenizer(src: string) {
          const match = src.match(/^\[\^([^\s\]]+)\]/);
          if (!match) return;
          const id = match[1];
          if (!definitions.has(id)) return;
          let entry = footnotesById.get(id);
          if (!entry) {
            entry = {
              id,
              num: orderedFootnotes.length + 1,
              refIds: [],
            };
            footnotesById.set(id, entry);
            orderedFootnotes.push(entry);
          }
          const occurrence = entry.refIds.length + 1;
          const refId = occurrence === 1 ? `fnref-${entry.num}` : `fnref-${entry.num}-${occurrence}`;
          entry.refIds.push(refId);
          return {
            type: 'footnoteRef',
            raw: match[0],
            num: entry.num,
            refId,
          };
        },
        renderer(token) {
          const num = Number(token.num);
          const refId = String(token.refId ?? '');
          return `<sup><a id="${escapeHtml(refId)}" href="#fn-${num}" class="footnote-ref">${num}</a></sup>`;
        },
      },
      {
        name: 'githubEmoji',
        level: 'inline',
        start(src: string) {
          return src.indexOf(':');
        },
        tokenizer(src: string) {
          const match = src.match(/^:([a-z0-9_+-]+):/i);
          if (!match) return;
          const emoji = GITHUB_EMOJIS[match[1].toLowerCase()];
          if (!emoji) return;
          return {
            type: 'githubEmoji',
            raw: match[0],
            emoji,
          };
        },
        renderer(token) {
          return String(token.emoji ?? '');
        },
      },
    ],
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
        const rawHref = normalizeImageHref(href ?? '');
        const safeHref = isSafeLinkHref(rawHref) ? rawHref : '#';
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        const isExternal = /^https?:/i.test(safeHref);
        const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(safeHref)}"${titleAttr}${extra}>${this.parser.parseInline(tokens)}</a>`;
      },

      image({ href, title, text }: Tokens.Image): string {
        const cleanHref = normalizeImageHref(href ?? '');
        const altAttr = ` alt="${escapeHtml(text ?? '')}"`;
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        if (!isSafeImageSrc(cleanHref)) {
          return `<img${altAttr}${titleAttr} />`;
        }
        return `<img src="${escapeHtml(cleanHref)}"${altAttr}${titleAttr} />`;
      },
    },
  });

  let html = marked.parse(body) as string;

  if (orderedFootnotes.length > 0) {
    const itemsHtml = orderedFootnotes
      .map((entry) => {
        const defText = definitions.get(entry.id) ?? '';
        const parsedDef = (marked.parse(defText) as string).trim();
        const backlinks = entry.refIds
          .map(
            (refId, idx) =>
              `<a href="#${escapeHtml(refId)}" class="footnote-backref" title="Volver al texto">${idx === 0 ? '↩' : `↩<sup>${idx + 1}</sup>`}</a>`,
          )
          .join(' ');
        const withBacklink = parsedDef.endsWith('</p>')
          ? `${parsedDef.slice(0, -4)} ${backlinks}</p>`
          : `${parsedDef}\n<p>${backlinks}</p>`;
        return `<li id="fn-${entry.num}">${withBacklink}</li>`;
      })
      .join('\n');

    html += `\n<div class="footnotes"><hr />\n<ol>\n${itemsHtml}\n</ol>\n</div>\n`;
  }

  return html;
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
