import {
  DEFAULT_QUAD,
  computeOutputSize,
  detectPageQuadFromGray,
  validateQuad,
  warpPerspective,
  type DetectionConfidence,
  type NormPoint,
  type NormQuad,
} from './scannerMath.ts';

export type EnhancementMode = 'original' | 'color_enhanced' | 'grayscale' | 'bw_high_contrast';

export type Point2D = NormPoint;
export type QuadCorners = NormQuad;

export type PageStatus = 'detecting' | 'ready' | 'error';

export interface ScannedPageItem {
  id: string;
  /** Original, untouched source image. Never modified so the page can always be re-processed or retaken. */
  sourceFile: File;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
  corners: QuadCorners;
  enhancement: EnhancementMode;
  /** Whether auto-detection was confident. 'low' means the admin should verify the corners manually. */
  detection?: DetectionConfidence | 'manual';
  status?: PageStatus;
  error?: string;
  ocrText?: string;
  ocrLoading?: boolean;
}

const MAX_SOURCE_EDGE = 3200;

async function loadSourceToCanvas(file: Blob, maxEdge = MAX_SOURCE_EDGE) {
  if (typeof createImageBitmap !== 'function') {
    throw new Error('This browser cannot process images (createImageBitmap is unavailable).');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be read. It may be corrupted or in an unsupported format (e.g. HEIC on an old browser).');
  }
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not create a processing canvas.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { canvas, ctx, width, height };
}

/**
 * Best-effort automatic page detection. NEVER treat the result as authoritative: when confidence is
 * 'low' the UI asks the admin to check the corners manually.
 */
export async function detectDocumentQuad(file: File): Promise<{ corners: QuadCorners; confidence: DetectionConfidence }> {
  try {
    const { ctx, width, height } = await loadSourceToCanvas(file, 260);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, p = 0; i < rgba.length; i += 4, p += 1) {
      gray[p] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    }
    const result = detectPageQuadFromGray(gray, width, height);
    return { corners: result.quad, confidence: result.confidence };
  } catch {
    return { corners: { ...DEFAULT_QUAD }, confidence: 'low' };
  }
}

/** Backwards-compatible wrapper. */
export async function detectDocumentCorners(file: File): Promise<QuadCorners> {
  return (await detectDocumentQuad(file)).corners;
}

/** Pure pixel filter, exported for tests. Operates in place on RGBA data. */
export function applyEnhancementToRgba(
  d: Uint8ClampedArray,
  width: number,
  height: number,
  mode: EnhancementMode
): void {
  if (mode === 'original') return;

  if (mode === 'color_enhanced') {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = (d[i] - 128) * 1.15 + 134;
      d[i + 1] = (d[i + 1] - 128) * 1.15 + 134;
      d[i + 2] = (d[i + 2] - 128) * 1.15 + 134;
    }
    return;
  }

  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
    gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }

  if (mode === 'grayscale') {
    for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
      const v = (gray[p] - 128) * 1.15 + 134;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    return;
  }

  // bw_high_contrast: adaptive (local mean) threshold via an integral image, robust against shadows.
  const w1 = width + 1;
  const integral = new Float64Array(w1 * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * w1 + (x + 1)] = integral[y * w1 + (x + 1)] + rowSum;
    }
  }
  const radius = Math.max(8, Math.round(Math.min(width, height) / 40));
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const sum = integral[y1 * w1 + x1] - integral[y0 * w1 + x1] - integral[y1 * w1 + x0] + integral[y0 * w1 + x0];
      const mean = sum / area;
      const v = gray[y * width + x] < mean * 0.9 ? 0 : 255;
      const o = (y * width + x) * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
    }
  }
}

function rotateCanvas(source: HTMLCanvasElement, rotation: 0 | 90 | 180 | 270): HTMLCanvasElement {
  if (rotation === 0) return source;
  const out = document.createElement('canvas');
  const swap = rotation === 90 || rotation === 270;
  out.width = swap ? source.height : source.width;
  out.height = swap ? source.width : source.height;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Could not rotate page.');
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}

/**
 * Crops the selected page quadrilateral with true perspective correction, then rotates and enhances it.
 * Throws a readable Error when the corners are invalid or encoding fails.
 */
export async function renderProcessedPage(
  page: ScannedPageItem,
  options?: { maxDimension?: number; quality?: number }
): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const check = validateQuad(page.corners);
  if (!check.valid) throw new Error(check.reason || 'Invalid page corners.');

  const source = await loadSourceToCanvas(page.sourceFile);
  const { width: outW, height: outH } = computeOutputSize(page.corners, source.width, source.height, options?.maxDimension ?? 2000);
  const srcImage = source.ctx.getImageData(0, 0, source.width, source.height);
  const warped = warpPerspective(srcImage, page.corners, outW, outH);

  applyEnhancementToRgba(warped, outW, outH, page.enhancement);

  const dst = document.createElement('canvas');
  dst.width = outW;
  dst.height = outH;
  const dstCtx = dst.getContext('2d');
  if (!dstCtx) throw new Error('Could not create output canvas.');
  const imageData = new ImageData(warped as unknown as Uint8ClampedArray<ArrayBuffer>, outW, outH);
  dstCtx.putImageData(imageData, 0, 0);

  const finalCanvas = rotateCanvas(dst, page.rotation);
  const blob = await new Promise<Blob>((resolve, reject) => {
    finalCanvas.toBlob(
      res => (res ? resolve(res) : reject(new Error('Failed to encode the processed page image.'))),
      'image/jpeg',
      options?.quality ?? 0.9
    );
  });
  return { canvas: finalCanvas, blob };
}

/**
 * Rasterises every page of an existing PDF to JPEG files so they can be cropped/enhanced like photos.
 */
export async function rasterizePdfToImageFiles(file: File, scale = 2): Promise<File[]> {
  const { getConfiguredPdfJs } = await import('./pdfjsConfig.ts');
  const pdfjs = await getConfiguredPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const files: File[] = [];
  try {
    const baseName = file.name.replace(/\.pdf$/i, '');
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not create a canvas to render the PDF page.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not encode PDF page.'))), 'image/jpeg', 0.92)
      );
      files.push(new File([blob], `${baseName}_p${n}.jpg`, { type: 'image/jpeg' }));
    }
  } finally {
    doc.destroy().catch(() => {});
  }
  return files;
}
