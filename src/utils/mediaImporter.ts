export interface ImportedMediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'gif' | 'sticker';
  frames: string[];
  width: number;
  height: number;
  previewUrl: string;
  wasTruncated?: boolean;
}

export interface BuiltinStickerPreset {
  id: string;
  label: string;
  accent: string;
  frameCount: number;
}

export const BUILTIN_ANIMATED_STICKERS: BuiltinStickerPreset[] = [
  { id: 'sparkles', label: 'Sparkle Burst', accent: '#FBBF24', frameCount: 8 },
  { id: 'heart', label: 'Heart Pop', accent: '#F43F5E', frameCount: 8 },
  { id: 'star', label: 'Bouncing Star', accent: '#38BDF8', frameCount: 8 },
  { id: 'flame', label: 'Cartoon Flame', accent: '#FF5A36', frameCount: 8 },
  { id: 'bolt', label: 'Lightning Zap', accent: '#FDE047', frameCount: 8 },
  { id: 'music', label: 'Music Notes', accent: '#A855F7', frameCount: 8 },
  { id: 'sweat', label: 'Anime Sweat', accent: '#60A5FA', frameCount: 8 },
  { id: 'check', label: 'Action Pop!', accent: '#10B981', frameCount: 8 },
];

const MAX_STATIC_DIM = 1600;
const MAX_ANIMATED_DIM = 720;
const MAX_ANIMATED_FRAMES = 60;

interface ImageDecoderTrackLike {
  frameCount: number;
}

interface ImageDecoderLike {
  tracks: {
    ready: Promise<void>;
    selectedTrack: ImageDecoderTrackLike | null;
  };
  decode: (opts: { frameIndex: number }) => Promise<{
    image: CanvasImageSource & {
      displayWidth?: number;
      displayHeight?: number;
      codedWidth?: number;
      codedHeight?: number;
      close?: () => void;
    };
  }>;
  close: () => void;
}

interface ImageDecoderConstructorLike {
  new (init: { data: ArrayBuffer | Uint8Array; type: string }): ImageDecoderLike;
  isTypeSupported?: (type: string) => Promise<boolean>;
}

function getScaledDimensions(srcW: number, srcH: number, maxDim: number): { w: number; h: number } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const longest = Math.max(safeW, safeH);
  if (longest <= maxDim) return { w: safeW, h: safeH };
  const ratio = maxDim / longest;
  return {
    w: Math.max(1, Math.round(safeW * ratio)),
    h: Math.max(1, Math.round(safeH * ratio)),
  };
}

function readSubBlocks(bytes: Uint8Array, offset: number): { data: Uint8Array; nextOffset: number } {
  const chunks: Uint8Array[] = [];
  let pos = offset;
  let total = 0;
  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) break;
    const end = Math.min(bytes.length, pos + size);
    const slice = bytes.subarray(pos, end);
    chunks.push(slice);
    total += slice.length;
    pos = end;
  }
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return { data: out, nextOffset: pos };
}

function skipSubBlocks(bytes: Uint8Array, offset: number): number {
  let pos = offset;
  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) break;
    pos = Math.min(bytes.length, pos + size);
  }
  return pos;
}

function decodeLzw(minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let codeMask = (1 << codeSize) - 1;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
  }

  const output = new Uint8Array(pixelCount);
  let outPos = 0;

  let bitBuf = 0;
  let bitCount = 0;
  let bytePos = 0;

  const readCode = (): number => {
    while (bitCount < codeSize) {
      if (bytePos >= data.length) return endCode;
      bitBuf |= data[bytePos++] << bitCount;
      bitCount += 8;
    }
    const code = bitBuf & codeMask;
    bitBuf >>= codeSize;
    bitCount -= codeSize;
    return code;
  };

  let prevCode = -1;
  let firstChar = 0;

  while (outPos < pixelCount) {
    const code = readCode();
    if (code === endCode) break;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      nextCode = endCode + 1;
      codeMask = (1 << codeSize) - 1;
      prevCode = -1;
      continue;
    }

    let inCode = code;
    let stackLen = 0;

    if (code >= nextCode) {
      if (prevCode === -1) break;
      stack[stackLen++] = firstChar;
      inCode = prevCode;
    }

    while (inCode >= clearCode && inCode < 4096) {
      stack[stackLen++] = suffix[inCode];
      inCode = prefix[inCode];
      if (stackLen >= 4096) break;
    }

    if (inCode < 0 || inCode >= clearCode) break;
    firstChar = suffix[inCode];
    stack[stackLen++] = firstChar;

    for (let i = stackLen - 1; i >= 0 && outPos < pixelCount; i--) {
      output[outPos++] = stack[i];
    }

    if (prevCode !== -1 && nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode === 1 << codeSize && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }
    prevCode = code;
  }

  return output;
}

