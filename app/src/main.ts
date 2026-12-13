import './styles/tokens.css';
import './styles/app.css';
import './styles/markdown.css';

import type { FormatAction, LiveEditor } from './live-editor';
import {
  defaultAltFromPath,
  formatImageMarkdown,
  invalidateLocalImageCache,
  isImageFilePath,
  isSafeImageSrc,
  makeRelativeImagePath,
  normalizeImageHref,
} from './image-utils';
import {
  captureScrollSnapshot,
  computeRestoredScrollTop,
  isTransientEmptyDiskRead,
  reconcileDiskUpdate,
  type RecentSelfWrite,
  shouldIgnoreRecentSelfWrite,
} from './file-sync';
import { computeStats, extractHeadings } from './markdown-utils';
import { ReaderView } from './reader-view';
import type { SourceEditor } from './source-editor';
import {
  closeWindow,
  createMarkdownFile,
  fileExists,
  getCliStartup,
  isTauriRuntime,
  listFolderTree,
  minimizeWindow,
  onDragDropFiles,
  onFsWatchEvent,
  onSingleInstanceOpen,
  pickFolder,
  pickImageFile,
  pickMarkdownFiles,
  pickSavePath,
  readMarkdownFile,
  resolveLocalMarkdownPath,
  setWatchedFiles,
  setWatchedFolder,
  setWindowGlass,
  syncWindowMaximized,
  toggleMaximizeWindow,
  writeMarkdownFile,
  type CliStartup,
} from './tauri-bridge';
import {
  applyTheme,
  applyTypography,
  isGlassTheme,
  loadStoredTheme,
  loadStoredTypography,
  resolveEffectiveDark,
  watchSystemColorScheme,
} from './theme';
import type {
  AppSettings,
  FontFamily,
  FsWatchEvent,
  TabDocument,
  ThemeMode,
  TreeNode,
  ViewMode,
} from './types';
import { WELCOME_MARKDOWN } from './welcome';

if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  void import('@oddbird/popover-polyfill');
}
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  void import('invokers-polyfill');
}

const MODE_LABELS: Record<ViewMode, string> = {
  reader: 'Lectura (GitHub)',
  live: 'Editor en vivo',
  source: 'Código fuente',
};

function basename(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || 'Sin título.md';
}

