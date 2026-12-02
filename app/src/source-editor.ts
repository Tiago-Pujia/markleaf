import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';

const lightHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700', color: '#0969da' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: '#0969da', textDecoration: 'underline' },
  { tag: tags.url, color: '#0550ae' },
  { tag: tags.monospace, color: '#cf222e', backgroundColor: 'rgba(175, 184, 193, 0.2)' },
  { tag: tags.quote, color: '#57606a', fontStyle: 'italic' },
  { tag: tags.meta, color: '#6e7781' },
  { tag: tags.comment, color: '#6e7781' },
  { tag: tags.keyword, color: '#cf222e' },
  { tag: tags.string, color: '#0a3069' },
]);

const baseTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'transparent',
    fontSize: 'var(--doc-font-size, 15px)',
    fontFamily: 'var(--font-mono)',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'var(--font-mono)',
    lineHeight: '1.65',
    paddingBlock: '24px',
  },
  '.cm-content': {
    maxWidth: 'var(--doc-max-width, 760px)',
    marginInline: 'auto',
    paddingInline: '24px',
    caretColor: 'var(--accent)',
  },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--text-muted)',
    paddingLeft: '8px',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--text-primary)',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--surface-hover)',
  },
  '&.cm-focused': {
    outline: 'none',
  },
});

export interface SourceEditorOptions {
  container: HTMLElement;
  isDark: boolean;
  onChange: (nextValue: string) => void;
}

export class SourceEditor {
  private readonly view: EditorView;
  private readonly themeCompartment = new Compartment();
  private suppressChange = false;

  constructor(options: SourceEditorOptions) {
    const startState = EditorState.create({
      doc: '',
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        EditorView.lineWrapping,
        markdown({ codeLanguages: languages }),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        baseTheme,
        this.themeCompartment.of(this.buildThemeExtension(options.isDark)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !this.suppressChange) {
            options.onChange(update.state.doc.toString());
          }
        }),
      ],
    });

    this.view = new EditorView({
      state: startState,
      parent: options.container,
    });
  }

  private buildThemeExtension(isDark: boolean) {
    return isDark ? [oneDark] : [syntaxHighlighting(lightHighlight)];
  }

  setDarkTheme(isDark: boolean): void {
    this.view.dispatch({
      effects: this.themeCompartment.reconfigure(this.buildThemeExtension(isDark)),
    });
  }

  setValue(markdownText: string, preserveSelection = false): void {
    const current = this.view.state.doc.toString();
    if (current === markdownText) return;
    const prevSel = this.view.state.selection.main;
    const maxPos = markdownText.length;
    this.suppressChange = true;
    try {
      this.view.dispatch({
        changes: { from: 0, to: current.length, insert: markdownText },
        ...(preserveSelection
          ? {
              selection: {
                anchor: Math.min(prevSel.anchor, maxPos),
                head: Math.min(prevSel.head, maxPos),
              },
            }
          : {}),
      });
    } finally {
      this.suppressChange = false;
    }
  }

  getScrollElement(): HTMLElement {
    return this.view.scrollDOM;
  }

  getValue(): string {
    return this.view.state.doc.toString();
  }

  focus(): void {
    this.view.focus();
  }

  insertText(text: string): void {
    const selection = this.view.state.selection.main;
    this.view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: text },
      selection: { anchor: selection.from + text.length },
    });
    this.view.focus();
  }

  scrollToLine(lineNumber: number): void {
    const totalLines = this.view.state.doc.lines;
    const clamped = Math.max(1, Math.min(lineNumber, totalLines));
    const line = this.view.state.doc.line(clamped);
    this.view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 24 }),
    });
    this.view.focus();
  }

  destroy(): void {
    this.view.destroy();
  }
}