/**
 * Pure TypeScript GIF87a/89a fallback frame decoder (used if WebCodecs ImageDecoder is unavailable).
 */
function decodeGifFallback(
  buffer: ArrayBuffer
): { frames: string[]; width: number; height: number; wasTruncated: boolean } {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 13) throw new Error('Invalid GIF file.');
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  if (sig !== 'GIF') throw new Error('Not a valid GIF image.');

  const gifW = bytes[6] | (bytes[7] << 8);
  const gifH = bytes[8] | (bytes[9] << 8);
  const packed = bytes[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = hasGct ? 1 << ((packed & 0x07) + 1) : 0;

  let pos = 13;
  let globalColorTable: Uint8Array | null = null;
  if (hasGct) {
    globalColorTable = bytes.subarray(pos, pos + gctSize * 3);
    pos += gctSize * 3;
  }

  const compCanvas = document.createElement('canvas');
  compCanvas.width = gifW;
  compCanvas.height = gifH;
  const compCtx = compCanvas.getContext('2d')!;

  const { w: outW, h: outH } = getScaledDimensions(gifW, gifH, MAX_ANIMATED_DIM);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d')!;

  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d')!;

  const frames: string[] = [];
  let wasTruncated = false;

  let disposal = 0;
  let hasTransparent = false;
  let transparentIndex = 0;

  while (pos < bytes.length) {
    const blockId = bytes[pos++];
    if (blockId === 0x3b) {
      break;
    }

    if (blockId === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9 && pos < bytes.length) {
        const blockSize = bytes[pos++];
        if (blockSize >= 4) {
          const gcePacked = bytes[pos];
          disposal = (gcePacked >> 2) & 0x07;
          hasTransparent = (gcePacked & 0x01) !== 0;
          transparentIndex = bytes[pos + 3];
        }
        pos += blockSize;
        if (bytes[pos] === 0) pos++;
      } else {
        pos = skipSubBlocks(bytes, pos);
      }
      continue;
    }

    if (blockId === 0x2c) {
      if (pos + 9 > bytes.length) break;
      const left = bytes[pos] | (bytes[pos + 1] << 8);
      const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
      const frameW = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const frameH = bytes[pos + 6] | (bytes[pos + 7] << 8);
      const imgPacked = bytes[pos + 8];
      pos += 9;

      const hasLct = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;

      let colorTable = globalColorTable;
      if (hasLct) {
        colorTable = bytes.subarray(pos, pos + lctSize * 3);
        pos += lctSize * 3;
      }

      const minCodeSize = bytes[pos++];
      const { data: lzwData, nextOffset } = readSubBlocks(bytes, pos);
      pos = nextOffset;

      if (!colorTable || frameW <= 0 || frameH <= 0) {
        disposal = 0;
        hasTransparent = false;
        continue;
      }

      let previousSnapshot: ImageData | null = null;
      if (disposal === 3) {
        previousSnapshot = compCtx.getImageData(0, 0, gifW, gifH);
      }

      const indices = decodeLzw(minCodeSize, lzwData, frameW * frameH);
      patchCanvas.width = frameW;
      patchCanvas.height = frameH;
      const patchImg = patchCtx.createImageData(frameW, frameH);
      const pixels = patchImg.data;

      const passStarts = [0, 4, 2, 1];
      const passSteps = [8, 8, 4, 2];

      let srcRow = 0;
      const drawRow = (targetY: number) => {
        for (let x = 0; x < frameW; x++) {
          const colorIdx = indices[srcRow * frameW + x];
          const pIdx = (targetY * frameW + x) * 4;
          if (hasTransparent && colorIdx === transparentIndex) {
            pixels[pIdx + 3] = 0;
          } else {
            const cOff = colorIdx * 3;
            pixels[pIdx] = colorTable![cOff] ?? 0;
            pixels[pIdx + 1] = colorTable![cOff + 1] ?? 0;
            pixels[pIdx + 2] = colorTable![cOff + 2] ?? 0;
            pixels[pIdx + 3] = 255;
          }
        }
        srcRow++;
      };

      if (interlaced) {
        for (let pass = 0; pass < 4; pass++) {
          for (let y = passStarts[pass]; y < frameH; y += passSteps[pass]) {
            drawRow(y);
          }
        }
      } else {
        for (let y = 0; y < frameH; y++) {
          drawRow(y);
        }
      }

      patchCtx.putImageData(patchImg, 0, 0);
      compCtx.drawImage(patchCanvas, left, top);

      if (frames.length < MAX_ANIMATED_FRAMES) {
        outCtx.clearRect(0, 0, outW, outH);
        outCtx.drawImage(compCanvas, 0, 0, outW, outH);
        frames.push(outCanvas.toDataURL('image/png'));
      } else {
        wasTruncated = true;
      }

      if (disposal === 2) {
        compCtx.clearRect(left, top, frameW, frameH);
      } else if (disposal === 3 && previousSnapshot) {
        compCtx.putImageData(previousSnapshot, 0, 0);
      }

      disposal = 0;
      hasTransparent = false;
      continue;
    }

    // Unknown block, break safely
    break;
  }

  return { frames, width: outW, height: outH, wasTruncated };
}