function makeId(): string {
  return crypto.randomUUID?.() ?? `tab-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

class MarkleafApp {
  private tabs: TabDocument[] = [];
  private activeTabId = '';
  private untitledCounter = 1;
  private folderRoot: string | null = null;
  private folderTree: TreeNode[] = [];
  private expandedDirs = new Set<string>();

  private settings: AppSettings;
  private readerView: ReaderView;
  private liveEditor: LiveEditor | null = null;
  private liveEditorPromise: Promise<LiveEditor> | null = null;
  private sourceEditor: SourceEditor | null = null;
  private sourceEditorPromise: Promise<SourceEditor> | null = null;
  private diskSyncQueues = new Map<string, Promise<void>>();
  private tabSyncEpochs = new Map<string, number>();
  private savingTabIds = new Set<string>();
  private savingPaths = new Set<string>();
  private recentSelfWrites = new Map<string, RecentSelfWrite>();
  private externalOpenQueue: Promise<void> = Promise.resolve();
  private activateToken = 0;
  private transientStatusTimer: number | null = null;

  // DOM references
  private tablistEl = document.getElementById('tablist')!;
  private externalBanner = document.getElementById('external-banner')!;
  private externalBannerMsg = document.getElementById('external-banner-msg')!;
  private externalBannerPrimary = document.getElementById('external-banner-primary') as HTMLButtonElement;
  private externalBannerSecondary = document.getElementById('external-banner-secondary') as HTMLButtonElement;
  private readerPane = document.getElementById('reader-view')!;
  private livePane = document.getElementById('live-view')!;
  private sourcePane = document.getElementById('source-view')!;
  private formatBar = document.getElementById('format-bar')!;
  private sidebarEl = document.getElementById('sidebar')!;
  private sidebarBody = document.getElementById('sidebar-body')!;
  private btnSidebar = document.getElementById('btn-sidebar')!;
  private btnZen = document.getElementById('btn-zen')!;
  private btnNewInFolder = document.getElementById('btn-new-in-folder')!;
  private sideTabFiles = document.getElementById('side-tab-files')!;
  private sideTabOutline = document.getElementById('side-tab-outline')!;
  private statusPath = document.getElementById('status-path')!;
  private statusDirty = document.getElementById('status-dirty')!;
  private statusStats = document.getElementById('status-stats')!;
  private statusMode = document.getElementById('status-mode')!;
  private fontSizeRange = document.getElementById('font-size-range') as HTMLInputElement;
  private fontSizeValue = document.getElementById('font-size-value')!;
  private widthRange = document.getElementById('width-range') as HTMLInputElement;
  private widthValue = document.getElementById('width-value')!;
  private opacitySection = document.getElementById('opacity-section')!;
  private opacityRange = document.getElementById('opacity-range') as HTMLInputElement;
  private opacityValue = document.getElementById('opacity-value')!;
  private imageDialog = document.getElementById('image-dialog') as HTMLDialogElement;
  private imageDialogForm = document.getElementById('image-dialog-form') as HTMLFormElement;
  private imageSrcInput = document.getElementById('image-src-input') as HTMLInputElement;
  private imageAltInput = document.getElementById('image-alt-input') as HTMLInputElement;
  private btnPickImage = document.getElementById('btn-pick-image') as HTMLButtonElement;
  private btnCancelImage = document.getElementById('btn-cancel-image') as HTMLButtonElement;

  constructor() {
    const storedTheme = loadStoredTheme();
    const typo = loadStoredTypography();

    this.settings = {
      theme: storedTheme,
      fontFamily: typo.fontFamily,
      fontSize: typo.fontSize,
      docWidth: typo.docWidth,
      glassOpacity: typo.glassOpacity,
      sidebarOpen: false,
      sidebarTab: 'files',
      zenMode: false,
    };

    applyTheme(this.settings.theme, false);
    applyTypography(
      this.settings.fontFamily,
      this.settings.fontSize,
      this.settings.docWidth,
      this.settings.glassOpacity,
      false,
    );

    this.readerView = new ReaderView({
      container: this.readerPane,
      onMarkdownChange: (next) => this.handleContentChange(next, 'reader'),
      onOpenLocalLink: (targetPath, hash, basePath) => {
        void this.openLocalMarkdownLink(targetPath, hash, basePath);
      },
    });

    this.bindEvents();
    watchSystemColorScheme(() => {
      this.sourceEditor?.setDarkTheme(resolveEffectiveDark(this.settings.theme));
      this.syncAppearanceUI();
    });
  }

  private getTabSyncEpoch(tabId: string): number {
    return this.tabSyncEpochs.get(tabId) ?? 0;
  }

  private bumpTabSyncEpoch(tabId: string): number {
    const next = this.getTabSyncEpoch(tabId) + 1;
    this.tabSyncEpochs.set(tabId, next);
    return next;
  }

  private clearTransientStatusTimer(): void {
    if (this.transientStatusTimer !== null) {
      window.clearTimeout(this.transientStatusTimer);
      this.transientStatusTimer = null;
    }
  }

  private async ensureLiveEditor(
    initialMarkdown = '',
    basePath: string | null = this.getActiveTab()?.path ?? null,
  ): Promise<LiveEditor> {
    if (this.liveEditor) {
      this.liveEditor.setBasePath(basePath);
      return this.liveEditor;
    }
    this.liveEditorPromise ??= import('./live-editor').then(({ LiveEditor }) => {
      const editor = new LiveEditor({
        container: this.livePane,
        initialMarkdown,
        basePath,
        onChange: (next) => this.handleContentChange(next, 'live'),
        onDirtyHint: (maybeDirty) => this.handleLiveDirtyHint(maybeDirty),
      });
      this.liveEditor = editor;
      return editor;
    });
    const editor = await this.liveEditorPromise;
    editor.setBasePath(basePath);
    return editor;
  }

  private async ensureSourceEditor(): Promise<SourceEditor> {
    if (this.sourceEditor) return this.sourceEditor;
    this.sourceEditorPromise ??= import('./source-editor').then(({ SourceEditor }) => {
      const editor = new SourceEditor({
        container: this.sourcePane,
        isDark: resolveEffectiveDark(this.settings.theme),
        onChange: (next) => this.handleContentChange(next, 'source'),
      });
      this.sourceEditor = editor;
      return editor;
    });
    return this.sourceEditorPromise;
  }

  async start(): Promise<void> {
    this.syncAppearanceUI();
    this.syncSidebarUI();
    void setWindowGlass(this.settings.theme);
    void syncWindowMaximized((maximized) => {
      document.documentElement.classList.toggle('is-maximized', maximized);
    });
    void onFsWatchEvent((event) => {
      void this.handleFsWatchEvent(event);
    });
    await onSingleInstanceOpen((payload) => {
      this.enqueueExternalOpen(payload);
    });

    const startup = await getCliStartup();
    await this.applyCliStartup(startup, true);
  }

  private enqueueExternalOpen(startup: CliStartup): void {
    this.externalOpenQueue = this.externalOpenQueue
      .catch(() => {})
      .then(() => this.applyCliStartup(startup, false));
  }

  private async applyCliStartup(startup: CliStartup, createWelcomeIfEmpty: boolean): Promise<void> {
    if (startup.folder) {
      await this.loadFolder(startup.folder);
      this.setSidebarOpen(true);
    }

    if (startup.files.length > 0) {
      for (const path of startup.files) {
        await this.openFilePath(path);
      }
    } else if (createWelcomeIfEmpty) {
      this.createWelcomeTab();
    }
  }

  private createWelcomeTab(): void {
    const tab: TabDocument = {
      id: makeId(),
      title: 'Bienvenida.md',
      path: null,
      content: WELCOME_MARKDOWN,
      savedContent: WELCOME_MARKDOWN,
      dirty: false,
      externalChange: null,
      mode: 'reader',
      scrollTop: 0,
    };
    this.tabs.push(tab);
    void this.activateTab(tab.id);
  }

  private createBlankTab(): void {
    const num = this.untitledCounter++;
    const title = num === 1 ? 'Sin título.md' : `Sin título ${num}.md`;
    const tab: TabDocument = {
      id: makeId(),
      title,
      path: null,
      content: '',
      savedContent: '',
      dirty: false,
      externalChange: null,
      mode: 'live',
      scrollTop: 0,
    };
    this.tabs.push(tab);
    void this.activateTab(tab.id);
  }

  private getActiveTab(): TabDocument | undefined {
    return this.tabs.find((t) => t.id === this.activeTabId);
  }

  private flushTabFromActiveEditor(tab: TabDocument): void {
    if (tab.mode === 'live' && this.liveEditor) {
      tab.content = this.liveEditor.getMarkdownSync();
      tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;
    } else if (tab.mode === 'source' && this.sourceEditor) {
      tab.content = this.sourceEditor.getValue();
      tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;
    }
  }

  private handleLiveDirtyHint(maybeDirty: boolean): void {
    const tab = this.getActiveTab();
    if (!tab || tab.mode !== 'live') return;
    const nextDirty =
      tab.externalChange === 'deleted' || maybeDirty || tab.content !== tab.savedContent;
    if (nextDirty !== tab.dirty) {
      tab.dirty = nextDirty;
      this.renderTabs();
      this.updateStatusBar(tab);
    }
  }

  private async activateTab(tabId: string): Promise<void> {
    const prev = this.getActiveTab();
    if (prev && prev.id !== tabId) {
      this.flushTabFromActiveEditor(prev);
      prev.scrollTop = this.getScrollContainer(prev.mode).scrollTop;
    }

    const next = this.tabs.find((t) => t.id === tabId);
    if (!next) return;
    const token = ++this.activateToken;
    this.activeTabId = next.id;

    this.renderTabs();
    await this.syncEditorsToTab(next);
    if (token !== this.activateToken || this.activeTabId !== next.id) return;

    this.updateViewModeUI(next.mode);
    this.syncExternalBanner(next);
    this.updateStatusBar(next);
    this.renderSidebar();

    const pane = this.getScrollContainer(next.mode);
    pane.scrollTop = next.scrollTop;
  }

  private getScrollContainer(mode: ViewMode): HTMLElement {
    if (mode === 'reader') return this.readerPane;
    if (mode === 'source') return this.sourceEditor?.getScrollElement() ?? this.sourcePane;
    return this.livePane;
  }

  private async syncEditorsToTab(tab: TabDocument): Promise<void> {
    if (tab.mode === 'reader') {
      await this.readerView.render(tab.content, tab.path);
    } else if (tab.mode === 'live') {
      const live = await this.ensureLiveEditor(tab.content, tab.path);
      live.setBasePath(tab.path);
      await live.setMarkdown(tab.content);
    } else {
      const source = await this.ensureSourceEditor();
      source.setValue(tab.content);
    }
  }

  private async setViewMode(mode: ViewMode): Promise<void> {
    const tab = this.getActiveTab();
    if (!tab || tab.mode === mode) return;
    const token = ++this.activateToken;

    if (tab.mode === 'live') {
      const live = this.liveEditor ?? (this.liveEditorPromise ? await this.liveEditorPromise : null);
      if (token !== this.activateToken || this.getActiveTab()?.id !== tab.id) return;
      if (live) {
        tab.content = await live.getMarkdown();
        tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;
      }
    } else if (tab.mode === 'source') {
      const source = this.sourceEditor ?? (this.sourceEditorPromise ? await this.sourceEditorPromise : null);
      if (token !== this.activateToken || this.getActiveTab()?.id !== tab.id) return;
      if (source) {
        tab.content = source.getValue();
        tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;
      }
    }

    if (token !== this.activateToken || this.getActiveTab()?.id !== tab.id) return;
    tab.mode = mode;
    await this.syncEditorsToTab(tab);
    if (token !== this.activateToken || this.getActiveTab()?.id !== tab.id || tab.mode !== mode) return;

    this.updateViewModeUI(mode);
    this.renderTabs();
    this.updateStatusBar(tab);

    if (mode === 'live') {
      const live = await this.ensureLiveEditor(tab.content, tab.path);
      if (token === this.activateToken && this.getActiveTab()?.id === tab.id && tab.mode === 'live') {
        await live.focus();
      }
    } else if (mode === 'source') {
      const source = await this.ensureSourceEditor();
      if (token === this.activateToken && this.getActiveTab()?.id === tab.id && tab.mode === 'source') {
        source.focus();
      }
    }
  }

  private updateViewModeUI(mode: ViewMode): void {
    this.readerPane.hidden = mode !== 'reader';
    this.livePane.hidden = mode !== 'live';
    this.sourcePane.hidden = mode !== 'source';
    this.formatBar.hidden = mode !== 'live';

    const modeButtons = document.querySelectorAll<HTMLButtonElement>('[data-mode]');
    for (const btn of modeButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    }
    this.statusMode.textContent = MODE_LABELS[mode];
  }

  private handleContentChange(nextContent: string, origin: ViewMode): void {
    const tab = this.getActiveTab();
    if (!tab || tab.mode !== origin) return;
    tab.content = nextContent;
    const wasDirty = tab.dirty;
    tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;

    if (wasDirty !== tab.dirty) {
      this.renderTabs();
    }
    this.updateStatusBar(tab);
    if (this.settings.sidebarOpen && this.settings.sidebarTab === 'outline') {
      this.renderSidebar();
    }
  }

  private async openLocalMarkdownLink(
    targetPath: string,
    hash: string | null,
    basePath: string | null,
  ): Promise<void> {
    const resolved = await resolveLocalMarkdownPath(targetPath, basePath);
    if (!resolved) return;
    await this.openFilePath(resolved);
    if (hash) {
      this.readerView.scrollToSlug(hash);
    }
  }

  private async openFilePath(path: string): Promise<void> {
    const existing = this.tabs.find((t) => t.path === path);
    if (existing) {
      await this.activateTab(existing.id);
      return;
    }

    try {
      const content = await readMarkdownFile(path);
      const tab: TabDocument = {
        id: makeId(),
        title: basename(path),
        path,
        content,
        savedContent: content,
        dirty: false,
        externalChange: null,
        mode: 'reader',
        scrollTop: 0,
      };
      this.tabs.push(tab);
      this.syncWatchedFiles();
      await this.activateTab(tab.id);
    } catch (err) {
      window.alert(String(err));
    }
  }

  private async openFileDialog(): Promise<void> {
    const paths = await pickMarkdownFiles();
    for (const path of paths) {
      await this.openFilePath(path);
    }
  }

  private async openFolderDialog(): Promise<void> {
    const folder = await pickFolder();
    if (!folder) return;
    await this.loadFolder(folder);
    this.settings.sidebarTab = 'files';
    this.setSidebarOpen(true);
  }

  private async loadFolder(folder: string): Promise<void> {
    this.folderRoot = folder;
    this.expandedDirs.clear();
    this.folderTree = await listFolderTree(folder);
    void setWatchedFolder(folder);
    this.renderSidebar();
  }

  private syncWatchedFiles(): void {
    const paths = this.tabs
      .map((t) => t.path)
      .filter((p): p is string => Boolean(p));
    void setWatchedFiles(paths);
  }

  private async handleFsWatchEvent(event: FsWatchEvent): Promise<void> {
    if (event.changedFiles.length > 0) {
      const changedSet = new Set(event.changedFiles);
      for (const tab of this.tabs) {
        if (tab.path && changedSet.has(tab.path)) {
          this.scheduleDiskSync(tab);
        }
      }
    }

    if (event.changedImages.length > 0) {
      const invalidated = invalidateLocalImageCache(event.changedImages);
      if (invalidated) {
        const active = this.getActiveTab();
        if (active?.mode === 'reader') {
          await this.applyExternalContentToActiveView(active);
        } else if (active?.mode === 'live') {
          this.liveEditor?.refreshImages();
        }
      }
    }

    if (event.folderChanged && this.folderRoot) {
      try {
        this.folderTree = await listFolderTree(this.folderRoot);
        if (this.settings.sidebarOpen && this.settings.sidebarTab === 'files') {
          this.renderFileTree();
        }
      } catch {
        // Ignore transient errors if the root folder was temporarily unavailable
      }
    }
  }

  private scheduleDiskSync(tab: TabDocument): void {
    const prev = this.diskSyncQueues.get(tab.id) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(() => this.syncTabWithDisk(tab));
    this.diskSyncQueues.set(tab.id, next);
  }

  private async readDiskContentWithRetry(
    path: string,
    tab: Pick<TabDocument, 'content' | 'savedContent'>,
  ): Promise<{ missing: boolean; content: string | null }> {
    try {
      const content = await readMarkdownFile(path);
      if (isTransientEmptyDiskRead(tab, content)) {
        await new Promise((resolve) => window.setTimeout(resolve, 120));
        if (!(await fileExists(path))) {
          return { missing: true, content: null };
        }
        return { missing: false, content: await readMarkdownFile(path) };
      }
      return { missing: false, content };
    } catch {
      const existsNow = await fileExists(path);
      if (!existsNow) {
        await new Promise((resolve) => window.setTimeout(resolve, 150));
        if (!(await fileExists(path))) {
          return { missing: true, content: null };
        }
      } else {
        await new Promise((resolve) => window.setTimeout(resolve, 120));
      }

      try {
        return { missing: false, content: await readMarkdownFile(path) };
      } catch {
        const existsRetry = await fileExists(path);
        return { missing: !existsRetry, content: null };
      }
    }
  }

  private async syncTabWithDisk(tab: TabDocument): Promise<void> {
    if (!tab.path || !this.tabs.includes(tab)) return;
    if (this.savingTabIds.has(tab.id) || this.savingPaths.has(tab.path)) return;

    const targetPath = tab.path;
    const startEpoch = this.getTabSyncEpoch(tab.id);
    const { missing, content: diskContent } = await this.readDiskContentWithRetry(targetPath, tab);

    if (
      !this.tabs.includes(tab) ||
      tab.path !== targetPath ||
      this.savingTabIds.has(tab.id) ||
      this.savingPaths.has(targetPath) ||
      this.getTabSyncEpoch(tab.id) !== startEpoch
    ) {
      return;
    }
    if (!missing && diskContent === null) return;
    if (shouldIgnoreRecentSelfWrite(this.recentSelfWrites.get(targetPath), missing ? null : diskContent, Date.now())) {
      return;
    }

    const action = reconcileDiskUpdate(tab, missing ? null : diskContent);
    if (action.kind === 'noop') return;

    const isActive = tab.id === this.activeTabId;

    if (action.kind === 'mark-clean') {
      tab.savedContent = action.content;
      tab.dirty = false;
      tab.externalChange = null;
      this.renderTabs();
      if (isActive) {
        this.syncExternalBanner(tab);
        this.updateStatusBar(tab);
      }
      return;
    }

    if (action.kind === 'reload') {
      const hadBannerOrDirty = tab.dirty || tab.externalChange !== null;
      tab.content = action.content;
      tab.savedContent = action.content;
      tab.dirty = false;
      tab.externalChange = null;
      if (hadBannerOrDirty) {
        this.renderTabs();
      }
      if (isActive) {
        await this.applyExternalContentToActiveView(tab);
        this.syncExternalBanner(tab);
        this.updateStatusBar(tab);
        this.showTransientStatus('Actualizado desde disco');
        if (this.settings.sidebarOpen && this.settings.sidebarTab === 'outline') {
          this.renderSidebar();
        }
      }
      return;
    }

    if (action.kind === 'conflict') {
      if (tab.externalChange !== 'modified') {
        tab.externalChange = 'modified';
        this.renderTabs();
      }
      if (isActive) {
        this.syncExternalBanner(tab);
      }
      return;
    }

    if (action.kind === 'deleted') {
      tab.externalChange = 'deleted';
      tab.dirty = true;
      this.renderTabs();
      if (isActive) {
        this.syncExternalBanner(tab);
        this.updateStatusBar(tab);
      }
    }
  }

  private async applyExternalContentToActiveView(tab: TabDocument): Promise<void> {
    const scroller = this.getScrollContainer(tab.mode);
    const prevScroll = captureScrollSnapshot(scroller);

    if (tab.mode === 'reader') {
      await this.readerView.render(tab.content, tab.path);
    } else if (tab.mode === 'live') {
      const live = await this.ensureLiveEditor(tab.content, tab.path);
      live.setBasePath(tab.path);
      await live.setMarkdown(tab.content);
    } else {
      const source = await this.ensureSourceEditor();
      source.setValue(tab.content, true);
    }

    const updatedScroller = this.getScrollContainer(tab.mode);
    updatedScroller.scrollTop = computeRestoredScrollTop(
      prevScroll,
      updatedScroller.scrollHeight,
      updatedScroller.clientHeight,
    );
  }

  private async reloadActiveTabFromDisk(): Promise<void> {
    const tab = this.getActiveTab();
    if (!tab?.path) return;
    const targetPath = tab.path;
    const epoch = this.bumpTabSyncEpoch(tab.id);
    try {
      const content = await readMarkdownFile(targetPath);
      if (!this.tabs.includes(tab) || tab.path !== targetPath || this.getTabSyncEpoch(tab.id) !== epoch) {
        return;
      }
      tab.content = content;
      tab.savedContent = content;
      tab.dirty = false;
      tab.externalChange = null;
      this.renderTabs();
      if (this.getActiveTab()?.id === tab.id) {
        await this.applyExternalContentToActiveView(tab);
        this.syncExternalBanner(tab);
        this.updateStatusBar(tab);
        this.showTransientStatus('Recargado desde disco');
        if (this.settings.sidebarOpen && this.settings.sidebarTab === 'outline') {
          this.renderSidebar();
        }
      }
    } catch (err) {
      window.alert(String(err));
    }
  }

  private syncExternalBanner(tab: TabDocument | undefined): void {
    if (!tab || !tab.externalChange) {
      this.externalBanner.hidden = true;
      this.externalBanner.removeAttribute('data-kind');
      return;
    }

    this.externalBanner.hidden = false;
    this.externalBanner.setAttribute('data-kind', tab.externalChange);

    if (tab.externalChange === 'deleted') {
      this.externalBannerMsg.textContent = 'Este archivo fue movido o eliminado del disco.';
      this.externalBannerPrimary.textContent = 'Guardar de nuevo';
      this.externalBannerSecondary.textContent = 'Ocultar aviso';
    } else {
      this.externalBannerMsg.textContent =
        'El archivo cambió en el disco y tenés modificaciones sin guardar.';
      this.externalBannerPrimary.textContent = 'Recargar desde disco';
      this.externalBannerSecondary.textContent = 'Conservar cambios';
    }
  }

  private showTransientStatus(message: string): void {
    if (this.transientStatusTimer !== null) {
      window.clearTimeout(this.transientStatusTimer);
    }
    this.statusDirty.textContent = message;
    this.transientStatusTimer = window.setTimeout(() => {
      this.transientStatusTimer = null;
      const active = this.getActiveTab();
      if (active) {
        this.statusDirty.textContent = active.dirty ? '● Sin guardar' : 'Guardado';
      }
    }, 2200);
  }

  private async saveActiveTab(forceDialog = false): Promise<void> {
    const tab = this.getActiveTab();
    if (!tab || this.savingTabIds.has(tab.id)) return;
    this.savingTabIds.add(tab.id);
    this.bumpTabSyncEpoch(tab.id);
    let lockedPath: string | null = null;

    try {
      let contentToSave = tab.content;
      if (tab.mode === 'live') {
        const live = this.liveEditor ?? (this.liveEditorPromise ? await this.liveEditorPromise : null);
        if (live && this.getActiveTab()?.id === tab.id && tab.mode === 'live') {
          contentToSave = await live.getMarkdown();
        }
      } else if (tab.mode === 'source') {
        const source = this.sourceEditor ?? (this.sourceEditorPromise ? await this.sourceEditorPromise : null);
        if (source && this.getActiveTab()?.id === tab.id && tab.mode === 'source') {
          contentToSave = source.getValue();
        }
      }
      tab.content = contentToSave;

      const previousPath = tab.path;
      let targetPath = tab.path;
      if (!targetPath || forceDialog) {
        targetPath = await pickSavePath(tab.title);
        if (!targetPath) {
          if (this.tabs.includes(tab)) {
            tab.dirty = tab.externalChange === 'deleted' || tab.content !== tab.savedContent;
            this.renderTabs();
            if (this.getActiveTab()?.id === tab.id) {
              this.updateStatusBar(tab);
            }
          }
          return;
        }
      }

      if (!this.tabs.includes(tab)) return;
      if (this.getActiveTab()?.id === tab.id) {
        if (tab.mode === 'live' && this.liveEditor) {
          contentToSave = await this.liveEditor.getMarkdown();
        } else if (tab.mode === 'source' && this.sourceEditor) {
          contentToSave = this.sourceEditor.getValue();
        }
        tab.content = contentToSave;
      }

      lockedPath = targetPath;
      this.savingPaths.add(targetPath);
      this.bumpTabSyncEpoch(tab.id);

      await writeMarkdownFile(targetPath, contentToSave);
      this.recentSelfWrites.set(targetPath, { content: contentToSave, writtenAt: Date.now() });
      this.bumpTabSyncEpoch(tab.id);

      if (!this.tabs.includes(tab)) return;
      tab.path = targetPath;
      tab.title = basename(targetPath);
      tab.savedContent = contentToSave;
      tab.dirty = false;
      tab.externalChange = null;
      this.syncWatchedFiles();

      const isActive = this.getActiveTab()?.id === tab.id;
      if (isActive && tab.mode === 'live') {
        this.liveEditor?.setBasePath(tab.path);
      } else if (isActive && tab.mode === 'reader' && previousPath !== targetPath) {
        const scroller = this.getScrollContainer('reader');
        const prevScroll = captureScrollSnapshot(scroller);
        await this.readerView.render(tab.content, tab.path);
        scroller.scrollTop = computeRestoredScrollTop(
          prevScroll,
          scroller.scrollHeight,
          scroller.clientHeight,
        );
      }

      this.renderTabs();
      if (isActive) {
        this.clearTransientStatusTimer();
        this.syncExternalBanner(tab);
        this.updateStatusBar(tab);
      }
      if (this.folderRoot) {
        this.folderTree = await listFolderTree(this.folderRoot);
        this.renderSidebar();
      }
    } catch (err) {
      window.alert(String(err));
    } finally {
      if (lockedPath) {
        this.savingPaths.delete(lockedPath);
      }
      this.savingTabIds.delete(tab.id);
    }
  }

  private async closeTab(tabId: string): Promise<void> {
    const idx = this.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const tab = this.tabs[idx];

    if (tab.id === this.activeTabId) {
      this.flushTabFromActiveEditor(tab);
    }

    if (tab.dirty) {
      const ok = window.confirm(`"${tab.title}" tiene cambios sin guardar. ¿Cerrar de todas formas?`);
      if (!ok) return;
    }

    this.tabs.splice(idx, 1);
    this.diskSyncQueues.delete(tabId);
    this.tabSyncEpochs.delete(tabId);
    this.savingTabIds.delete(tabId);
    this.syncWatchedFiles();
    if (this.tabs.length === 0) {
      this.createBlankTab();
      return;
    }

    if (this.activeTabId === tabId) {
      const nextTab = this.tabs[Math.min(idx, this.tabs.length - 1)];
      await this.activateTab(nextTab.id);
    } else {
      this.renderTabs();
    }
  }

  private renderTabs(): void {
    const frag = document.createDocumentFragment();
    for (const tab of this.tabs) {
      const item = document.createElement('div');
      item.className = 'tab-item';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'doc-tab';
      btn.setAttribute('role', 'tab');
      const selected = tab.id === this.activeTabId;
      btn.setAttribute('aria-selected', String(selected));
      btn.title = tab.path ?? tab.title;

      const label = document.createElement('span');
      label.className = 'tab-label';
      label.textContent = tab.title;
      btn.append(label);

      if (tab.dirty || tab.externalChange !== null) {
        const dot = document.createElement('span');
        dot.className = tab.externalChange ? 'tab-dirty is-conflict' : 'tab-dirty';
        dot.setAttribute(
          'aria-label',
          tab.externalChange ? 'Cambio externo pendiente' : 'Sin guardar',
        );
        btn.append(dot);
      }

      btn.addEventListener('click', () => void this.activateTab(tab.id));

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'tab-close';
      closeBtn.setAttribute('aria-label', `Cerrar ${tab.title}`);
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void this.closeTab(tab.id);
      });

      item.append(btn, closeBtn);
      frag.append(item);

      if (selected) {
        queueMicrotask(() => {
          item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }
    }

    this.tablistEl.replaceChildren(frag);
  }

  private setSidebarOpen(open: boolean): void {
    this.settings.sidebarOpen = open;
    this.syncSidebarUI();
    if (open) {
      this.renderSidebar();
    }
  }

  private syncSidebarUI(): void {
    this.sidebarEl.hidden = !this.settings.sidebarOpen;
    this.btnSidebar.setAttribute('aria-pressed', String(this.settings.sidebarOpen));
    this.sideTabFiles.setAttribute('aria-selected', String(this.settings.sidebarTab === 'files'));
    this.sideTabOutline.setAttribute('aria-selected', String(this.settings.sidebarTab === 'outline'));
    this.btnNewInFolder.hidden = !(this.settings.sidebarTab === 'files' && this.folderRoot);
  }

  private renderSidebar(): void {
    this.syncSidebarUI();
    if (!this.settings.sidebarOpen) return;

    if (this.settings.sidebarTab === 'outline') {
      this.renderOutline();
    } else {
      this.renderFileTree();
    }
  }

  private renderOutline(): void {
    const tab = this.getActiveTab();
    const headings = tab ? extractHeadings(tab.content) : [];
    if (headings.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sidebar-empty';
      empty.textContent = 'Sin encabezados (#) en este documento.';
      this.sidebarBody.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    headings.forEach((h, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'outline-item';
      btn.style.paddingLeft = `${8 + (h.level - 1) * 14}px`;
      btn.textContent = h.text;
      btn.title = h.text;
      btn.addEventListener('click', () => {
        const current = this.getActiveTab();
        if (!current) return;
        if (current.mode === 'reader') {
          this.readerView.scrollToSlug(h.slug);
        } else if (current.mode === 'live') {
          void this.liveEditor?.scrollToSlug(h.slug, index);
        } else {
          this.sourceEditor?.scrollToLine(h.line);
        }
      });
      frag.append(btn);
    });
    this.sidebarBody.replaceChildren(frag);
  }

  private renderFileTree(): void {
    if (!this.folderRoot) {
      const empty = document.createElement('div');
      empty.className = 'sidebar-empty';
      const p = document.createElement('div');
      p.textContent = 'Abrí una carpeta para explorar sus archivos Markdown.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ui-btn';
      btn.textContent = 'Abrir carpeta';
      btn.addEventListener('click', () => void this.openFolderDialog());
      empty.append(p, btn);
      this.sidebarBody.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    const header = document.createElement('div');
    header.className = 'sidebar-folder-bar';
    header.textContent = basename(this.folderRoot);
    frag.append(header);

    if (this.folderTree.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sidebar-empty';
      empty.textContent = 'No se encontraron archivos .md o .txt en esta carpeta.';
      frag.append(empty);
    } else {
      this.appendTreeNodes(frag, this.folderTree, 0);
    }

    this.sidebarBody.replaceChildren(frag);
  }

  private appendTreeNodes(parent: DocumentFragment, nodes: TreeNode[], depth: number): void {
    const activePath = this.getActiveTab()?.path;
    for (const node of nodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tree-item';
      btn.style.paddingLeft = `${10 + depth * 14}px`;

      if (node.isDir) {
        const expanded = this.expandedDirs.has(node.path);
        btn.classList.add('is-dir');
        btn.textContent = `${expanded ? '▾' : '▸'} ${node.name}`;
        btn.addEventListener('click', () => {
          if (this.expandedDirs.has(node.path)) {
            this.expandedDirs.delete(node.path);
          } else {
            this.expandedDirs.add(node.path);
          }
          this.renderFileTree();
        });
        parent.append(btn);
        if (expanded) {
          this.appendTreeNodes(parent, node.children, depth + 1);
        }
      } else {
        if (node.path === activePath) {
          btn.classList.add('is-active');
        }
        btn.textContent = node.name;
        btn.title = node.path;
        btn.addEventListener('click', () => void this.openFilePath(node.path));
        parent.append(btn);
      }
    }
  }

  private async createNewFileInFolder(): Promise<void> {
    if (!this.folderRoot) return;
    const rawName = window.prompt('Nombre del nuevo archivo (ej: notas.md):', 'nuevo.md');
    if (!rawName) return;
    const fileName = rawName.endsWith('.md') || rawName.endsWith('.markdown') ? rawName : `${rawName}.md`;
    const sep = this.folderRoot.includes('\\') ? '\\' : '/';
    const fullPath = `${this.folderRoot}${sep}${fileName}`;

    try {
      await createMarkdownFile(fullPath);
      this.folderTree = await listFolderTree(this.folderRoot);
      this.renderFileTree();
      await this.openFilePath(fullPath);
      await this.setViewMode('live');
    } catch (err) {
      window.alert(String(err));
    }
  }

  private updateStatusBar(tab: TabDocument): void {
    this.statusPath.textContent = tab.path ?? tab.title;
    if (this.transientStatusTimer === null) {
      this.statusDirty.textContent = tab.dirty ? '● Sin guardar' : 'Guardado';
    }
    const stats = computeStats(tab.content);
    this.statusStats.textContent = `${stats.words} palabras · ${stats.chars} car. · ${stats.readingMinutes} min lectura`;
  }

  private syncAppearanceUI(): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-theme-option]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeOption === this.settings.theme));
    }
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-font-option]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.fontOption === this.settings.fontFamily));
    }
    this.fontSizeRange.value = String(this.settings.fontSize);
    this.fontSizeValue.textContent = String(this.settings.fontSize);
    this.widthRange.value = String(this.settings.docWidth);
    this.widthValue.textContent = String(this.settings.docWidth);
    this.opacitySection.hidden = !isGlassTheme(this.settings.theme);
    this.opacityRange.value = String(this.settings.glassOpacity);
    this.opacityValue.textContent = String(this.settings.glassOpacity);
  }

  private applyCurrentTypography(): void {
    applyTypography(
      this.settings.fontFamily,
      this.settings.fontSize,
      this.settings.docWidth,
      this.settings.glassOpacity,
      true,
    );
  }

  private openImageDialog(): void {
    this.imageSrcInput.value = '';
    this.imageAltInput.value = '';
    this.btnPickImage.hidden = !isTauriRuntime();
    this.imageDialog.showModal();
    this.imageSrcInput.focus();
  }

  private async insertImageIntoActiveTab(rawSrc: string, alt: string): Promise<void> {
    const src = normalizeImageHref(rawSrc);
    if (!src || !isSafeImageSrc(src)) return;

    let tab = this.getActiveTab();
    if (!tab) {
      this.createBlankTab();
      tab = this.getActiveTab();
    }
    if (!tab) return;

    if (tab.mode === 'source') {
      const source = await this.ensureSourceEditor();
      source.insertText(formatImageMarkdown(alt, src));
      return;
    }

    if (tab.mode === 'reader') {
      await this.setViewMode('live');
    }
    const live = await this.ensureLiveEditor(tab.content, tab.path);
    await live.insertImage(src, alt);
  }

  private toggleZenMode(): void {
    this.settings.zenMode = !this.settings.zenMode;
    document.documentElement.classList.toggle('zen-mode', this.settings.zenMode);
    this.btnZen.setAttribute('aria-pressed', String(this.settings.zenMode));
  }

  private bindEvents(): void {
    this.btnSidebar.addEventListener('click', () => this.setSidebarOpen(!this.settings.sidebarOpen));
    document.getElementById('btn-open-file')!.addEventListener('click', () => void this.openFileDialog());
    document.getElementById('btn-open-folder')!.addEventListener('click', () => void this.openFolderDialog());
    document.getElementById('btn-new-tab')!.addEventListener('click', () => this.createBlankTab());
    document.getElementById('btn-save')!.addEventListener('click', () => void this.saveActiveTab(false));
    this.btnZen.addEventListener('click', () => this.toggleZenMode());
    this.btnNewInFolder.addEventListener('click', () => void this.createNewFileInFolder());

    this.externalBannerPrimary.addEventListener('click', () => {
      const tab = this.getActiveTab();
      if (!tab) return;
      if (tab.externalChange === 'deleted') {
        void this.saveActiveTab(false);
      } else if (tab.externalChange === 'modified') {
        void this.reloadActiveTabFromDisk();
      }
    });

    this.externalBannerSecondary.addEventListener('click', () => {
      const tab = this.getActiveTab();
      if (!tab) return;
      tab.externalChange = null;
      this.syncExternalBanner(tab);
      this.renderTabs();
    });

    this.sideTabFiles.addEventListener('click', () => {
      this.settings.sidebarTab = 'files';
      this.renderSidebar();
    });
    this.sideTabOutline.addEventListener('click', () => {
      this.settings.sidebarTab = 'outline';
      this.renderSidebar();
    });

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as ViewMode;
        void this.setViewMode(mode);
      });
    }

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-format]')) {
      btn.addEventListener('click', () => {
        const rawAction = btn.dataset.format;
        if (rawAction === 'image') {
          this.openImageDialog();
          return;
        }
        const action = rawAction as FormatAction;
        const tab = this.getActiveTab();
        void this.ensureLiveEditor(tab?.content ?? '', tab?.path ?? null).then((live) => live.runFormat(action));
      });
    }

    this.btnPickImage.addEventListener('click', async () => {
      const picked = await pickImageFile();
      if (!picked) return;
      const relOrAbs = makeRelativeImagePath(picked, this.getActiveTab()?.path ?? null);
      this.imageSrcInput.value = relOrAbs;
      if (!this.imageAltInput.value.trim()) {
        this.imageAltInput.value = defaultAltFromPath(picked);
      }
      this.imageAltInput.focus();
    });

    this.btnCancelImage.addEventListener('click', () => {
      this.imageDialog.close();
    });

    this.imageDialog.addEventListener('click', (event) => {
      if (event.target === this.imageDialog) {
        this.imageDialog.close();
      }
    });

    this.imageDialogForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const src = this.imageSrcInput.value.trim();
      const alt = this.imageAltInput.value.trim();
      this.imageDialog.close();
      if (src) {
        void this.insertImageIntoActiveTab(src, alt);
      }
    });

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-theme-option]')) {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.themeOption as ThemeMode;
        this.settings.theme = theme;
        applyTheme(theme, true);
        void setWindowGlass(theme);
        this.sourceEditor?.setDarkTheme(resolveEffectiveDark(theme));
        this.syncAppearanceUI();
      });
    }

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-font-option]')) {
      btn.addEventListener('click', () => {
        this.settings.fontFamily = btn.dataset.fontOption as FontFamily;
        this.applyCurrentTypography();
        this.syncAppearanceUI();
      });
    }

    this.fontSizeRange.addEventListener('input', () => {
      this.settings.fontSize = Number(this.fontSizeRange.value);
      this.applyCurrentTypography();
      this.fontSizeValue.textContent = String(this.settings.fontSize);
    });

    this.widthRange.addEventListener('input', () => {
      this.settings.docWidth = Number(this.widthRange.value);
      this.applyCurrentTypography();
      this.widthValue.textContent = String(this.settings.docWidth);
    });

    this.opacityRange.addEventListener('input', () => {
      this.settings.glassOpacity = Number(this.opacityRange.value);
      this.applyCurrentTypography();
      this.opacityValue.textContent = String(this.settings.glassOpacity);
    });

    // Window controls
    document.getElementById('win-min')!.addEventListener('click', () => void minimizeWindow());
    document.getElementById('win-max')!.addEventListener('click', () => void toggleMaximizeWindow());
    document.getElementById('win-close')!.addEventListener('click', () => void closeWindow());

    // Keyboard shortcuts
    window.addEventListener('keydown', (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) {
        if (event.key === 'Escape' && this.settings.zenMode) {
          this.toggleZenMode();
        }
        return;
      }

      const key = event.key.toLowerCase();
      if (event.repeat && (key === 's' || key === 'n' || key === 'o' || key === 'w' || key === '1' || key === '2' || key === '3')) {
        event.preventDefault();
        return;
      }
      if (key === 'n') {
        event.preventDefault();
        this.createBlankTab();
      } else if (key === 'o' && event.shiftKey) {
        event.preventDefault();
        void this.openFolderDialog();
      } else if (key === 'o') {
        event.preventDefault();
        void this.openFileDialog();
      } else if (key === 's' && event.shiftKey) {
        event.preventDefault();
        void this.saveActiveTab(true);
      } else if (key === 's') {
        event.preventDefault();
        void this.saveActiveTab(false);
      } else if (key === 'w') {
        event.preventDefault();
        if (this.activeTabId) void this.closeTab(this.activeTabId);
      } else if (key === 'b' && !event.shiftKey) {
        const activeTab = this.getActiveTab();
        if (activeTab?.mode !== 'live' || event.altKey) {
          event.preventDefault();
          this.setSidebarOpen(!this.settings.sidebarOpen);
        }
      } else if (key === '\\') {
        event.preventDefault();
        this.setSidebarOpen(!this.settings.sidebarOpen);
      } else if (key === 'z' && event.shiftKey) {
        event.preventDefault();
        this.toggleZenMode();
      } else if (key === '1') {
        event.preventDefault();
        void this.setViewMode('reader');
      } else if (key === '2') {
        event.preventDefault();
        void this.setViewMode('live');
      } else if (key === '3') {
        event.preventDefault();
        void this.setViewMode('source');
      }
    });

    // Tab arrow navigation
    this.tablistEl.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const tabButtons = Array.from(this.tablistEl.querySelectorAll<HTMLButtonElement>('.doc-tab'));
      const currentIdx = tabButtons.findIndex((b) => b === document.activeElement);
      if (currentIdx === -1 || tabButtons.length < 2) return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const targetBtn = tabButtons[(currentIdx + delta + tabButtons.length) % tabButtons.length];
      targetBtn.focus();
      targetBtn.click();
    });

    void onDragDropFiles(async (paths) => {
      const mdPaths = paths.filter((p) => /\.(md|markdown|mdx|txt)$/i.test(p));
      const imgPaths = paths.filter((p) => isImageFilePath(p));

      for (const path of mdPaths) {
        await this.openFilePath(path);
      }
      for (const path of imgPaths) {
        const relOrAbs = makeRelativeImagePath(path, this.getActiveTab()?.path ?? null);
        await this.insertImageIntoActiveTab(relOrAbs, defaultAltFromPath(path));
      }
    });
  }
}

const app = new MarkleafApp();
void app.start();
