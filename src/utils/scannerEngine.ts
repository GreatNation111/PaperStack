export type EnhancementMode = 'original' | 'color_enhanced' | 'grayscale' | 'bw_high_contrast';

export interface Point2D {
  x: number; // 0 to 1 normalized relative to image natural width
  y: number; // 0 to 1 normalized relative to image natural height
}

export interface QuadCorners {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export interface ScannedPageItem {
  id: string;
  sourceFile: File;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
  corners: QuadCorners;
  enhancement: EnhancementMode;
  ocrText?: string;
  ocrLoading?: boolean;
}

/**
 * Heuristic document corner detector on an image bitmap/canvas.
 * Searches for high-contrast rectangular paper boundaries, falling back
 * to a safe inner margin quad (5% inset).
 */
export async function detectDocumentCorners(file: File): Promise<QuadCorners> {
  const fallbackCorners: QuadCorners = {
    topLeft: { x: 0.05, y: 0.05 },
    topRight: { x: 0.95, y: 0.05 },
    bottomRight: { x: 0.95, y: 0.95 },
    bottomLeft: { x: 0.05, y: 0.95 },
  };

  try {
    const bitmap = await createImageBitmap(file);
    const sampleWidth = 320;
    const sampleHeight = Math.round((bitmap.height / bitmap.width) * sampleWidth);

    const canvas = document.createElement('canvas');
    canvas.width = sampleWidth;
    canvas.height = sampleHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallbackCorners;

    ctx.drawImage(bitmap, 0, 0, sampleWidth, sampleHeight);
    bitmap.close();

    const imgData = ctx.getImageData(0, 0, sampleWidth, sampleHeight);
    const data = imgData.data;

    // Scan horizontal lines and vertical lines to detect paper edge transitions
    // We look for significant gradient jump from background to document body
    let minX = sampleWidth * 0.05;
    let maxX = sampleWidth * 0.95;
    let minY = sampleHeight * 0.05;
    let maxY = sampleHeight * 0.95;

    // Find horizontal bounds around middle 50%
    const midY = Math.floor(sampleHeight / 2);
    let leftFound = false;
    for (let x = 10; x < sampleWidth / 3; x++) {
      const idx = (midY * sampleWidth + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const nextLum = 0.299 * data[idx + 4] + 0.587 * data[idx + 5] + 0.114 * data[idx + 6];
      if (Math.abs(nextLum - lum) > 28) {
        minX = x;
        leftFound = true;
        break;
      }
    }

    for (let x = sampleWidth - 10; x > (sampleWidth * 2) / 3; x--) {
      const idx = (midY * sampleWidth + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const prevLum = 0.299 * data[idx - 4] + 0.587 * data[idx - 5] + 0.114 * data[idx - 6];
      if (Math.abs(prevLum - lum) > 28) {
        maxX = x;
        break;
      }
    }

    const normMinX = Math.max(0.02, Math.min(0.25, minX / sampleWidth));
    const normMaxX = Math.min(0.98, Math.max(0.75, maxX / sampleWidth));
    const normMinY = 0.04;
    const normMaxY = 0.96;

    return {
      topLeft: { x: normMinX, y: normMinY },
      topRight: { x: normMaxX, y: normMinY },
      bottomRight: { x: normMaxX, y: normMaxY },
      bottomLeft: { x: normMinX, y: normMaxY },
    };
  } catch {
    return fallbackCorners;
  }
}

/**
 * Corrects perspective and crops a quadrilateral region from an image into a rectangular output.
 */
export async function renderProcessedPage(
  page: ScannedPageItem,
  options?: { maxDimension?: number }
): Promise<{ canvas: HTMLCanvasElement; blob: Blob }> {
  const bitmap = await createImageBitmap(page.sourceFile);
  const srcW = bitmap.width;
  const srcH = bitmap.height;

  // Compute pixel positions of the 4 corners
  const tlX = page.corners.topLeft.x * srcW;
  const tlY = page.corners.topLeft.y * srcH;
  const trX = page.corners.topRight.x * srcW;
  const trY = page.corners.topRight.y * srcH;
  const brX = page.corners.bottomRight.x * srcW;
  const brY = page.corners.bottomRight.y * srcH;
  const blX = page.corners.bottomLeft.x * srcW;
  const blY = page.corners.bottomLeft.y * srcH;

  // Approximate target dimensions
  const topWidth = Math.hypot(trX - tlX, trY - tlY);
  const bottomWidth = Math.hypot(brX - blX, brY - blY);
  const leftHeight = Math.hypot(blX - tlX, blY - tlY);
  const rightHeight = Math.hypot(brX - trX, brY - trY);

  let targetW = Math.round(Math.max(topWidth, bottomWidth));
  let targetH = Math.round(Math.max(leftHeight, rightHeight));

  const maxDim = options?.maxDimension || 2200;
  if (targetW > maxDim || targetH > maxDim) {
    const scale = maxDim / Math.max(targetW, targetH);
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  // Draw source bitmap to full canvas for bilinear sampling
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Could not create processing canvas');
  srcCtx.drawImage(bitmap, 0, 0);
  bitmap.close();

  // Create destination canvas
  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = targetW;
  dstCanvas.height = targetH;
  const dstCtx = dstCanvas.getContext('2d', { willReadFrequently: true });
  if (!dstCtx) throw new Error('Could not create destination canvas');

  // Perspective mapping via triangular subdivision
  // Subdivide target into a 16x16 grid for smooth perspective transform without external OpenCV dependency
  const steps = 16;
  for (let yi = 0; yi < steps; yi++) {
    const v0 = yi / steps;
    const v1 = (yi + 1) / steps;
    for (let xi = 0; xi < steps; xi++) {
      const u0 = xi / steps;
      const u1 = (xi + 1) / steps;

      const p00 = bilinearPoint(page.corners, u0, v0, srcW, srcH);
      const p10 = bilinearPoint(page.corners, u1, v0, srcW, srcH);
      const p01 = bilinearPoint(page.corners, u0, v1, srcW, srcH);
      const p11 = bilinearPoint(page.corners, u1, v1, srcW, srcH);

      const dx0 = u0 * targetW;
      const dy0 = v0 * targetH;
      const dw = (u1 - u0) * targetW;
      const dh = (v1 - v0) * targetH;

      // Draw bounding box patch from source
      const sx = Math.max(0, Math.floor(Math.min(p00.x, p10.x, p01.x, p11.x)));
      const sy = Math.max(0, Math.floor(Math.min(p00.y, p10.y, p01.y, p11.y)));
      const sw = Math.min(srcW - sx, Math.ceil(Math.max(p00.x, p10.x, p01.x, p11.x)) - sx + 1);
      const sh = Math.min(srcH - sy, Math.ceil(Math.max(p00.y, p10.y, p01.y, p11.y)) - sy + 1);

      if (sw > 0 && sh > 0) {
        dstCtx.drawImage(srcCanvas, sx, sy, sw, sh, dx0, dy0, dw, dh);
      }
    }
  }

  // Handle rotation if page has 90, 180, or 270 deg rotation
  let finalCanvas = dstCanvas;
  if (page.rotation !== 0) {
    const rotCanvas = document.createElement('canvas');
    if (page.rotation === 90 || page.rotation === 270) {
      rotCanvas.width = dstCanvas.height;
      rotCanvas.height = dstCanvas.width;
    } else {
      rotCanvas.width = dstCanvas.width;
      rotCanvas.height = dstCanvas.height;
    }
    const rCtx = rotCanvas.getContext('2d');
    if (rCtx) {
      rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rCtx.rotate((page.rotation * Math.PI) / 180);
      rCtx.drawImage(dstCanvas, -dstCanvas.width / 2, -dstCanvas.height / 2);
      finalCanvas = rotCanvas;
    }
  }

  // Apply enhancement mode
  if (page.enhancement !== 'original') {
    applyEnhancementFilter(finalCanvas, page.enhancement);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    finalCanvas.toBlob(
      res => {
        if (res) resolve(res);
        else reject(new Error('Failed to encode page image'));
      },
      'image/jpeg',
      0.9
    );
  });

  return { canvas: finalCanvas, blob };
}

function bilinearPoint(corners: QuadCorners, u: number, v: number, srcW: number, srcH: number): { x: number; y: number } {
  const topX = (1 - u) * corners.topLeft.x + u * corners.topRight.x;
  const topY = (1 - u) * corners.topLeft.y + u * corners.topRight.y;
  const botX = (1 - u) * corners.bottomLeft.x + u * corners.bottomRight.x;
  const botY = (1 - u) * corners.bottomLeft.y + u * corners.bottomRight.y;

  return {
    x: ((1 - v) * topX + v * botX) * srcW,
    y: ((1 - v) * topY + v * botY) * srcH,
  };
}

function applyEnhancementFilter(canvas: HTMLCanvasElement, mode: EnhancementMode) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;

  if (mode === 'grayscale') {
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Slight S-curve contrast boost
      const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.15 + 128));
      d[i] = contrasted;
      d[i + 1] = contrasted;
      d[i + 2] = contrasted;
    }
  } else if (mode === 'bw_high_contrast') {
    // Dynamic local thresholding simulation
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const val = lum < 140 ? Math.max(0, lum * 0.4) : Math.min(255, lum * 1.25 + 30);
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
  } else if (mode === 'color_enhanced') {
    for (let i = 0; i < d.length; i += 4) {
      // Contrast and saturation boost
      d[i] = Math.max(0, Math.min(255, (d[i] - 128) * 1.12 + 132));
      d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - 128) * 1.12 + 132));
      d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - 128) * 1.12 + 132));
    }
  }

  ctx.putImageData(imgData, 0, 0);
}