async function decodeWithImageDecoder(
  buffer: ArrayBuffer,
  mimeType: string
): Promise<{ frames: string[]; width: number; height: number; wasTruncated: boolean } | null> {
  const DecoderCtor = (
    window as unknown as { ImageDecoder?: ImageDecoderConstructorLike }
  ).ImageDecoder;
  if (!DecoderCtor) return null;

  try {
    if (DecoderCtor.isTypeSupported) {
      const ok = await DecoderCtor.isTypeSupported(mimeType);
      if (!ok) return null;
    }

    const decoder = new DecoderCtor({ data: buffer.slice(0), type: mimeType });
    try {
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = track?.frameCount ?? 1;
      if (frameCount <= 1) {
        return null;
      }

      const captureCount = Math.min(frameCount, MAX_ANIMATED_FRAMES);
      const wasTruncated = frameCount > MAX_ANIMATED_FRAMES;

      const first = await decoder.decode({ frameIndex: 0 });
      const rawW = first.image.displayWidth || first.image.codedWidth || 512;
      const rawH = first.image.displayHeight || first.image.codedHeight || 512;
      const { w: outW, h: outH } = getScaledDimensions(rawW, rawH, MAX_ANIMATED_DIM);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d')!;

      const frames: string[] = [];
      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(first.image, 0, 0, outW, outH);
      first.image.close?.();
      frames.push(canvas.toDataURL('image/png'));

      for (let i = 1; i < captureCount; i++) {
        const res = await decoder.decode({ frameIndex: i });
        ctx.clearRect(0, 0, outW, outH);
        ctx.drawImage(res.image, 0, 0, outW, outH);
        res.image.close?.();
        frames.push(canvas.toDataURL('image/png'));
      }

      return { frames, width: outW, height: outH, wasTruncated };
    } finally {
      decoder.close();
    }
  } catch {
    return null;
  }
}

