import { useEffect, useRef } from 'react';
import type { NormalizedRange, TextToken } from '../types/hex';
import { formatHex } from '../utils/encoding';

interface TextPaneProps {
  fileLength: number;
  tokens: TextToken[];
  selectedIndex: number;
  gfxStart: number;
  gfxEnd: number;
  matchStart: number;
  matchEnd: number;
  normalizedRange: NormalizedRange | null;
  scrollTrigger: number;
  onSelectToken: (offset: number) => void;
  onWindowShift: (delta: number) => void;
}

export function TextPane({
  fileLength,
  tokens,
  selectedIndex,
  gfxStart,
  gfxEnd,
  matchStart,
  matchEnd,
  normalizedRange,
  scrollTrigger,
  onSelectToken,
  onWindowShift,
}: TextPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (fileLength === 0) return;
      e.preventDefault();
      const step = e.shiftKey ? 1 : 16;
      const delta = e.deltaY > 0 ? step : -step;
      onWindowShift(delta);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [fileLength, onWindowShift]);

  useEffect(() => {
    if (scrollTrigger > 0 && selectedRef.current) {
      selectedRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [scrollTrigger, selectedIndex]);

  return (
    <section className="pane pane-text">
      <div className="pane-header">
        <span className="pane-title">文本解码</span>
        <span className="pane-subtitle">点击字符双向定位 HEX 字节</span>
      </div>

      <div className="text-container" ref={containerRef}>
        {tokens.map((tok) => {
          const isSelected = selectedIndex >= tok.start && selectedIndex < tok.end;
          const classes = ['text-tok'];
          if (tok.isCtrl) classes.push('ctrl');
          if (tok.end > gfxStart && tok.start < gfxEnd) classes.push('in-gfx');
          if (
            normalizedRange &&
            tok.end > normalizedRange.start &&
            tok.start <= normalizedRange.end
          ) {
            classes.push('in-mark');
          }
          if (matchStart >= 0 && tok.end > matchStart && tok.start < matchEnd) {
            classes.push('matched');
          }
          if (isSelected) classes.push('selected');

          return (
            <span
              key={tok.start}
              ref={isSelected ? selectedRef : undefined}
              className={classes.join(' ')}
              title={`偏移: 0x${formatHex(tok.start)} (${tok.end - tok.start} 字节)`}
              onClick={() => onSelectToken(tok.start)}
            >
              {tok.text}
            </span>
          );
        })}
      </div>
    </section>
  );
}
