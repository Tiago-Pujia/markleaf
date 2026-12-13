import '@milkdown/kit/prose/view/style/prosemirror.css';
import '@milkdown/kit/prose/tables/style/tables.css';
import '@milkdown/kit/prose/gapcursor/style/gapcursor.css';

import { Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, defaultValueCtx } from '@milkdown/kit/core';
import { cursor } from '@milkdown/kit/plugin/cursor';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { history } from '@milkdown/kit/plugin/history';
import { indent } from '@milkdown/kit/plugin/indent';
import { trailing } from '@milkdown/kit/plugin/trailing';
import {
  commonmark,
  createCodeBlockCommand,
  headingIdGenerator,
  imageSchema,
  insertHrCommand,
  insertImageCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark';
import { gfm, insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $prose, $view, callCommand, getMarkdown, replaceAll } from '@milkdown/kit/utils';
import {
  getCachedLocalImageUrl,
  isRemoteOrInlineUrl,
  isSafeImageSrc,
  resolveLocalImageUrl,
} from './image-utils';
import { scrollContainerToElement, slugifyHeading, writePlainTextClipboard } from './markdown-utils';
import { openExternalUrl } from './tauri-bridge';

export type FormatAction =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'ordered'
  | 'quote'
  | 'codeBlock'
  | 'table'
  | 'hr';

export interface LiveEditorOptions {
  container: HTMLElement;
  initialMarkdown: string;
  basePath?: string | null;
  onChange: (nextMarkdown: string) => void;
  onDirtyHint?: (maybeDirty: boolean) => void;
}

function normalizeAlerts(markdown: string): string {
  return markdown.replace(
    /^([ \t]*>[ \t]*)\\\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/gm,
    '$1[!$2]',
  );
}

function extractSelectionPlainText(view: EditorView): string {
  const { selection } = view.state;
  if (selection.empty) return '';

  const domSelection = window.getSelection();
  if (
    domSelection &&
    !domSelection.isCollapsed &&
    domSelection.anchorNode &&
    view.dom.contains(domSelection.anchorNode) &&
    (!domSelection.focusNode || view.dom.contains(domSelection.focusNode))
  ) {
    const domText = domSelection.toString();
    if (domText) return domText;
  }

  const slice = selection.content();
  return slice.content.textBetween(0, slice.content.size, '\n\n', (node) =>
    node.type.name === 'hard_break' ? '\n' : (node.type.spec.leafText?.(node) ?? ''),
  );
}

function createPlainTextCopyPlugin() {
  return $prose(() => {
    const handleCopyOrCut = (view: EditorView, event: Event): boolean => {
      const clipboardEvent = event as ClipboardEvent;
      const isCut = clipboardEvent.type === 'cut';
      if (isCut && !view.editable) return false;
      const text = extractSelectionPlainText(view);
      if (!writePlainTextClipboard(clipboardEvent, text)) return false;

      if (isCut) {
        view.dispatch(
          view.state.tr.deleteSelection().scrollIntoView().setMeta('uiEvent', 'cut'),
        );
      }
      return true;
    };

    return new Plugin({
      key: new PluginKey('MARKLEAF_PLAIN_TEXT_COPY'),
      props: {
        handleDOMEvents: {
          copy: handleCopyOrCut,
          cut: handleCopyOrCut,
        },
      },
    });
  });
}

export class LiveEditor {
  private readonly container: HTMLElement;
  private readonly onChangeCallback: (nextMarkdown: string) => void;
  private readonly onDirtyHintCallback?: (maybeDirty: boolean) => void;
  private editor: Editor | null = null;
  private readyPromise: Promise<void>;
  private ready = false;
  private destroyed = false;
  private programmaticDepth = 0;
  private docEpoch = 0;
  private pendingChangeTimer: number | null = null;
  private pendingHint = false;
  private dirtySinceSync = false;
  private currentValue: string;
  private basePath: string | null;
  private imageRefreshers = new Set<() => void>();

  constructor(options: LiveEditorOptions) {
    this.container = options.container;
    this.onChangeCallback = options.onChange;
    this.onDirtyHintCallback = options.onDirtyHint;
    this.currentValue = options.initialMarkdown;
    this.basePath = options.basePath ?? null;
    this.container.addEventListener('click', this.handleContainerClick);
    this.readyPromise = this.init(options.initialMarkdown);
  }

  private readonly handleContainerClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    const link = target?.closest('a');
    if (!link) return;
    const href = link.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      event.preventDefault();
      void this.scrollToSlug(href.slice(1));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && /^https?:|^mailto:/i.test(href)) {
      event.preventDefault();
      void openExternalUrl(href);
    }
  };

  private createImageViewPlugin() {
    return $view(imageSchema.node, () => (initialNode) => {
      const img = document.createElement('img');
      img.className = 'milkdown-image';
      let currentNode = initialNode;
      let alive = true;
      let resolveToken = 0;

      const applyNode = (node: typeof initialNode) => {
        currentNode = node;
        const rawSrc = String(node.attrs.src ?? '');
        img.alt = String(node.attrs.alt ?? '');
        const title = String(node.attrs.title ?? '');
        if (title) {
          img.title = title;
        } else {
          img.removeAttribute('title');
        }

        const token = ++resolveToken;
        if (!isSafeImageSrc(rawSrc)) {
          img.removeAttribute('src');
          return;
        }

        if (isRemoteOrInlineUrl(rawSrc)) {
          img.src = rawSrc;
          return;
        }

        const cached = getCachedLocalImageUrl(rawSrc, this.basePath);
        if (cached) {
          img.src = cached;
          return;
        }

        img.src = rawSrc;
        void resolveLocalImageUrl(rawSrc, this.basePath).then((blobUrl) => {
          if (!alive || token !== resolveToken) return;
          if (blobUrl) {
            img.src = blobUrl;
          }
        });
      };

      const refresh = () => applyNode(currentNode);
      this.imageRefreshers.add(refresh);
      applyNode(initialNode);

      return {
        dom: img,
        update: (updatedNode) => {
          if (updatedNode.type.name !== 'image') return false;
          applyNode(updatedNode);
          return true;
        },
        ignoreMutation: () => true,
        destroy: () => {
          alive = false;
          this.imageRefreshers.delete(refresh);
        },
      };
    });
  }

  private cancelPendingChange(): void {
    if (this.pendingChangeTimer !== null) {
      window.clearTimeout(this.pendingChangeTimer);
      this.pendingChangeTimer = null;
    }
  }

  private readNormalizedMarkdown(): string {
    if (!this.editor) return this.currentValue;
    return normalizeAlerts(this.editor.action(getMarkdown()));
  }

  private scheduleChangeEmit(): void {
    this.dirtySinceSync = true;
    if (!this.pendingHint) {
      this.pendingHint = true;
      this.onDirtyHintCallback?.(true);
    }
    const epoch = this.docEpoch;
    this.cancelPendingChange();
    this.pendingChangeTimer = window.setTimeout(() => {
      this.pendingChangeTimer = null;
      if (this.destroyed || epoch !== this.docEpoch || !this.editor) return;
      const hadPendingHint = this.pendingHint;
      this.pendingHint = false;
      const normalized = this.readNormalizedMarkdown();
      if (normalized === this.currentValue) {
        if (hadPendingHint) {
          this.onDirtyHintCallback?.(false);
        }
        return;
      }
      this.currentValue = normalized;
      this.onChangeCallback(normalized);
    }, 60);
  }

  private createChangeTrackerPlugin() {
    return $prose(() => {
      return new Plugin({
        key: new PluginKey('MARKLEAF_LIVE_CHANGE'),
        view: () => ({
          update: (view, prevState) => {
            if (!this.ready || this.destroyed || this.programmaticDepth > 0 || !this.editor) {
              return;
            }
            if (view.state.doc.eq(prevState.doc)) return;
            this.scheduleChangeEmit();
          },
        }),
      });
    });
  }

  private async init(initialMarkdown: string): Promise<void> {
    this.editor = await Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, this.container);
        ctx.set(defaultValueCtx, initialMarkdown);
        ctx.set(headingIdGenerator.key, (node) => slugifyHeading(node.textContent));
        ctx.update(editorViewOptionsCtx, (prev) => ({
          ...prev,
          attributes: {
            class: 'milkdown-editor markdown-body doc-surface',
            spellcheck: 'true',
          },
        }));
      })
      .use(commonmark)
      .use(this.createImageViewPlugin())
      .use(gfm)
      .use(history)
      .use(clipboard)
      .use(createPlainTextCopyPlugin())
      .use(this.createChangeTrackerPlugin())
      .use(cursor)
      .use(indent)
      .use(trailing)
      .create();
    this.ready = true;
  }

  setBasePath(basePath: string | null): void {
    if (this.basePath === basePath) return;
    this.basePath = basePath;
    this.refreshImages();
  }

  refreshImages(): void {
    for (const refresh of this.imageRefreshers) {
      refresh();
    }
  }

  getMarkdownSync(): string {
    this.cancelPendingChange();
    this.pendingHint = false;
    this.docEpoch++;
    if (!this.editor || !this.ready || !this.dirtySinceSync) return this.currentValue;
    const normalized = this.readNormalizedMarkdown();
    this.currentValue = normalized;
    this.dirtySinceSync = false;
    return normalized;
  }

  async setMarkdown(markdown: string): Promise<void> {
    await this.readyPromise;
    if (this.destroyed || !this.editor) return;
    this.cancelPendingChange();
    this.pendingHint = false;
    this.docEpoch++;

    if (!this.dirtySinceSync && markdown === this.currentValue) {
      return;
    }
    const currentDoc = this.readNormalizedMarkdown();
    if (markdown === currentDoc) {
      this.currentValue = markdown;
      this.dirtySinceSync = false;
      return;
    }

    this.programmaticDepth++;
    try {
      this.currentValue = markdown;
      this.dirtySinceSync = false;
      this.editor.action(replaceAll(markdown, true));
    } finally {
      this.programmaticDepth--;
    }
  }

  async getMarkdown(): Promise<string> {
    await this.readyPromise;
    return this.getMarkdownSync();
  }

  async focus(): Promise<void> {
    await this.readyPromise;
    if (!this.editor) return;
    this.editor.action((ctx) => {
      ctx.get(editorViewCtx).focus();
    });
  }

  async scrollToSlug(slug: string, headingIndex?: number): Promise<void> {
    await this.readyPromise;
    const headings = Array.from(this.container.querySelectorAll<HTMLElement>('h1, h2, h3, h4'));
    const byId = slug ? this.container.querySelector<HTMLElement>(`#${CSS.escape(slug)}`) : null;
    const bySlug = slug ? headings.find((el) => slugifyHeading(el.textContent ?? '') === slug) ?? null : null;
    const byIndex =
      headingIndex !== undefined && headingIndex >= 0 && headingIndex < headings.length
        ? headings[headingIndex]
        : null;

    const target =
      (byIndex && (byIndex.id === slug || slugifyHeading(byIndex.textContent ?? '') === slug) ? byIndex : null) ??
      byId ??
      bySlug ??
      byIndex;

    if (!target) return;
    scrollContainerToElement(this.container, target);
  }

  async insertImage(src: string, alt = '', title = ''): Promise<void> {
    await this.readyPromise;
    if (!this.editor) return;
    this.editor.action((ctx) => {
      callCommand(insertImageCommand.key, { src, alt, title })(ctx);
      ctx.get(editorViewCtx).focus();
    });
  }

  async runFormat(action: FormatAction): Promise<void> {
    await this.readyPromise;
    if (!this.editor) return;

    this.editor.action((ctx) => {
      switch (action) {
        case 'bold':
          callCommand(toggleStrongCommand.key)(ctx);
          break;
        case 'italic':
          callCommand(toggleEmphasisCommand.key)(ctx);
          break;
        case 'strike':
          callCommand(toggleStrikethroughCommand.key)(ctx);
          break;
        case 'code':
          callCommand(toggleInlineCodeCommand.key)(ctx);
          break;
        case 'h1':
          callCommand(wrapInHeadingCommand.key, 1)(ctx);
          break;
        case 'h2':
          callCommand(wrapInHeadingCommand.key, 2)(ctx);
          break;
        case 'h3':
          callCommand(wrapInHeadingCommand.key, 3)(ctx);
          break;
        case 'bullet':
          callCommand(wrapInBulletListCommand.key)(ctx);
          break;
        case 'ordered':
          callCommand(wrapInOrderedListCommand.key)(ctx);
          break;
        case 'quote':
          callCommand(wrapInBlockquoteCommand.key)(ctx);
          break;
        case 'codeBlock':
          callCommand(createCodeBlockCommand.key)(ctx);
          break;
        case 'table':
          callCommand(insertTableCommand.key, { row: 3, col: 3 })(ctx);
          break;
        case 'hr':
          callCommand(insertHrCommand.key)(ctx);
          break;
      }
      ctx.get(editorViewCtx).focus();
    });
  }

  async destroy(): Promise<void> {
    this.destroyed = true;
    this.cancelPendingChange();
    this.pendingHint = false;
    this.docEpoch++;
    await this.readyPromise;
    this.container.removeEventListener('click', this.handleContainerClick);
    await this.editor?.destroy();
    this.editor = null;
  }
}
