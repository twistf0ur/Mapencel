import { AutoTraceMode, TraceReference, TraceTintMode } from '../types/animation';
import { loadImage } from './drawing';

function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  } else if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [30, 41, 59];
}

function computeSobelEdges(
  gray: Uint8ClampedArray,
  w: number,
  h: number
): Float32Array {
  // Light 3x3 Gaussian blur before Sobel so photographic grain doesn't create noisy speckles
  const blurred = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;
      const sum =
        gray[ym * w + xm] +
        gray[ym * w + x] * 2 +
        gray[ym * w + xp] +
        gray[y * w + xm] * 2 +
        gray[y * w + x] * 4 +
        gray[y * w + xp] * 2 +
        gray[yp * w + xm] +
        gray[yp * w + x] * 2 +
        gray[yp * w + xp];
      blurred[y * w + x] = sum / 16;
    }
  }

  const mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i00 = blurred[(y - 1) * w + (x - 1)];
      const i01 = blurred[(y - 1) * w + x];
      const i02 = blurred[(y - 1) * w + (x + 1)];
      const i10 = blurred[y * w + (x - 1)];
      const i12 = blurred[y * w + (x + 1)];
      const i20 = blurred[(y + 1) * w + (x - 1)];
      const i21 = blurred[(y + 1) * w + x];
      const i22 = blurred[(y + 1) * w + (x + 1)];

      const gx = -i00 + i02 - 2 * i10 + 2 * i12 - i20 + i22;
      const gy = -i00 - 2 * i01 - i02 + i20 + 2 * i21 + i22;
      mag[y * w + x] = Math.hypot(gx, gy);
    }
  }
  return mag;
}

function dilateBinaryMask(
  mask: Uint8Array,
  w: number,
  h: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return mask;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let maxVal = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (dx * dx + dy * dy > radius * radius + 0.5) continue;
          const v = mask[ny * w + nx];
          if (v > maxVal) {
            maxVal = v;
            if (maxVal === 255) break;
          }
        }
        if (maxVal === 255) break;
      }
      out[y * w + x] = maxVal;
    }
  }
  return out;
}

/**
 * Draws the Trace Reference image onto a target canvas with its selected
 * Light-Table tint (Original, Non-Photo Blue, Charcoal, or Live Edge Preview).
 */
export async function renderTraceSheetToCanvas(
  traceRef: TraceReference,
  targetCanvas: HTMLCanvasElement,
  stageWidth: number,
  stageHeight: number
): Promise<void> {
  if (targetCanvas.width !== stageWidth) targetCanvas.width = stageWidth;
  if (targetCanvas.height !== stageHeight) targetCanvas.height = stageHeight;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, stageWidth, stageHeight);
  if (!traceRef.visible) return;

  const img = await loadImage(traceRef.imageDataUrl).catch(() => null);
  if (!img) return;

  const boxW = Math.max(8, Math.round(traceRef.width));
  const boxH = Math.max(8, Math.round(traceRef.height));

  // For 'original' tint, draw directly with flip and opacity
  if (traceRef.tint === 'original') {
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, traceRef.opacity));
    ctx.translate(traceRef.x + traceRef.width / 2, traceRef.y + traceRef.height / 2);
    ctx.scale(traceRef.flipX ? -1 : 1, traceRef.flipY ? -1 : 1);
    ctx.drawImage(img, -traceRef.width / 2, -traceRef.height / 2, traceRef.width, traceRef.height);
    ctx.restore();
    return;
  }

  // Render at capped processing resolution for fast, crisp preview
  const maxSide = 960;
  const downscale = Math.min(1, maxSide / Math.max(boxW, boxH));
  const procW = Math.max(12, Math.round(boxW * downscale));
  const procH = Math.max(12, Math.round(boxH * downscale));

  const procCanvas = document.createElement('canvas');
  procCanvas.width = procW;
  procCanvas.height = procH;
  const pctx = procCanvas.getContext('2d', { willReadFrequently: true });
  if (!pctx) return;

  pctx.save();
  pctx.translate(procW / 2, procH / 2);
  pctx.scale(traceRef.flipX ? -1 : 1, traceRef.flipY ? -1 : 1);
  pctx.drawImage(img, -procW / 2, -procH / 2, procW, procH);
  pctx.restore();

  const imgData = pctx.getImageData(0, 0, procW, procH);
  const data = imgData.data;

  if (traceRef.tint === 'blue') {
    // Classic animator's Non-Photo Blue under-drawing sheet (drops white paper out cleanly)
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 8) continue;
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const inkStrength = Math.max(0, Math.min(1, (242 - luma) / 215));
      data[i] = 38;
      data[i + 1] = 132;
      data[i + 2] = 228;
      data[i + 3] = Math.round(a * Math.pow(inkStrength, 0.88));
    }
  } else if (traceRef.tint === 'charcoal') {
    // High-contrast graphite sketch underlay
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 8) continue;
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const boosted = Math.max(0, Math.min(255, (luma - 128) * 1.45 + 128));
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
    }
  } else if (traceRef.tint === 'edges') {
    const gray = new Uint8ClampedArray(procW * procH);
    for (let p = 0; p < procW * procH; p++) {
      const idx = p * 4;
      const a = data[idx + 3] / 255;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[p] = Math.round(luma * a + 255 * (1 - a));
    }
    const mag = computeSobelEdges(gray, procW, procH);
    for (let p = 0; p < procW * procH; p++) {
      const idx = p * 4;
      const m = mag[p];
      if (m > 42) {
        const strength = Math.min(255, Math.round((m - 42) * 2.2));
        data[idx] = 14;
        data[idx + 1] = 165;
        data[idx + 2] = 233;
        data[idx + 3] = strength;
      } else {
        data[idx + 3] = 0;
      }
    }
  }

  pctx.putImageData(imgData, 0, 0);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, traceRef.opacity));
  ctx.drawImage(procCanvas, traceRef.x, traceRef.y, traceRef.width, traceRef.height);
  ctx.restore();
}

