/**
 * Pure geometry helpers for the document scanner (no DOM access, unit-testable in Node).
 * Corner coordinates are normalised 0..1 relative to the source image.
 */

export interface NormPoint {
  x: number;
  y: number;
}

export interface NormQuad {
  topLeft: NormPoint;
  topRight: NormPoint;
  bottomRight: NormPoint;
  bottomLeft: NormPoint;
}

/** 3x3 projective matrix as [a,b,c,d,e,f,g,h] (i is fixed to 1). */
export type Homography = [number, number, number, number, number, number, number, number];

export const DEFAULT_QUAD: NormQuad = {
  topLeft: { x: 0.05, y: 0.05 },
  topRight: { x: 0.95, y: 0.05 },
  bottomRight: { x: 0.95, y: 0.95 },
  bottomLeft: { x: 0.05, y: 0.95 },
};

export const FULL_IMAGE_QUAD: NormQuad = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
};

/**
 * Heckbert's square-to-quadrilateral projective mapping. Maps unit-square (u,v) → quad (x,y), with
 * (0,0)→topLeft, (1,0)→topRight, (1,1)→bottomRight, (0,1)→bottomLeft. Points are in pixel units.
 */
export function squareToQuad(quad: NormQuad, width: number, height: number): Homography {
  const p0 = { x: quad.topLeft.x * width, y: quad.topLeft.y * height };
  const p1 = { x: quad.topRight.x * width, y: quad.topRight.y * height };
  const p2 = { x: quad.bottomRight.x * width, y: quad.bottomRight.y * height };
  const p3 = { x: quad.bottomLeft.x * width, y: quad.bottomLeft.y * height };

  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;

  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    return [p1.x - p0.x, p2.x - p1.x, p0.x, p1.y - p0.y, p2.y - p1.y, p0.y, 0, 0];
  }

  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-12) {
    throw new Error('The selected corners are on a straight line. Move the corners to outline the paper.');
  }
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
  ];
}

export function applyHomography(m: Homography, u: number, v: number): NormPoint {
  const w = m[6] * u + m[7] * v + 1;
  return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w };
}

function cross(ax: number, ay: number, bx: number, by: number) {
  return ax * by - ay * bx;
}

/** A usable quad must be convex, non-self-intersecting and cover a meaningful part of the image. */
export function validateQuad(quad: NormQuad, minArea = 0.04): { valid: boolean; reason?: string } {
  const pts = [quad.topLeft, quad.topRight, quad.bottomRight, quad.bottomLeft];
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const z = cross(b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y);
    if (Math.abs(z) < 1e-9) return { valid: false, reason: 'Corners are in a straight line.' };
    const s = z > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return { valid: false, reason: 'Corners are crossed or the shape is not a convex page outline.' };
  }
  // Screen coordinates (y down): top-left → top-right → bottom-right → bottom-left must turn clockwise.
  // A counter-clockwise result means the corners were dragged past each other (a mirrored page).
  if (sign < 0) return { valid: false, reason: 'Corners are in the wrong order (dragged past each other). Put each dot on its matching page corner.' };
  const area =
    Math.abs(
      pts.reduce((total, p, i) => {
        const q = pts[(i + 1) % 4];
        return total + (p.x * q.y - q.x * p.y);
      }, 0)
    ) / 2;
  if (area < minArea) return { valid: false, reason: 'The selected area is too small. Drag the corners out to the page edges.' };
  return { valid: true };
}

/** Output size for a perspective-corrected page, capped so the long edge ≤ maxDimension. */
export function computeOutputSize(
  quad: NormQuad,
  srcW: number,
  srcH: number,
  maxDimension = 2000
): { width: number; height: number } {
  const d = (a: NormPoint, b: NormPoint) => Math.hypot((a.x - b.x) * srcW, (a.y - b.y) * srcH);
  let width = Math.max(d(quad.topLeft, quad.topRight), d(quad.bottomLeft, quad.bottomRight));
  let height = Math.max(d(quad.topLeft, quad.bottomLeft), d(quad.topRight, quad.bottomRight));
  width = Math.max(1, Math.round(width));
  height = Math.max(1, Math.round(height));
  const longest = Math.max(width, height);
  if (longest > maxDimension) {
    const scale = maxDimension / longest;
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }
  return { width, height };
}

