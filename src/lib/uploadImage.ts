import { supabase } from './supabase';
import { validateImageFile } from './fileValidation';

const BUCKET = 'product-images';
const ONE_YEAR = '31536000';
const THUMB_WIDTH = 400;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Resize and compress. Browsers that cannot encode WebP (Safari) silently return
 * a PNG several MB in size, so fall back to JPEG there.
 */
async function compressImage(file: File, maxWidth: number, quality = 0.8): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new window.Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = url;
    });

    const scale = Math.min(maxWidth / img.width, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webp = await canvasToBlob(canvas, 'image/webp', quality);
    if (webp?.type === 'image/webp') return webp;

    // JPEG has no transparency: put white behind the image instead of black.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (!jpeg) throw new Error('Image compression failed');
    return jpeg;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The single way images get into storage: compressed, cached for a year, with a
 * 400px thumbnail at thumbnails/<same path>. Returns the public URL.
 */
export async function uploadImage(file: File, folder = '', maxWidth = 1200): Promise<string> {
  const validation = validateImageFile(file);
  if (!validation.valid) throw new Error(validation.error);

  const full = await compressImage(file, maxWidth);
  const ext = full.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder ? `${folder}/` : ''}${crypto.randomUUID()}.${ext}`;
  const bucket = supabase.storage.from(BUCKET);

  const { error } = await bucket.upload(path, full, { contentType: full.type, cacheControl: ONE_YEAR });
  if (error) throw error;

  try {
    const thumb = await compressImage(file, THUMB_WIDTH);
    await bucket.upload(`thumbnails/${path}`, thumb, { contentType: thumb.type, cacheControl: ONE_YEAR });
  } catch {
    // Thumbnail is best-effort — the full image still works
  }

  return bucket.getPublicUrl(path).data.publicUrl;
}