export interface AutoTraceOptions {
  traceRef: TraceReference;
  stageWidth: number;
  stageHeight: number;
  mode: AutoTraceMode;
  /** 10 (coarse/minimal) .. 95 (fine detail) */
  sensitivity: number;
  /** 1 .. 3 */
  lineWeight: number;
  inkColor: string;
}

/**
 * Automatically traces or stylizes a placed TraceReference image onto a
 * stage-sized transparent PNG Data URL so the user gets instant line-art or
 * flat cel-shaded shapes on an editable animation layer.
 */
export async function autoTraceImageToLayerDataUrl(
  options: AutoTraceOptions
): Promise<string> {
  const { traceRef, stageWidth, stageHeight, mode, sensitivity, lineWeight, inkColor } = options;
  const img = await loadImage(traceRef.imageDataUrl);
  const [inkR, inkG, inkB] = parseHexRgb(inkColor);

  const boxW = Math.max(8, Math.round(traceRef.width));
  const boxH = Math.max(8, Math.round(traceRef.height));

  // Render image into exact placed bounding box size
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = boxW;
  srcCanvas.height = boxH;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.save();
  sctx.translate(boxW / 2, boxH / 2);
  sctx.scale(traceRef.flipX ? -1 : 1, traceRef.flipY ? -1 : 1);
  sctx.drawImage(img, -boxW / 2, -boxH / 2, boxW, boxH);
  sctx.restore();

  const srcData = sctx.getImageData(0, 0, boxW, boxH);
  const pixels = srcData.data;
  const totalPixels = boxW * boxH;

  // Luminance buffer (white-composited over transparent pixels)
  const gray = new Uint8ClampedArray(totalPixels);
  for (let p = 0; p < totalPixels; p++) {
    const i = p * 4;
    const a = pixels[i + 3] / 255;
    const luma = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    gray[p] = Math.round(luma * a + 255 * (1 - a));
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = boxW;
  outCanvas.height = boxH;
  const octx = outCanvas.getContext('2d')!;
  const outImg = octx.createImageData(boxW, boxH);
  const out = outImg.data;

  // Map sensitivity (10..95) to gradient cutoff (higher sensitivity = lower edge threshold)
  const edgeThreshold = Math.max(16, Math.round(138 - sensitivity * 1.22));
  const mag = computeSobelEdges(gray, boxW, boxH);

  if (mode === 'ink-lines') {
    let lineMask: Uint8Array = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      if (pixels[p * 4 + 3] < 15) continue;
      if (mag[p] >= edgeThreshold) {
        const strength = Math.min(255, Math.round(((mag[p] - edgeThreshold) / 55) * 255 + 110));
        lineMask[p] = strength;
      }
    }
    if (lineWeight > 1) {
      lineMask = dilateBinaryMask(lineMask, boxW, boxH, lineWeight - 1);
    }
    for (let p = 0; p < totalPixels; p++) {
      const a = lineMask[p];
      if (a > 0) {
        const i = p * 4;
        out[i] = inkR;
        out[i + 1] = inkG;
        out[i + 2] = inkB;
        out[i + 3] = a;
      }
    }
  } else if (mode === 'manga-bw') {
    const darkCutoff = Math.max(35, Math.min(185, Math.round(45 + sensitivity * 1.15)));
    let inkMask = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      if (pixels[p * 4 + 3] < 20) continue;
      const isEdge = mag[p] >= edgeThreshold;
      const isDarkFill = gray[p] <= darkCutoff;
      if (isEdge || isDarkFill) {
        inkMask[p] = isEdge ? 255 : 230;
      }
    }
    if (lineWeight > 1) {
      const edgeOnly = new Uint8Array(totalPixels);
      for (let p = 0; p < totalPixels; p++) {
        if (mag[p] >= edgeThreshold && pixels[p * 4 + 3] >= 20) edgeOnly[p] = 255;
      }
      const thickEdges = dilateBinaryMask(edgeOnly, boxW, boxH, lineWeight - 1);
      for (let p = 0; p < totalPixels; p++) {
        if (thickEdges[p] > inkMask[p]) inkMask[p] = thickEdges[p];
      }
    }
    for (let p = 0; p < totalPixels; p++) {
      if (inkMask[p] > 0) {
        const i = p * 4;
        out[i] = inkR;
        out[i + 1] = inkG;
        out[i + 2] = inkB;
        out[i + 3] = inkMask[p];
      }
    }
  } else {
    // 'cel-posterize': Clean flat-shaded cel bands + crisp dark ink contours
    const levels = Math.max(3, Math.min(7, Math.round(2 + (sensitivity / 100) * 5)));
    const step = 255 / (levels - 1);
    const edgeCutoff = Math.max(24, Math.round(150 - sensitivity * 1.15));

    let edgeMask: Uint8Array = new Uint8Array(totalPixels);
    for (let p = 0; p < totalPixels; p++) {
      if (pixels[p * 4 + 3] >= 20 && mag[p] >= edgeCutoff) {
        edgeMask[p] = 235;
      }
    }
    if (lineWeight > 1) {
      edgeMask = dilateBinaryMask(edgeMask, boxW, boxH, lineWeight - 1);
    }

    for (let p = 0; p < totalPixels; p++) {
      const i = p * 4;
      const alpha = pixels[i + 3];
      if (alpha < 20) continue;
      if (edgeMask[p] > 0) {
        out[i] = inkR;
        out[i + 1] = inkG;
        out[i + 2] = inkB;
        out[i + 3] = Math.min(255, Math.round((alpha * edgeMask[p]) / 255));
      } else {
        out[i] = Math.round(Math.round(pixels[i] / step) * step);
        out[i + 1] = Math.round(Math.round(pixels[i + 1] / step) * step);
        out[i + 2] = Math.round(Math.round(pixels[i + 2] / step) * step);
        out[i + 3] = alpha;
      }
    }
  }

  octx.putImageData(outImg, 0, 0);

  // Place into stage-sized transparent canvas matching traceRef's exact coordinates
  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = stageWidth;
  stageCanvas.height = stageHeight;
  const stCtx = stageCanvas.getContext('2d')!;
  stCtx.drawImage(outCanvas, traceRef.x, traceRef.y, traceRef.width, traceRef.height);
  return stageCanvas.toDataURL('image/png');
}

export function getTraceTintLabel(tint: TraceTintMode): string {
  switch (tint) {
    case 'blue':
      return 'Blue Line';
    case 'charcoal':
      return 'Charcoal';
    case 'edges':
      return 'Edge Guide';
    default:
      return 'Original';
  }
}
