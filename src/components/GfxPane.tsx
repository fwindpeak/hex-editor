import { useEffect, useRef } from 'react';
import type { BmpConfig, BmpMetrics, BmpStepMode } from '../types/hex';
import {
  BMP_HEIGHT_MAX,
  BMP_HEIGHT_MIN,
  BMP_HEIGHT_SLIDER_MAX,
  BMP_STRIP_MAX,
  BMP_STRIP_MIN,
  BMP_WIDTH_MAX,
  BMP_WIDTH_MIN,
  BMP_WIDTH_SLIDER_MAX,
  BMP_ZOOM_MAX,
  BMP_ZOOM_MIN,
  buildBmpBuffer,
  getBmpStepBytes,
  renderBitmapStripToCanvas,
} from '../utils/bitmap';
import { clamp, formatHex } from '../utils/encoding';
import { downloadBinary } from '../utils/fileExport';

interface GfxPaneProps {
  fileData: Uint8Array;
  dataVersion: number;
  config: BmpConfig;
  metrics: BmpMetrics;
  onConfigChange: (patch: Partial<BmpConfig>) => void;
  onOffsetChange: (offset: number) => void;
  onMarkRange: (start: number, end: number) => void;
}

interface StripCanvasProps {
  fileData: Uint8Array;
  dataVersion: number;
  stripIndex: number;
  startOffset: number;
  width: number;
  height: number;
  zoom: number;
  bytesPerRow: number;
  frameBytes: number;
  invert: boolean;
  lsbFirst: boolean;
  showGrid: boolean;
  isMulti: boolean;
  onLocateByte: (offset: number) => void;
  onMarkStrip: (start: number, end: number) => void;
}

function StripCanvas({
  fileData,
  dataVersion,
  stripIndex,
  startOffset,
  width,
  height,
  zoom,
  bytesPerRow,
  frameBytes,
  invert,
  lsbFirst,
  showGrid,
  isMulti,
  onLocateByte,
  onMarkStrip,
}: StripCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderBitmapStripToCanvas(canvas, fileData, startOffset, {
      width,
      height,
      zoom,
      invert,
      lsbFirst,
      showGrid,
    });
  }, [fileData, dataVersion, startOffset, width, height, zoom, invert, lsbFirst, showGrid]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || fileData.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const px = clamp(Math.floor((e.clientX - rect.left) / zoom), 0, width - 1);
    const py = clamp(Math.floor((e.clientY - rect.top) / zoom), 0, height - 1);
    const targetByte = clamp(
      startOffset + py * bytesPerRow + (px >> 3),
      0,
      fileData.length - 1
    );
    onLocateByte(targetByte);
  };

  const outOfRange = startOffset >= fileData.length;
  const endOffset = Math.min(fileData.length - 1, startOffset + frameBytes - 1);

  return (
    <div className={`strip-card ${isMulti ? 'multi' : 'single'} ${outOfRange ? 'eof' : ''}`}>
      {isMulti && (
        <div className="strip-card-header">
          <button
            type="button"
            className="strip-offset-btn"
            onClick={() => !outOfRange && onLocateByte(startOffset)}
            disabled={outOfRange}
            title={`定位到第 ${stripIndex + 1} 条起始偏移 0x${formatHex(startOffset)}`}
          >
            #{stripIndex + 1} 0x{formatHex(startOffset)}
          </button>
          <button
            type="button"
            className="strip-mark-btn"
            onClick={() => !outOfRange && onMarkStrip(startOffset, endOffset)}
            disabled={outOfRange}
            title={`将第 ${stripIndex + 1} 条区域 (0x${formatHex(startOffset)} - 0x${formatHex(endOffset)}) 设为导出选区`}
          >
            选区
          </button>
        </div>
      )}
      <div
        className={isMulti ? 'strip-canvas-wrap' : 'canvas-wrapper'}
        title={
          isMulti
            ? '点击像素可精确定位到对应 HEX 字节'
            : '拖动右下角可自由调整预览窗口大小，点击像素定位 HEX 字节'
        }
      >
        <canvas ref={canvasRef} className="bmp-canvas" onClick={handleCanvasClick} />
      </div>
    </div>
  );
}

