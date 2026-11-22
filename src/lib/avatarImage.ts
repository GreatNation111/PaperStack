export const AVATAR_EDGE = 512;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export interface CropPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), type, quality);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not read that photo. Try a JPEG or PNG.'));
    image.src = src;
  });
}

/**
 * Draws the cropped region into a 512×512 canvas and encodes WebP, falling
 * back to JPEG when the browser cannot encode WebP. Output stays under 2 MB.
 */
export async function renderAvatarBlob(imageSrc: string, crop: CropPixels): Promise<Blob> {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_EDGE;
  canvas.height = AVATAR_EDGE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare that photo.');

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    crop.x,
    crop.y,
    Math.max(1, crop.width),
    Math.max(1, crop.height),
    0,
    0,
    AVATAR_EDGE,
    AVATAR_EDGE,
  );

  const webp = await canvasToBlob(canvas, 'image/webp', 0.82);
  if (webp && webp.type === 'image/webp' && webp.size > 0 && webp.size <= AVATAR_MAX_BYTES) {
    return webp;
  }

  let quality = 0.86;
  let jpeg = await canvasToBlob(canvas, 'image/jpeg', quality);
  while (jpeg && jpeg.size > 700 * 1024 && quality > 0.55) {
    quality -= 0.1;
    jpeg = await canvasToBlob(canvas, 'image/jpeg', quality);
  }
  if (!jpeg || jpeg.size === 0) throw new Error('Could not compress that photo.');
  if (jpeg.size > AVATAR_MAX_BYTES) {
    throw new Error('That photo is still too large. Try a different one.');
  }
  return jpeg;
}