async function decodeStaticImageFile(
  file: File
): Promise<{ frames: string[]; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not read "${file.name}".`));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || 512;
    const natH = img.naturalHeight || 512;
    const { w, h } = getScaledDimensions(natW, natH, MAX_STATIC_DIM);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return {
      frames: [canvas.toDataURL('image/png')],
      width: w,
      height: h,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.apng') || lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/png';
}

export async function importMediaFile(file: File): Promise<ImportedMediaAsset> {
  const mime = inferMimeType(file);
  const lowerName = file.name.toLowerCase();
  const isGif = mime === 'image/gif' || lowerName.endsWith('.gif');
  const isPotentiallyAnimated =
    isGif || mime === 'image/webp' || mime === 'image/png' || mime === 'image/avif';

  if (isPotentiallyAnimated) {
    const buffer = await file.arrayBuffer();
    const decoded = await decodeWithImageDecoder(buffer, mime);
    if (decoded && decoded.frames.length > 1) {
      return {
        id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name.replace(/\.[^.]+$/, '') || 'Animated Media',
        kind: isGif ? 'gif' : 'sticker',
        frames: decoded.frames,
        width: decoded.width,
        height: decoded.height,
        previewUrl: decoded.frames[0],
        wasTruncated: decoded.wasTruncated,
      };
    }

    if (isGif) {
      try {
        const gifFallback = decodeGifFallback(buffer);
        if (gifFallback.frames.length > 0) {
          return {
            id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: file.name.replace(/\.[^.]+$/, '') || 'GIF',
            kind: gifFallback.frames.length > 1 ? 'gif' : 'image',
            frames: gifFallback.frames,
            width: gifFallback.width,
            height: gifFallback.height,
            previewUrl: gifFallback.frames[0],
            wasTruncated: gifFallback.wasTruncated,
          };
        }
      } catch {
        // Fall through to static image decoder
      }
    }
  }

  const staticImg = await decodeStaticImageFile(file);
  return {
    id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name.replace(/\.[^.]+$/, '') || 'Image',
    kind: 'image',
    frames: staticImg.frames,
    width: staticImg.width,
    height: staticImg.height,
    previewUrl: staticImg.frames[0],
  };
}

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

export function generateAnimatedStickerAsset(stickerId: string): ImportedMediaAsset {
  const size = 240;
  const frameCount = 8;
  const frames: string[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const preset =
    BUILTIN_ANIMATED_STICKERS.find((s) => s.id === stickerId) || BUILTIN_ANIMATED_STICKERS[0];

  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount; // 0..1
    const wave = Math.sin(t * Math.PI * 2);
    const pulse = 1 + 0.14 * wave;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);

    if (stickerId === 'sparkles') {
      const rot = t * Math.PI * 0.5;
      ctx.save();
      ctx.rotate(rot);
      ctx.scale(pulse, pulse);
      drawStarShape(ctx, 0, 0, 4, 62, 16);
      ctx.fillStyle = '#FDE047';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();
      ctx.restore();

      const orbit = [
        { angle: 0.6, dist: 76, r: 22 },
        { angle: 2.7, dist: 78, r: 18 },
        { angle: 4.5, dist: 72, r: 20 },
      ];
      orbit.forEach((o, idx) => {
        const s = 0.65 + 0.45 * Math.sin((t + idx * 0.33) * Math.PI * 2);
        const ox = Math.cos(o.angle) * o.dist;
        const oy = Math.sin(o.angle) * o.dist;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(s, s);
        drawStarShape(ctx, 0, 0, 4, o.r, o.r * 0.3);
        ctx.fillStyle = idx === 1 ? '#38BDF8' : '#FBBF24';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#1E1B24';
        ctx.stroke();
        ctx.restore();
      });
    } else if (stickerId === 'heart') {
      ctx.scale(pulse, pulse);
      ctx.rotate(wave * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, 56);
      ctx.bezierCurveTo(-78, 10, -76, -54, -34, -56);
      ctx.bezierCurveTo(-10, -58, 0, -34, 0, -24);
      ctx.bezierCurveTo(0, -34, 10, -58, 34, -56);
      ctx.bezierCurveTo(76, -54, 78, 10, 0, 56);
      ctx.closePath();
      ctx.fillStyle = '#F43F5E';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();

      // Gloss highlight
      ctx.beginPath();
      ctx.ellipse(-30, -24, 10, 18, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
    } else if (stickerId === 'star') {
      const bounceY = -Math.abs(wave) * 26;
      const squashX = 1 + (1 - Math.abs(wave)) * 0.1;
      const squashY = 1 - (1 - Math.abs(wave)) * 0.08;
      ctx.translate(0, bounceY + 10);
      ctx.scale(squashX, squashY);
      ctx.rotate(wave * 0.12);
      drawStarShape(ctx, 0, 0, 5, 68, 32);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();
      // Eyes
      ctx.fillStyle = '#1E1B24';
      ctx.beginPath();
      ctx.arc(-14, -4, 5.5, 0, Math.PI * 2);
      ctx.arc(14, -4, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 8, 8, 0.1, Math.PI - 0.1);
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (stickerId === 'flame') {
      const sway = wave * 12;
      ctx.scale(1, 0.94 + 0.08 * Math.cos(t * Math.PI * 2));
      ctx.beginPath();
      ctx.moveTo(0, 72);
      ctx.bezierCurveTo(-68, 68, -62, -10, -20, -28);
      ctx.quadraticCurveTo(-18, -64, sway, -84);
      ctx.quadraticCurveTo(32, -46, 36, -20);
      ctx.bezierCurveTo(68, -4, 66, 68, 0, 72);
      ctx.closePath();
      ctx.fillStyle = '#FF5A36';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 58);
      ctx.bezierCurveTo(-32, 54, -26, 8, 0, -28 + sway * 0.4);
      ctx.bezierCurveTo(28, 8, 32, 54, 0, 58);
      ctx.closePath();
      ctx.fillStyle = '#FDE047';
      ctx.fill();
    } else if (stickerId === 'bolt') {
      ctx.scale(pulse, pulse);
      ctx.rotate(wave * 0.09);
      ctx.beginPath();
      ctx.moveTo(14, -84);
      ctx.lineTo(-46, 8);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-22, 84);
      ctx.lineTo(48, -12);
      ctx.lineTo(4, -12);
      ctx.closePath();
      ctx.fillStyle = '#FDE047';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();
    } else if (stickerId === 'music') {
      const y1 = Math.sin(t * Math.PI * 2) * 14;
      const y2 = Math.cos(t * Math.PI * 2) * 14;
      ctx.rotate(wave * 0.08);
      ctx.fillStyle = '#A855F7';
      ctx.strokeStyle = '#1E1B24';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      // Beam
      ctx.beginPath();
      ctx.moveTo(-22, -52 + y1 * 0.4);
      ctx.lineTo(42, -64 + y2 * 0.4);
      ctx.lineTo(42, -40 + y2 * 0.4);
      ctx.lineTo(-22, -28 + y1 * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stems
      ctx.beginPath();
      ctx.moveTo(-22, -28 + y1 * 0.4);
      ctx.lineTo(-22, 42 + y1);
      ctx.moveTo(42, -40 + y2 * 0.4);
      ctx.lineTo(42, 30 + y2);
      ctx.stroke();
      // Note heads
      ctx.beginPath();
      ctx.ellipse(-36, 46 + y1, 20, 14, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(28, 34 + y2, 20, 14, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (stickerId === 'sweat') {
      const dropY = -36 + ((i / frameCount) * 72);
      const alpha = 1 - Math.abs(i - 3.5) / 4.8;
      ctx.globalAlpha = Math.max(0.35, alpha);
      ctx.translate(0, dropY);
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.bezierCurveTo(38, 0, 38, 48, 0, 48);
      ctx.bezierCurveTo(-38, 48, -38, 0, 0, -48);
      ctx.closePath();
      ctx.fillStyle = '#60A5FA';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-10, 14, 6, 12, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    } else {
      // 'check' / Action Pop!
      ctx.scale(pulse, pulse);
      drawStarShape(ctx, 0, 0, 10, 82, 56);
      ctx.fillStyle = '#10B981';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1E1B24';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-28, 2);
      ctx.lineTo(-8, 24);
      ctx.lineTo(32, -22);
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }

    ctx.restore();
    frames.push(canvas.toDataURL('image/png'));
  }

  return {
    id: `sticker_${stickerId}_${Date.now()}`,
    name: preset.label,
    kind: 'sticker',
    frames,
    width: size,
    height: size,
    previewUrl: frames[0],
  };
}