const STRIP_PRESETS = [1, 4, 8, 12, 16];

export function GfxPane({
  fileData,
  dataVersion,
  config,
  metrics,
  onConfigChange,
  onOffsetChange,
  onMarkRange,
}: GfxPaneProps) {
  const stepBytes = getBmpStepBytes(config.step, metrics);

  const handleStep = (dir: 1 | -1) => {
    if (fileData.length === 0) return;
    const maxOff = Math.max(0, fileData.length - 1);
    const nextOff = clamp(config.offset + dir * stepBytes, 0, maxOff);
    onOffsetChange(nextOff);
  };

  const handleExportBmp = (stitched: boolean) => {
    if (fileData.length === 0) return;
    const strips = stitched ? config.stripCount : 1;
    const buf = buildBmpBuffer(fileData, config.offset, {
      width: metrics.width,
      height: metrics.height,
      stripCount: strips,
      invert: config.invert,
      lsbFirst: config.lsbFirst,
    });
    const suffix = strips > 1 ? `x${strips}` : '';
    downloadBinary(
      buf,
      `preview_${metrics.width}x${metrics.height}${suffix}_0x${formatHex(config.offset)}.bmp`,
      'image/bmp'
    );
  };

  const handleMarkVisible = () => {
    if (fileData.length === 0) return;
    const start = clamp(config.offset, 0, fileData.length - 1);
    const end = clamp(config.offset + metrics.totalBytes - 1, start, fileData.length - 1);
    onMarkRange(start, end);
  };

  const strips = Array.from({ length: config.stripCount }, (_, i) => ({
    index: i,
    offset: config.offset + i * metrics.frameBytes,
  }));

  return (
    <section className="pane pane-gfx">
      <div className="gfx-controls">
        <div className="ctrl-group">
          <label>宽:</label>
          <input
            type="range"
            min={BMP_WIDTH_MIN}
            max={BMP_WIDTH_SLIDER_MAX}
            value={Math.min(config.width, BMP_WIDTH_SLIDER_MAX)}
            onChange={(e) =>
              onConfigChange({
                width: clamp(parseInt(e.target.value, 10) || 16, BMP_WIDTH_MIN, BMP_WIDTH_MAX),
              })
            }
          />
          <input
            type="number"
            min={BMP_WIDTH_MIN}
            max={BMP_WIDTH_MAX}
            value={config.width}
            onChange={(e) =>
              onConfigChange({
                width: clamp(parseInt(e.target.value, 10) || 16, BMP_WIDTH_MIN, BMP_WIDTH_MAX),
              })
            }
          />
        </div>

        <div className="ctrl-group">
          <label>高:</label>
          <input
            type="range"
            min={BMP_HEIGHT_MIN}
            max={BMP_HEIGHT_SLIDER_MAX}
            value={Math.min(config.height, BMP_HEIGHT_SLIDER_MAX)}
            onChange={(e) =>
              onConfigChange({
                height: clamp(parseInt(e.target.value, 10) || 16, BMP_HEIGHT_MIN, BMP_HEIGHT_MAX),
              })
            }
          />
          <input
            type="number"
            min={BMP_HEIGHT_MIN}
            max={BMP_HEIGHT_MAX}
            value={config.height}
            onChange={(e) =>
              onConfigChange({
                height: clamp(parseInt(e.target.value, 10) || 16, BMP_HEIGHT_MIN, BMP_HEIGHT_MAX),
              })
            }
          />
        </div>

        <div className="ctrl-group">
          <label>缩放:</label>
          <input
            type="range"
            min={BMP_ZOOM_MIN}
            max={BMP_ZOOM_MAX}
            value={config.zoom}
            onChange={(e) =>
              onConfigChange({
                zoom: clamp(parseInt(e.target.value, 10) || 4, BMP_ZOOM_MIN, BMP_ZOOM_MAX),
              })
            }
          />
          <span className="zoom-val">{config.zoom}x</span>
        </div>

        <div className="ctrl-group">
          <label title="同一画面并排展示的连续位图条数，适合 16×640 等细长条快速扫图">
            同屏条数:
          </label>
          <input
            type="number"
            className="strip-count-input"
            min={BMP_STRIP_MIN}
            max={BMP_STRIP_MAX}
            value={config.stripCount}
            onChange={(e) =>
              onConfigChange({
                stripCount: clamp(
                  parseInt(e.target.value, 10) || 1,
                  BMP_STRIP_MIN,
                  BMP_STRIP_MAX
                ),
              })
            }
          />
          <div className="preset-pills">
            {STRIP_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                className={config.stripCount === n ? 'active' : ''}
                onClick={() => onConfigChange({ stripCount: n })}
                title={`同时显示 ${n} 条位图`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="ctrl-group">
          <label>偏移:</label>
          <input
            type="number"
            className="offset-input"
            min={0}
            value={config.offset}
            onChange={(e) =>
              onOffsetChange(Math.max(0, parseInt(e.target.value, 10) || 0))
            }
          />
          <label>步进:</label>
          <select
            value={config.step}
            onChange={(e) => onConfigChange({ step: e.target.value as BmpStepMode })}
          >
            {config.stripCount > 1 && (
              <option value="page">
                整页 ({config.stripCount}条 / {metrics.totalBytes}B)
              </option>
            )}
            <option value="frame">整帧 ({metrics.frameBytes}B)</option>
            <option value="row">单行 ({metrics.bytesPerRow}B)</option>
            <option value="1">1 字节</option>
            <option value="8">8 字节</option>
            <option value="16">16 字节</option>
            <option value="32">32 字节</option>
            <option value="64">64 字节</option>
          </select>
          <button type="button" onClick={() => handleStep(-1)} title="后退一步">
            ◀
          </button>
          <button type="button" onClick={() => handleStep(1)} title="前进一步">
            ▶
          </button>
        </div>

        <div className="ctrl-group">
          <label className="check-label">
            <input
              type="checkbox"
              checked={config.invert}
              onChange={(e) => onConfigChange({ invert: e.target.checked })}
            />
            反色
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={config.lsbFirst}
              onChange={(e) => onConfigChange({ lsbFirst: e.target.checked })}
            />
            LSB
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={config.showGrid}
              onChange={(e) => onConfigChange({ showGrid: e.target.checked })}
            />
            网格
          </label>
          <button
            type="button"
            onClick={handleMarkVisible}
            disabled={fileData.length === 0}
            title="将当前预览覆盖的全部字节设为起止导出选区"
          >
            标记位图选区
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => handleExportBmp(config.stripCount > 1)}
            disabled={fileData.length === 0}
            title={
              config.stripCount > 1
                ? '将当前同屏多条位图横向拼接导出为 1-bit BMP'
                : '导出当前位图为标准 1-bit BMP'
            }
          >
            {config.stripCount > 1 ? `导出拼接 BMP (${config.stripCount}条)` : '导出 BMP'}
          </button>
          {config.stripCount > 1 && (
            <button
              type="button"
              onClick={() => handleExportBmp(false)}
              disabled={fileData.length === 0}
              title="仅导出第 1 条位图为 1-bit BMP"
            >
              仅导首条
            </button>
          )}
        </div>
      </div>

      <div className={`gfx-stage ${config.stripCount > 1 ? 'multi-stage' : ''}`}>
        <div className={config.stripCount > 1 ? 'strip-grid' : 'single-stage-wrap'}>
          {strips.map((strip) => (
            <StripCanvas
              key={`${strip.index}-${config.stripCount}`}
              fileData={fileData}
              dataVersion={dataVersion}
              stripIndex={strip.index}
              startOffset={strip.offset}
              width={metrics.width}
              height={metrics.height}
              zoom={config.zoom}
              bytesPerRow={metrics.bytesPerRow}
              frameBytes={metrics.frameBytes}
              invert={config.invert}
              lsbFirst={config.lsbFirst}
              showGrid={config.showGrid}
              isMulti={config.stripCount > 1}
              onLocateByte={onOffsetChange}
              onMarkStrip={onMarkRange}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
