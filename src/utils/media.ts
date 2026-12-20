import { PRODUCT_LIMITS } from '../../shared/types';

/**
 * Resizes and compresses an uploaded image client-side via <canvas>.
 * Re-encoding through canvas also strips EXIF/GPS camera metadata for recipient privacy.
 */
export async function optimizeAndStripExifImage(
  file: File,
  maxDimension: number = 1800,
  quality: number = 0.85
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  const lowerName = file.name.toLowerCase();
  if (
    file.type === 'image/svg+xml' ||
    lowerName.endsWith('.svg') ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm')
  ) {
    throw new Error('SVG and HTML files are not permitted for security reasons.');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP photograph.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = bitmapUrl;
    });

    let targetWidth = img.naturalWidth;
    let targetHeight = img.naturalHeight;
    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      const ratio = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
      targetWidth = Math.max(1, Math.round(targetWidth * ratio));
      targetHeight = Math.max(1, Math.round(targetHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode compressed image.'))),
        outMime,
        outMime === 'image/jpeg' ? quality : undefined
      );
    });

    if (blob.size > PRODUCT_LIMITS.MAX_IMAGE_BYTES) {
      // Retry with lower JPEG quality
      const smaller = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Image still exceeds 5 MB limit.'))),
          'image/jpeg',
          0.68
        );
      });
      if (smaller.size > PRODUCT_LIMITS.MAX_IMAGE_BYTES) {
        throw new Error('Image exceeds the 5 MB limit even after compression.');
      }
      return { blob: smaller, mimeType: 'image/jpeg', width: targetWidth, height: targetHeight };
    }

    return { blob, mimeType: outMime, width: targetWidth, height: targetHeight };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
