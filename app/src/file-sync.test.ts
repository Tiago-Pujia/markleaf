import { describe, expect, it } from 'vitest';
import { computeRestoredScrollTop, reconcileDiskUpdate } from './file-sync';

describe('file-sync', () => {
  it('reloads automatically when tab is clean and disk content changed', () => {
    const action = reconcileDiskUpdate(
      {
        content: '# Inicial',
        savedContent: '# Inicial',
        dirty: false,
        externalChange: null,
      },
      '# Actualizado',
    );
    expect(action).toEqual({ kind: 'reload', content: '# Actualizado' });
  });

  it('ignores no-op notifications matching current clean content', () => {
    const action = reconcileDiskUpdate(
      {
        content: '# Igual',
        savedContent: '# Igual',
        dirty: false,
        externalChange: null,
      },
      '# Igual',
    );
    expect(action).toEqual({ kind: 'noop' });
  });

  it('flags conflict instead of overwriting when tab has unsaved local edits', () => {
    const action = reconcileDiskUpdate(
      {
        content: '# Editado local',
        savedContent: '# Inicial',
        dirty: true,
        externalChange: null,
      },
      '# Modificado por otro programa',
    );
    expect(action).toEqual({ kind: 'conflict' });
  });

  it('clears dirty state if disk matches unsaved local content', () => {
    const action = reconcileDiskUpdate(
      {
        content: '# Editado igual',
        savedContent: '# Inicial',
        dirty: true,
        externalChange: 'modified',
      },
      '# Editado igual',
    );
    expect(action).toEqual({ kind: 'mark-clean', content: '# Editado igual' });
  });

  it('ignores no-op touch when dirty tab still matches savedContent on disk', () => {
    const action = reconcileDiskUpdate(
      {
        content: '# Editado local',
        savedContent: '# Inicial',
        dirty: true,
        externalChange: null,
      },
      '# Inicial',
    );
    expect(action).toEqual({ kind: 'noop' });
  });

  it('marks file as deleted when missing on disk and avoids duplicate prompts', () => {
    const first = reconcileDiskUpdate(
      {
        content: '# Nota',
        savedContent: '# Nota',
        dirty: false,
        externalChange: null,
      },
      null,
    );
    expect(first).toEqual({ kind: 'deleted' });

    const repeated = reconcileDiskUpdate(
      {
        content: '# Nota',
        savedContent: '# Nota',
        dirty: true,
        externalChange: 'deleted',
      },
      null,
    );
    expect(repeated).toEqual({ kind: 'noop' });
  });

  it('restores reading position and tails growing files when scrolled to bottom', () => {
    // Mid-document: preserves scrollTop even when document grows
    expect(
      computeRestoredScrollTop(
        { scrollTop: 320, scrollHeight: 1200, clientHeight: 500 },
        1800,
        500,
      ),
    ).toBe(320);

    // At bottom: follows newly appended content
    expect(
      computeRestoredScrollTop(
        { scrollTop: 690, scrollHeight: 1200, clientHeight: 500 },
        1800,
        500,
      ),
    ).toBe(1300);

    // Document shrunk: clamps to new maximum scrollTop
    expect(
      computeRestoredScrollTop(
        { scrollTop: 650, scrollHeight: 1200, clientHeight: 500 },
        700,
        500,
      ),
    ).toBe(200);
  });
});