/** Warp an RGBA source buffer into a width×height destination using inverse sampling (bilinear). */
export function warpPerspective(
  src: { data: Uint8ClampedArray; width: number; height: number },
  quad: NormQuad,
  outWidth: number,
  outHeight: number
): Uint8ClampedArray {
  const m = squareToQuad(quad, src.width, src.height);
  const out = new Uint8ClampedArray(outWidth * outHeight * 4);
  const sd = src.data;
  const sw = src.width;
  const sh = src.height;
  for (let y = 0; y < outHeight; y += 1) {
    const v = (y + 0.5) / outHeight;
    for (let x = 0; x < outWidth; x += 1) {
      const u = (x + 0.5) / outWidth;
      const w = m[6] * u + m[7] * v + 1;
      const sx = (m[0] * u + m[1] * v + m[2]) / w - 0.5;
      const sy = (m[3] * u + m[4] * v + m[5]) / w - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));
      const fy = Math.max(0, Math.min(1, sy - y0));
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const o = (y * outWidth + x) * 4;
      for (let c = 0; c < 4; c += 1) {
        const top = sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx;
        const bottom = sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return out;
}

/** Otsu threshold on a 256-bin histogram. */
export function otsuThreshold(histogram: number[]): number {
  const total = histogram.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * histogram[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

export type DetectionConfidence = 'high' | 'low';

/**
 * Detect the page as the bright region on a darker background using a downscaled grayscale map.
 * Returns an axis-aligned bounding quad with a confidence flag. It deliberately reports `low` when the
 * evidence is weak so the UI can tell the admin to adjust the corners manually.
 */
export function detectPageQuadFromGray(
  gray: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): { quad: NormQuad; confidence: DetectionConfidence } {
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i += 1) histogram[gray[i]] += 1;
  const threshold = otsuThreshold(histogram);

  // Border brightness: if the border is brighter than interior the "paper" class is the dark one; assume bright paper.
  const rowCounts = new Array(height).fill(0);
  const colCounts = new Array(width).fill(0);
  let brightTotal = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (gray[y * width + x] > threshold) {
        rowCounts[y] += 1;
        colCounts[x] += 1;
        brightTotal += 1;
      }
    }
  }

  const coverage = brightTotal / (width * height);
  const maxRow = Math.max(...rowCounts);
  const maxCol = Math.max(...colCounts);
  if (coverage < 0.2 || coverage > 0.95 || maxRow === 0 || maxCol === 0) {
    return { quad: { ...DEFAULT_QUAD }, confidence: 'low' };
  }

  const rowLimit = maxRow * 0.4;
  const colLimit = maxCol * 0.4;
  let top = rowCounts.findIndex(c => c >= rowLimit);
  let bottom = height - 1 - [...rowCounts].reverse().findIndex(c => c >= rowLimit);
  let left = colCounts.findIndex(c => c >= colLimit);
  let right = width - 1 - [...colCounts].reverse().findIndex(c => c >= colLimit);
  if (top < 0 || left < 0 || bottom <= top || right <= left) {
    return { quad: { ...DEFAULT_QUAD }, confidence: 'low' };
  }

  const pad = 0.004;
  const quad: NormQuad = {
    topLeft: { x: Math.max(0, left / width - pad), y: Math.max(0, top / height - pad) },
    topRight: { x: Math.min(1, (right + 1) / width + pad), y: Math.max(0, top / height - pad) },
    bottomRight: { x: Math.min(1, (right + 1) / width + pad), y: Math.min(1, (bottom + 1) / height + pad) },
    bottomLeft: { x: Math.max(0, left / width - pad), y: Math.min(1, (bottom + 1) / height + pad) },
  };
  const area = (quad.topRight.x - quad.topLeft.x) * (quad.bottomLeft.y - quad.topLeft.y);
  const confident = area >= 0.3 && area <= 0.97;
  if (!confident) return { quad: { ...DEFAULT_QUAD }, confidence: 'low' };
  // A quad that covers almost the whole frame means no distinct border was found.
  return { quad, confidence: area > 0.9 ? 'low' : 'high' };
}

export function reorderItems<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
  const copy = items.slice();
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}
