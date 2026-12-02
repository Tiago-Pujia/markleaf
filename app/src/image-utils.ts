import { isTauriRuntime, readLocalImage } from './tauri-bridge';

export const IMAGE_FILE_REGEX = /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico|jfif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
};

const resolvedUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

export function isImageFilePath(filePath: string): boolean {
  return IMAGE_FILE_REGEX.test(filePath.trim());
}

export function normalizeImageHref(href: string): string {
  const trimmed = href.trim();
  if (trimmed.startsWith('<') && trimmed.endsWith('>') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function isRemoteOrInlineUrl(src: string): boolean {
  return /^(https?:|data:|blob:)/i.test(src.trim());
}

export function isSafeImageSrc(src: string): boolean {
  const clean = normalizeImageHref(src);
  if (!clean) return false;

  if (/^[a-z]:[\\/]/i.test(clean)) {
    return true;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) {
    if (/^(https?:|blob:|file:)/i.test(clean)) {
      return true;
    }
    return /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)(?:;|,)/i.test(
      clean,
    );
  }

  return true;
}

export function inferImageMime(src: string, bytes: ArrayBuffer): string {
  const cleanPath = normalizeImageHref(src).split(/[?#]/)[0] ?? '';
  const extMatch = cleanPath.match(/\.([a-z0-9]+)$/i);
  if (extMatch) {
    const ext = extMatch[1].toLowerCase();
    if (ext in MIME_BY_EXT) {
      return MIME_BY_EXT[ext];
    }
  }

  const head = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 32));
  if (head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
    return 'image/png';
  }
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'image/jpeg';
  }
  if (head.length >= 4 && head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38) {
    return 'image/gif';
  }
  if (
    head.length >= 12 &&
    head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
    head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
  ) {
    return 'image/webp';
  }
  const textHead = new TextDecoder().decode(head).trimStart().toLowerCase();
  if (textHead.startsWith('<svg') || textHead.startsWith('<?xml')) {
    return 'image/svg+xml';
  }

  return 'application/octet-stream';
}

export function makeRelativeImagePath(imagePath: string, docPath: string | null): string {
  if (!docPath) return imagePath;

  const normImg = imagePath.replace(/\\/g, '/');
  const normDoc = docPath.replace(/\\/g, '/');
  const lastSlash = normDoc.lastIndexOf('/');
  if (lastSlash === -1) return imagePath;
  const docDir = normDoc.slice(0, lastSlash);

  const imgParts = normImg.split('/').filter(Boolean);
  const docParts = docDir.split('/').filter(Boolean);
  if (imgParts.length === 0 || docParts.length === 0) return imagePath;

  // Different Windows drives cannot be made relative
  const imgDrive = /^[a-z]:$/i.test(imgParts[0]) ? imgParts[0].toLowerCase() : '';
  const docDrive = /^[a-z]:$/i.test(docParts[0]) ? docParts[0].toLowerCase() : '';
  if (imgDrive !== docDrive) return imagePath;

  let common = 0;
  while (common < imgParts.length && common < docParts.length) {
    const a = imgDrive && common === 0 ? imgParts[common].toLowerCase() : imgParts[common];
    const b = docDrive && common === 0 ? docParts[common].toLowerCase() : docParts[common];
    if (a !== b) break;
    common += 1;
  }

  // Require at least one shared directory/drive segment before relativizing
  if (common === 0 || (imgDrive && common < 2)) {
    return imagePath;
  }

  const upCount = docParts.length - common;
  if (upCount > 3) {
    return imagePath;
  }

  const rest = imgParts.slice(common);
  if (rest.length === 0) return imagePath;

  if (upCount === 0) {
    return `./${rest.join('/')}`;
  }
  return `${'../'.repeat(upCount)}${rest.join('/')}`;
}

export function formatImageMarkdown(alt: string, src: string): string {
  const cleanAlt = alt.replace(/[\r\n\]]+/g, ' ').trim();
  const cleanSrc = normalizeImageHref(src);
  const formattedSrc = /\s/.test(cleanSrc) ? `<${cleanSrc}>` : cleanSrc;
  return `![${cleanAlt}](${formattedSrc})`;
}

export function defaultAltFromPath(src: string): string {
  const clean = normalizeImageHref(src).split(/[?#]/)[0] ?? '';
  const parts = clean.split(/[\\/]/);
  const file = parts[parts.length - 1] ?? '';
  return file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

function makeCacheKey(src: string, basePath: string | null): string {
  return `${basePath ?? ''}::${normalizeImageHref(src)}`;
}

export function getCachedLocalImageUrl(src: string, basePath: string | null): string | null {
  return resolvedUrlCache.get(makeCacheKey(src, basePath)) ?? null;
}

function basenameLower(rawPath: string): string {
  const clean = normalizeImageHref(rawPath).split(/[?#]/)[0] ?? '';
  const parts = clean.split(/[\\/]/);
  return (parts[parts.length - 1] ?? '').toLowerCase();
}

export function invalidateLocalImageCache(changedPaths?: string[]): boolean {
  if (resolvedUrlCache.size === 0) return false;

  if (!changedPaths || changedPaths.length === 0) {
    for (const blobUrl of resolvedUrlCache.values()) {
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    }
    resolvedUrlCache.clear();
    return true;
  }

  const changedNames = new Set(changedPaths.map(basenameLower).filter(Boolean));
  let removed = false;
  for (const [key, blobUrl] of resolvedUrlCache.entries()) {
    const sepIdx = key.indexOf('::');
    const srcPart = sepIdx === -1 ? key : key.slice(sepIdx + 2);
    if (changedNames.has(basenameLower(srcPart))) {
      resolvedUrlCache.delete(key);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      removed = true;
    }
  }
  return removed;
}

export async function resolveLocalImageUrl(
  src: string,
  basePath: string | null,
): Promise<string | null> {
  const clean = normalizeImageHref(src);
  if (!isTauriRuntime() || !isSafeImageSrc(clean) || isRemoteOrInlineUrl(clean)) {
    return null;
  }

  const key = makeCacheKey(clean, basePath);
  const cached = resolvedUrlCache.get(key);
  if (cached) return cached;

  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const bytes = await readLocalImage(clean, basePath);
      const mime = inferImageMime(clean, bytes);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      resolvedUrlCache.set(key, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, task);
  return task;
}
