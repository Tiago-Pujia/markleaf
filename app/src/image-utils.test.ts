import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import {
  defaultAltFromPath,
  formatImageMarkdown,
  getCachedLocalImageUrl,
  inferImageMime,
  invalidateLocalImageCache,
  isImageFilePath,
  isSafeImageSrc,
  makeRelativeImagePath,
  resolveLocalImageUrl,
} from './image-utils';
import { ReaderView } from './reader-view';

afterEach(() => {
  clearMocks();
  vi.restoreAllMocks();
});

describe('image-utils', () => {
  it('validates safe vs unsafe image sources', () => {
    expect(isSafeImageSrc('./imagenes/foto.png')).toBe(true);
    expect(isSafeImageSrc('/icon.svg')).toBe(true);
    expect(isSafeImageSrc('https://example.com/pic.webp')).toBe(true);
    expect(isSafeImageSrc('file:///home/user/pic.jpg')).toBe(true);
    expect(isSafeImageSrc('C:\\Users\\tiago\\pic.png')).toBe(true);
    expect(isSafeImageSrc('data:image/png;base64,iVBORw0KGgo=')).toBe(true);

    expect(isSafeImageSrc('')).toBe(false);
    expect(isSafeImageSrc('javascript:alert(1)')).toBe(false);
    expect(isSafeImageSrc('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeImageSrc('data:text/html,<script>alert(1)</script>')).toBe(false);
  });

  it('computes relative paths against the active document directory', () => {
    expect(makeRelativeImagePath('/home/tiago/notas/img/foto.png', '/home/tiago/notas/doc.md')).toBe(
      './img/foto.png',
    );
    expect(makeRelativeImagePath('/home/tiago/assets/logo.svg', '/home/tiago/notas/sub/doc.md')).toBe(
      '../../assets/logo.svg',
    );
    expect(makeRelativeImagePath('/tmp/otra.png', '/home/tiago/notas/doc.md')).toBe('/tmp/otra.png');
    expect(makeRelativeImagePath('/home/tiago/foto.png', null)).toBe('/home/tiago/foto.png');
  });

  it('formats Markdown image syntax and detects image extensions', () => {
    expect(formatImageMarkdown('Mi foto', './img/foto.png')).toBe('![Mi foto](./img/foto.png)');
    expect(formatImageMarkdown('Con espacios', './mi foto.png')).toBe('![Con espacios](<./mi foto.png>)');
    expect(defaultAltFromPath('./assets/mi-captura_01.png')).toBe('mi captura 01');
    expect(isImageFilePath('/tmp/foto.webp')).toBe(true);
    expect(isImageFilePath('/tmp/nota.md')).toBe(false);
  });

  it('infers MIME type from extension or binary magic bytes', () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer;
    expect(inferImageMime('sin-extension', pngBytes)).toBe('image/png');
    expect(inferImageMime('/icon.svg?v=2', new ArrayBuffer(0))).toBe('image/svg+xml');
  });

  it('resolves local images in ReaderView via Tauri IPC without mutating external URLs', async () => {
    const createObjectUrlSpy = vi.fn(() => 'blob:tauri://localhost/mock-image-1');
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectUrlSpy,
      configurable: true,
      writable: true,
    });

    const mockBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer;
    mockIPC((cmd, args) => {
      if (cmd === 'read_local_image') {
        const payload = args as { src: string; basePath: string | null };
        if (payload.src === './captura.png' && payload.basePath === '/home/tiago/notas/doc.md') {
          return mockBytes;
        }
      }
      throw new Error(`Unexpected IPC: ${cmd}`);
    });

    const resolved = await resolveLocalImageUrl('./captura.png', '/home/tiago/notas/doc.md');
    expect(resolved).toBe('blob:tauri://localhost/mock-image-1');

    const container = document.createElement('div');
    const view = new ReaderView({
      container,
      onMarkdownChange: () => {},
    });

    await view.render(
      '![Local](./captura.png)\n\n![Remota](https://example.com/a.png)',
      '/home/tiago/notas/doc.md',
    );

    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0].getAttribute('src')).toBe('blob:tauri://localhost/mock-image-1');
    expect(imgs[0].getAttribute('alt')).toBe('Local');
    expect(imgs[1].getAttribute('src')).toBe('https://example.com/a.png');
  });

  it('delegates relative .md links in ReaderView to onOpenLocalLink with hash', async () => {
    const onOpenLocalLink = vi.fn();
    const container = document.createElement('div');
    const view = new ReaderView({
      container,
      onMarkdownChange: () => {},
      onOpenLocalLink,
    });

    await view.render('[Ir a guía](./guia.md#seccion)', '/home/tiago/notas/readme.md');
    const link = container.querySelector('a')!;
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(onOpenLocalLink).toHaveBeenCalledWith('./guia.md', 'seccion', '/home/tiago/notas/readme.md');
  });

  it('invalidates cached local image URLs matching modified image filenames', async () => {
    const createObjectUrlSpy = vi.fn(() => 'blob:tauri://localhost/mock-image-cache');
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectUrlSpy,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });

    const mockBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;
    mockIPC((cmd) => {
      if (cmd === 'read_local_image') {
        return mockBytes;
      }
      throw new Error(`Unexpected IPC: ${cmd}`);
    });

    await resolveLocalImageUrl('./diagrama.png', '/home/tiago/notas/doc.md');
    expect(getCachedLocalImageUrl('./diagrama.png', '/home/tiago/notas/doc.md')).toBe(
      'blob:tauri://localhost/mock-image-cache',
    );

    expect(invalidateLocalImageCache(['/home/tiago/notas/otro.png'])).toBe(false);
    expect(getCachedLocalImageUrl('./diagrama.png', '/home/tiago/notas/doc.md')).toBe(
      'blob:tauri://localhost/mock-image-cache',
    );

    expect(invalidateLocalImageCache(['/home/tiago/notas/diagrama.png'])).toBe(true);
    expect(getCachedLocalImageUrl('./diagrama.png', '/home/tiago/notas/doc.md')).toBeNull();
  });
});
