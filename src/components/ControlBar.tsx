import { useEffect, useState } from 'react';
import type { NormalizedRange, SearchMode } from '../types/hex';
import { formatHex, parseHexOffset } from '../utils/encoding';

interface ControlBarProps {
  fileLength: number;
  viewOffset: number;
  selectedIndex: number;
  searchMode: SearchMode;
  searchQuery: string;
  searchStatus: string;
  markStart: number | null;
  markEnd: number | null;
  normalizedRange: NormalizedRange | null;
  onSearchModeChange: (mode: SearchMode) => void;
  onSearchQueryChange: (query: string) => void;
  onSearchRun: (direction: 1 | -1) => void;
  onSearchClear: () => void;
  onWindowOffsetChange: (offset: number) => void;
  onSetMarkStart: (offset: number | null) => void;
  onSetMarkEnd: (offset: number | null) => void;
  onClearMarks: () => void;
  onExportRange: () => void;
  onJumpToOffset: (offset: number) => void;
}

export function ControlBar({
  fileLength,
  viewOffset,
  selectedIndex,
  searchMode,
  searchQuery,
  searchStatus,
  markStart,
  markEnd,
  normalizedRange,
  onSearchModeChange,
  onSearchQueryChange,
  onSearchRun,
  onSearchClear,
  onWindowOffsetChange,
  onSetMarkStart,
  onSetMarkEnd,
  onClearMarks,
  onExportRange,
  onJumpToOffset,
}: ControlBarProps) {
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');

  useEffect(() => {
    setStartInput(markStart !== null ? `0x${formatHex(markStart)}` : '');
  }, [markStart]);

  useEffect(() => {
    setEndInput(markEnd !== null ? `0x${formatHex(markEnd)}` : '');
  }, [markEnd]);

  const applyStartInput = () => {
    if (!startInput.trim()) {
      onSetMarkStart(null);
      return;
    }
    const parsed = parseHexOffset(startInput);
    if (parsed !== null && parsed >= 0 && parsed < fileLength) {
      onSetMarkStart(parsed);
    } else {
      setStartInput(markStart !== null ? `0x${formatHex(markStart)}` : '');
    }
  };

  const applyEndInput = () => {
    if (!endInput.trim()) {
      onSetMarkEnd(null);
      return;
    }
    const parsed = parseHexOffset(endInput);
    if (parsed !== null && parsed >= 0 && parsed < fileLength) {
      onSetMarkEnd(parsed);
    } else {
      setEndInput(markEnd !== null ? `0x${formatHex(markEnd)}` : '');
    }
  };

  return (
    <div className="control-bar">
      <div className="control-group">
        <span>搜索:</span>
        <select
          value={searchMode}
          onChange={(e) => onSearchModeChange(e.target.value as SearchMode)}
        >
          <option value="hex">HEX</option>
          <option value="utf-8">UTF-8</option>
          <option value="gbk">GBK</option>
        </select>
        <input
          type="text"
          className="search-input"
          placeholder="C4 E3 或 你好"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSearchRun(e.shiftKey ? -1 : 1);
            }
          }}
        />
        <button type="button" onClick={() => onSearchRun(-1)} title="上一个匹配">
          ◀
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => onSearchRun(1)}
          title="下一个匹配"
        >
          ▶
        </button>
        <button type="button" onClick={onSearchClear}>
          清除
        </button>
        {searchStatus && <span className="search-status">{searchStatus}</span>}
      </div>

      <div className="divider" />

      <div className="control-group range-controls">
        <span>选区导出:</span>
        <button
          type="button"
          onClick={() => selectedIndex >= 0 && onSetMarkStart(selectedIndex)}
          disabled={selectedIndex < 0}
          title="将当前选中字节设为起点 (快捷键: [)"
        >
          设起点 [
        </button>
        <input
          type="text"
          className="hex-mini-input"
          placeholder="起点"
          value={startInput}
          onChange={(e) => setStartInput(e.target.value)}
          onBlur={applyStartInput}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyStartInput();
          }}
          title="十六进制起始偏移，回车生效"
        />
        <span className="muted-sep">~</span>
        <input
          type="text"
          className="hex-mini-input"
          placeholder="终点"
          value={endInput}
          onChange={(e) => setEndInput(e.target.value)}
          onBlur={applyEndInput}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyEndInput();
          }}
          title="十六进制结束偏移（含该字节），回车生效"
        />
        <button
          type="button"
          onClick={() => selectedIndex >= 0 && onSetMarkEnd(selectedIndex)}
          disabled={selectedIndex < 0}
          title="将当前选中字节设为终点 (快捷键: ])"
        >
          设终点 ]
        </button>
        {normalizedRange && (
          <button
            type="button"
            className="range-badge"
            onClick={() => onJumpToOffset(normalizedRange.start)}
            title="点击跳转到选区起点"
          >
            {normalizedRange.length.toLocaleString()} B
          </button>
        )}
        <button
          type="button"
          className="success"
          disabled={!normalizedRange}
          onClick={onExportRange}
          title="将 [起点, 终点] 范围内的字节导出为新的二进制文件"
        >
          导出选区 .bin
        </button>
        {(markStart !== null || markEnd !== null) && (
          <button type="button" onClick={onClearMarks} title="清除起止标记">
            清选区
          </button>
        )}
      </div>

      <div className="offset-slider-wrap">
        <span>窗口起点:</span>
        <input
          type="range"
          className="file-slider"
          min={0}
          max={Math.max(0, fileLength - 1)}
          value={viewOffset}
          onChange={(e) => onWindowOffsetChange(parseInt(e.target.value, 10) || 0)}
        />
        <span className="window-range-text">0x{formatHex(viewOffset)}</span>
      </div>
    </div>
  );
}
