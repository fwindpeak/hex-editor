import type { BmpMetrics, NormalizedRange } from '../types/hex';
import { formatHex } from '../utils/encoding';

interface StatusBarProps {
  fileData: Uint8Array;
  selectedIndex: number;
  normalizedRange: NormalizedRange | null;
  bmpOffset: number;
  stripCount: number;
  metrics: BmpMetrics;
}

export function StatusBar({
  fileData,
  selectedIndex,
  normalizedRange,
  bmpOffset,
  stripCount,
  metrics,
}: StatusBarProps) {
  const hasSelection = selectedIndex >= 0 && selectedIndex < fileData.length;
  const val = hasSelection ? fileData[selectedIndex] : null;

  return (
    <footer className="status-bar">
      <span>
        {hasSelection
          ? `选中偏移: 0x${formatHex(selectedIndex)} (${selectedIndex})`
          : '选中偏移: -'}
      </span>
      <span>
        {val !== null
          ? `HEX: ${formatHex(val, 2)} | DEC: ${val} | BIN: ${val.toString(2).padStart(8, '0')}`
          : 'HEX: - | DEC: - | BIN: -'}
      </span>
      {normalizedRange && (
        <span className="status-range">
          选区: 0x{formatHex(normalizedRange.start)}–0x{formatHex(normalizedRange.end)} (
          {normalizedRange.length.toLocaleString()}B)
        </span>
      )}
      <span>
        位图: {metrics.width}x{metrics.height}
        {stripCount > 1 ? ` × ${stripCount}条` : ''} (单条 {metrics.frameBytes}B
        {stripCount > 1 ? `，共 ${metrics.totalBytes}B` : ''}，偏移 0x{formatHex(bmpOffset)})
      </span>
      <span className="hint">
        滚轮 ±16B (Shift ±1B) | [ / ] 标记起止 | 0-9/A-F 直接改字节
      </span>
    </footer>
  );
}
