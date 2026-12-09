import { useEffect, useRef, useState } from 'react';
import type { NormalizedRange } from '../types/hex';
import { formatHex, parseHexOffset } from '../utils/encoding';

interface HexPaneProps {
  fileData: Uint8Array;
  viewOffset: number;
  windowSize: number;
  selectedIndex: number;
  modifiedIndices: Set<number>;
  activeCharStart: number;
  activeCharEnd: number;
  gfxStart: number;
  gfxEnd: number;
  matchStart: number;
  matchEnd: number;
  markStart: number | null;
  markEnd: number | null;
  normalizedRange: NormalizedRange | null;
  scrollTrigger: number;
  onSelectByte: (index: number, shiftKey: boolean) => void;
  onWindowShift: (delta: number) => void;
  onJumpOffset: (offset: number) => void;
}

const HEADER_COLS = Array.from({ length: 16 }, (_, i) => formatHex(i, 2));

export function HexPane({
  fileData,
  viewOffset,
  windowSize,
  selectedIndex,
  modifiedIndices,
  activeCharStart,
  activeCharEnd,
  gfxStart,
  gfxEnd,
  matchStart,
  matchEnd,
  markStart,
  markEnd,
  normalizedRange,
  scrollTrigger,
  onSelectByte,
  onWindowShift,
  onJumpOffset,
}: HexPaneProps) {
  const [jumpInput, setJumpInput] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (fileData.length === 0) return;
      e.preventDefault();
      const step = e.shiftKey ? 1 : 16;
      const delta = e.deltaY > 0 ? step : -step;
      onWindowShift(delta);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [fileData.length, onWindowShift]);

  useEffect(() => {
    if (scrollTrigger > 0 && selectedRef.current) {
      selectedRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [scrollTrigger, selectedIndex]);

  const handleJump = () => {
    const parsed = parseHexOffset(jumpInput);
    if (parsed === null || parsed < 0 || parsed >= fileData.length) {
      alert('无效的十六进制偏移量');
      return;
    }
    onJumpOffset(parsed);
  };

  const end = Math.min(viewOffset + windowSize, fileData.length);
  const rows: number[] = [];
  for (let rowOffset = viewOffset; rowOffset < end; rowOffset += 16) {
    rows.push(rowOffset);
  }

  return (
    <section className="pane pane-hex">
      <div className="pane-header">
        <span className="pane-title">HEX</span>
        <button type="button" onClick={() => onWindowShift(-16)} title="窗口起点 -16 字节">
          -16B
        </button>
        <button type="button" onClick={() => onWindowShift(-1)} title="窗口起点 -1 字节">
          -1B
        </button>
        <input
          type="text"
          className="jump-input"
          placeholder="0x0"
          value={jumpInput}
          onChange={(e) => setJumpInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleJump();
          }}
          title="输入十六进制偏移并回车跳转"
        />
        <button type="button" onClick={handleJump}>
          跳转
        </button>
        <button type="button" onClick={() => onWindowShift(1)} title="窗口起点 +1 字节">
          +1B
        </button>
        <button type="button" onClick={() => onWindowShift(16)} title="窗口起点 +16 字节">
          +16B
        </button>
      </div>

      <div className="hex-container" ref={containerRef}>
        <div className="hex-header">
          <div className="col-offset">Offset</div>
          <div className="col-bytes">
            {HEADER_COLS.map((col) => (
              <span key={col} className="hex-byte">
                {col}
              </span>
            ))}
          </div>
        </div>

        <div className="hex-body">
          {rows.map((rowOffset) => {
            const rowEnd = Math.min(rowOffset + 16, end);
            return (
              <div className="hex-row" key={rowOffset}>
                <div className="col-offset">{formatHex(rowOffset, 8)}</div>
                <div className="col-bytes">
                  {Array.from({ length: 16 }, (_, i) => {
                    const idx = rowOffset + i;
                    if (idx >= rowEnd) {
                      return (
                        <span key={i} className="hex-byte empty">
                          {'  '}
                        </span>
                      );
                    }

                    const classes = ['hex-byte'];
                    if (idx >= gfxStart && idx < gfxEnd) classes.push('in-gfx');
                    if (
                      normalizedRange &&
                      idx >= normalizedRange.start &&
                      idx <= normalizedRange.end
                    ) {
                      classes.push('in-mark');
                    }
                    if (idx === markStart) classes.push('mark-start');
                    if (idx === markEnd) classes.push('mark-end');
                    if (idx >= activeCharStart && idx < activeCharEnd) classes.push('in-char');
                    if (idx >= matchStart && idx < matchEnd) classes.push('matched');
                    if (idx === selectedIndex) classes.push('selected');
                    if (modifiedIndices.has(idx)) classes.push('modified');

                    return (
                      <span
                        key={i}
                        ref={idx === selectedIndex ? selectedRef : undefined}
                        className={classes.join(' ')}
                        title={`偏移: 0x${formatHex(idx)} (${idx}) | Shift+点击可快速标记选区`}
                        onClick={(e) => onSelectByte(idx, e.shiftKey)}
                      >
                        {formatHex(fileData[idx], 2)}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
