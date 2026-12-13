import type { ExternalFileChange } from './types';

export interface SyncableTabState {
  content: string;
  savedContent: string;
  dirty: boolean;
  externalChange: ExternalFileChange;
}

export type DiskSyncAction =
  | { kind: 'noop' }
  | { kind: 'reload'; content: string }
  | { kind: 'mark-clean'; content: string }
  | { kind: 'conflict' }
  | { kind: 'deleted' };

export interface ScrollSnapshot {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export function reconcileDiskUpdate(
  tab: SyncableTabState,
  diskContent: string | null,
): DiskSyncAction {
  if (diskContent === null) {
    if (tab.externalChange === 'deleted' && tab.dirty) {
      return { kind: 'noop' };
    }
    return { kind: 'deleted' };
  }

  if (!tab.dirty) {
    if (diskContent === tab.content) {
      return tab.externalChange ? { kind: 'mark-clean', content: diskContent } : { kind: 'noop' };
    }
    return { kind: 'reload', content: diskContent };
  }

  if (diskContent === tab.content) {
    return { kind: 'mark-clean', content: diskContent };
  }

  if (diskContent === tab.savedContent && tab.externalChange !== 'deleted') {
    return { kind: 'noop' };
  }

  return { kind: 'conflict' };
}

export interface RecentSelfWrite {
  content: string;
  writtenAt: number;
}

export const SELF_WRITE_ECHO_WINDOW_MS = 1500;

export function isTransientEmptyDiskRead(
  tab: Pick<SyncableTabState, 'content' | 'savedContent'>,
  diskContent: string,
): boolean {
  return diskContent.length === 0 && (tab.content.length > 0 || tab.savedContent.length > 0);
}

export function shouldIgnoreRecentSelfWrite(
  recent: RecentSelfWrite | undefined,
  diskContent: string | null,
  nowMs: number,
): boolean {
  if (!recent || diskContent === null) return false;
  if (nowMs - recent.writtenAt > SELF_WRITE_ECHO_WINDOW_MS) return false;
  return diskContent === recent.content;
}

export function captureScrollSnapshot(el: HTMLElement): ScrollSnapshot {
  return {
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  };
}

export function computeRestoredScrollTop(
  prev: ScrollSnapshot,
  nextScrollHeight: number,
  nextClientHeight: number,
): number {
  const maxPrev = Math.max(0, prev.scrollHeight - prev.clientHeight);
  const maxNext = Math.max(0, nextScrollHeight - nextClientHeight);
  const wasAtBottom = prev.scrollTop > 0 && maxPrev > 0 && prev.scrollTop >= maxPrev - 24;

  if (wasAtBottom && nextScrollHeight > prev.scrollHeight) {
    return maxNext;
  }
  return Math.max(0, Math.min(prev.scrollTop, maxNext));
}
