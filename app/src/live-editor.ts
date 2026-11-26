import '@milkdown/kit/prose/view/style/prosemirror.css';
import '@milkdown/kit/prose/tables/style/tables.css';
import '@milkdown/kit/prose/gapcursor/style/gapcursor.css';

import { Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, defaultValueCtx } from '@milkdown/kit/core';
import { cursor } from '@milkdown/kit/plugin/cursor';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { history } from '@milkdown/kit/plugin/history';
import { indent } from '@milkdown/kit/plugin/indent';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { trailing } from '@milkdown/kit/plugin/trailing';
import {
  commonmark,
  createCodeBlockCommand,
  insertHrCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark';
import { gfm, insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm';
import { callCommand, getMarkdown, replaceAll } from '@milkdown/kit/utils';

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
  onChange: (nextMarkdown: string) => void;
}

function normalizeAlerts(markdown: string): string {
  return markdown.replace(
    /^([ \t]*>[ \t]*)\\\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/gm,
    '$1[!$2]',
  );
}

export class LiveEditor {
  private readonly container: HTMLElement;
  private editor: Editor | null = null;
  private readyPromise: Promise<void>;
  private suppressChange = false;
  private currentValue: string;

  constructor(options: LiveEditorOptions) {
    this.container = options.container;
    this.currentValue = options.initialMarkdown;
    this.readyPromise = this.init(options.initialMarkdown, options.onChange);
  }

  private async init(initialMarkdown: string, onChange: (next: string) => void): Promise<void> {
    this.editor = await Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, this.container);
        ctx.set(defaultValueCtx, initialMarkdown);
        ctx.update(editorViewOptionsCtx, (prev) => ({
          ...prev,
          attributes: {
            class: 'milkdown-editor markdown-body doc-surface',
            spellcheck: 'true',
          },
        }));

        const listenerManager = ctx.get(listenerCtx);
        listenerManager.markdownUpdated((_ctx, markdown, prevMarkdown) => {
          const normalized = normalizeAlerts(markdown);
          if (this.suppressChange || normalized === normalizeAlerts(prevMarkdown)) return;
          this.currentValue = normalized;
          onChange(normalized);
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(clipboard)
      .use(listener)
      .use(cursor)
      .use(indent)
      .use(trailing)
      .create();
  }

  async setMarkdown(markdown: string): Promise<void> {
    await this.readyPromise;
    if (!this.editor) return;
    if (markdown === this.currentValue) return;
    this.suppressChange = true;
    try {
      this.currentValue = markdown;
      this.editor.action(replaceAll(markdown, true));
    } finally {
      window.setTimeout(() => {
        this.suppressChange = false;
      }, 0);
    }
  }

  async getMarkdown(): Promise<string> {
    await this.readyPromise;
    if (!this.editor) return this.currentValue;
    return normalizeAlerts(this.editor.action(getMarkdown()));
  }

  async focus(): Promise<void> {
    await this.readyPromise;
    if (!this.editor) return;
    this.editor.action((ctx) => {
      ctx.get(editorViewCtx).focus();
    });
  }

  async scrollToSlug(slug: string): Promise<void> {
    await this.readyPromise;
    const heading = this.container.querySelector<HTMLElement>(`#${CSS.escape(slug)}`);
    heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    await this.readyPromise;
    await this.editor?.destroy();
    this.editor = null;
  }
}
