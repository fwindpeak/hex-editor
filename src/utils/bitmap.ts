import type { BmpConfig, BmpMetrics, BmpStepMode } from '../types/hex';
import { clamp } from './encoding';

export const BMP_WIDTH_MIN = 8;
export const BMP_WIDTH_MAX = 1024;
export const BMP_WIDTH_SLIDER_MAX = 512;

export const BMP_HEIGHT_MIN = 8;
export const BMP_HEIGHT_MAX = 2048;
export const BMP_HEIGHT_SLIDER_MAX = 1024;

export const BMP_ZOOM_MIN = 1;
export const BMP_ZOOM_MAX = 16;

export const BMP_STRIP_MIN = 1;
export const BMP_STRIP_MAX = 32;

export function getBmpMetrics(config: Pick<BmpConfig, 'width' | 'height' | 'stripCount'>): BmpMetrics {
  const width = clamp(Math.floor(config.width) || 16, BMP_WIDTH_MIN, BMP_WIDTH_MAX);
  const height = clamp(Math.floor(config.height) || 16, BMP_HEIGHT_MIN, BMP_HEIGHT_MAX);
  const strips = clamp(Math.floor(config.stripCount) || 1, BMP_STRIP_MIN, BMP_STRIP_MAX);
  const bytesPerRow = Math.ceil(width / 8);
  const frameBytes = bytesPerRow * height;
  const totalBytes = frameBytes * strips;
  return { width, height, bytesPerRow, frameBytes, totalBytes };
}

export function getBmpStepBytes(step: BmpStepMode, metrics: BmpMetrics): number {
  if (step === 'page') return metrics.totalBytes;
  if (step === 'frame') return metrics.frameBytes;
  if (step === 'row') return metrics.bytesPerRow;
  return parseInt(step, 10) || 1;
}

/**
 * 使用 ImageData 高性能绘制单条 1-bit 二色位图到 Canvas
 */
export function renderBitmapStripToCanvas(
  canvas: HTMLCanvasElement,
  data: Uint8Array,
  startOffset: number,
  options: {
    width: number;
    height: number;
    zoom: number;
    invert: boolean;
    lsbFirst: boolean;
    showGrid: boolean;
  }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height, zoom, invert, lsbFirst, showGrid } = options;
  const bytesPerRow = Math.ceil(width / 8);
  const canvasW = width * zoom;
  const canvasH = height * zoom;

  if (canvas.width !== canvasW) canvas.width = canvasW;
  if (canvas.height !== canvasH) canvas.height = canvasH;

  const imgData = ctx.createImageData(canvasW, canvasH);
  const buf = imgData.data;

  // 像素颜色：亮色 #f0f0f0，暗色 #111111，越界区域 #1b1616 轻微区分
  for (let y = 0; y < height; y++) {
    const rowBase = startOffset + y * bytesPerRow;
    for (let x = 0; x < width; x++) {
      const byteIdx = rowBase + (x >> 3);
      let r: number;
      let g: number;
      let b: number;

      if (byteIdx >= data.length) {
        r = 32;
        g = 24;
        b = 24;
      } else {
        const bitPos = lsbFirst ? x & 7 : 7 - (x & 7);
        const bit = (data[byteIdx] >> bitPos) & 1;
        const isWhite = invert ? bit === 0 : bit === 1;
        const c = isWhite ? 240 : 17;
        r = c;
        g = c;
        b = c;
      }

      const startY = y * zoom;
      const startX = x * zoom;
      for (let zy = 0; zy < zoom; zy++) {
        let p = ((startY + zy) * canvasW + startX) * 4;
        for (let zx = 0; zx < zoom; zx++) {
          buf[p] = r;
          buf[p + 1] = g;
          buf[p + 2] = b;
          buf[p + 3] = 255;
          p += 4;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (showGrid && zoom >= 4) {
    ctx.strokeStyle = 'rgba(128, 128, 128, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      ctx.moveTo(x * zoom + 0.5, 0);
      ctx.lineTo(x * zoom + 0.5, canvasH);
    }
    for (let y = 0; y <= height; y++) {
      ctx.moveTo(0, y * zoom + 0.5);
      ctx.lineTo(canvasW, y * zoom + 0.5);
    }
    ctx.stroke();
  }
}

/**
 * 构建标准 1-bit BMP 二进制（支持单条或多条横向拼接导出）
 */
export function buildBmpBuffer(
  data: Uint8Array,
  startOffset: number,
  options: {
    width: number;
    height: number;
    stripCount: number;
    invert: boolean;
    lsbFirst: boolean;
  }
): ArrayBuffer {
  const { width, height, stripCount, invert, lsbFirst } = options;
  const strips = Math.max(1, stripCount);
  const srcBytesPerRow = Math.ceil(width / 8);
  const frameBytes = srcBytesPerRow * height;
  const outWidth = width * strips;

  const bmpRowSize = Math.floor((outWidth + 31) / 32) * 4;
  const pixelArraySize = bmpRowSize * height;
  const fileSize = 14 + 40 + 8 + pixelArraySize;

  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 62, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, outWidth, true);
  view.setInt32(22, -height, true); // top-down
  view.setUint16(26, 1, true);
  view.setUint16(28, 1, true);
  view.setUint32(34, pixelArraySize, true);

  // 2-color palette (black, white)
  view.setUint32(54, 0x00000000, true);
  view.setUint32(58, 0x00ffffff, true);

  for (let s = 0; s < strips; s++) {
    const stripOff = startOffset + s * frameBytes;
    const dstXBase = s * width;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const byteIdx = stripOff + y * srcBytesPerRow + (x >> 3);
        let bit = 0;
        if (byteIdx < data.length) {
          const bitPos = lsbFirst ? x & 7 : 7 - (x & 7);
          bit = (data[byteIdx] >> bitPos) & 1;
        }
        if (invert) bit ^= 1;
        if (bit) {
          const dstX = dstXBase + x;
          const dstIdx = 62 + y * bmpRowSize + (dstX >> 3);
          out[dstIdx] |= 1 << (7 - (dstX & 7));
        }
      }
    }
  }

  return buf;
}
