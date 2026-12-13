import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import type { FsWatchEvent, ThemeMode, TreeNode } from './types';

export interface CliStartup {
  files: string[];
  folder: string | null;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function readMarkdownFile(path: string): Promise<string> {
  return invoke<string>('read_markdown_file', { path });
}

export async function fileExists(path: string): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>('file_exists', { path });
}

export async function setWatchedFiles(paths: string[]): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>('set_watched_files', { paths });
}

export async function setWatchedFolder(root: string | null): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>('set_watched_folder', { root });
}

export async function onFsWatchEvent(handler: (event: FsWatchEvent) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return listen<FsWatchEvent>('fs-watch-event', (event) => {
    handler(event.payload);
  });
}

export async function onSingleInstanceOpen(
  handler: (payload: CliStartup) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return listen<CliStartup>('single-instance-open', (event) => {
    handler(event.payload);
  });
}

export async function resolveLocalMarkdownPath(
  target: string,
  basePath: string | null,
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string>('resolve_local_markdown_path', { target, basePath });
  } catch {
    return null;
  }
}

export async function readLocalImage(src: string, basePath: string | null): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>('read_local_image', { src, basePath });
}

export async function writeMarkdownFile(path: string, content: string): Promise<void> {
  return invoke<void>('write_markdown_file', { path, content });
}

export async function createMarkdownFile(path: string): Promise<void> {
  return invoke<void>('create_markdown_file', { path });
}

export async function listFolderTree(root: string): Promise<TreeNode[]> {
  return invoke<TreeNode[]>('list_folder_tree', { root });
}

export async function getCliStartup(): Promise<CliStartup> {
  if (!isTauriRuntime()) {
    return { files: [], folder: null };
  }
  return invoke<CliStartup>('get_cli_startup');
}

export async function setWindowGlass(mode: ThemeMode): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>('set_window_glass', { mode });
}

export async function pickMarkdownFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    title: 'Abrir archivo Markdown',
    multiple: true,
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdx', 'txt'] },
    ],
  });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function pickImageFile(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: 'Seleccionar imagen',
    multiple: false,
    filters: [
      {
        name: 'Imágenes',
        extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico', 'jfif'],
      },
    ],
  });
  return typeof selected === 'string' ? selected : null;
}

export async function pickFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    title: 'Abrir carpeta',
    directory: true,
    multiple: false,
  });
  return typeof selected === 'string' ? selected : null;
}

export async function pickSavePath(defaultName?: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const path = await save({
    title: 'Guardar archivo Markdown',
    defaultPath: defaultName,
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'txt'] },
    ],
  });
  return path ?? null;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().toggleMaximize();
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}

export async function syncWindowMaximized(onChange: (maximized: boolean) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const win = getCurrentWindow();
  onChange(await win.isMaximized());
  return win.onResized(async () => {
    onChange(await win.isMaximized());
  });
}

export async function onDragDropFiles(handler: (paths: string[]) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisten = await getCurrentWindow().onDragDropEvent((event) => {
    if (event.payload.type === 'drop') {
      handler(event.payload.paths);
    }
  });
  return unlisten;
}
