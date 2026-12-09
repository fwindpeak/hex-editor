import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlBar } from './components/ControlBar';
import { GfxPane } from './components/GfxPane';
import { HeaderBar } from './components/HeaderBar';
import { HexPane } from './components/HexPane';
import { StatusBar } from './components/StatusBar';
import { TextPane } from './components/TextPane';
import type {
  BmpConfig,
  NormalizedRange,
  PositionSource,
  SearchMode,
  TextEncoding,
} from './types/hex';
import { getBmpMetrics } from './utils/bitmap';
import {
  clamp,
  findMatches,
  formatHex,
  parseSearchPattern,
  tokenizeWindow,
} from './utils/encoding';
import { buildSliceFilename, downloadBinary } from './utils/fileExport';
import { createSampleBinary } from './utils/sampleData';

const WINDOW_SIZE = 512; // 32 行 × 16 字节
const MAX_SEARCH_MATCHES = 5000;

export function App() {
  const [fileData, setFileData] = useState<Uint8Array>(() => createSampleBinary());
  const [dataVersion, setDataVersion] = useState(0);
  const [fileName, setFileName] = useState('sample_demo.bin');
  const [modifiedIndices, setModifiedIndices] = useState<Set<number>>(() => new Set());

  const [encoding, setEncoding] = useState<TextEncoding>('utf-8');
  const [syncViews, setSyncViews] = useState(true);

  const [viewOffset, setViewOffset] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollTrigger, setScrollTrigger] = useState(0);

  // 起止选区标记（包含两端字节）
  const [markStart, setMarkStart] = useState<number | null>(null);
  const [markEnd, setMarkEnd] = useState<number | null>(null);

  // 搜索状态
  const [searchMode, setSearchMode] = useState<SearchMode>('hex');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchPatternLen, setSearchPatternLen] = useState(0);
  const [currentMatchIdx, setCurrentMatchIdx] = useState(-1);
  const [searchStatus, setSearchStatus] = useState('');

  // 位图预览配置（默认展示示例中的 6 个 16x16 图标）
  const [bmpConfig, setBmpConfig] = useState<BmpConfig>({
    width: 16,
    height: 16,
    zoom: 5,
    offset: 0,
    step: 'frame',
    stripCount: 6,
    invert: false,
    lsbFirst: false,
    showGrid: true,
  });

  const hexEditBufferRef = useRef('');

  const bmpMetrics = useMemo(
    () => getBmpMetrics(bmpConfig),
    [bmpConfig.width, bmpConfig.height, bmpConfig.stripCount]
  );

  const normalizedRange: NormalizedRange | null = useMemo(() => {
    if (markStart === null || markEnd === null || fileData.length === 0) return null;
    const s = clamp(Math.min(markStart, markEnd), 0, fileData.length - 1);
    const e = clamp(Math.max(markStart, markEnd), 0, fileData.length - 1);
    return { start: s, end: e, length: e - s + 1 };
  }, [markStart, markEnd, fileData.length]);

  const setWindowOffset = useCallback(
    (newOffset: number, syncGfx = false) => {
      if (fileData.length === 0) return;
      const clamped = clamp(newOffset, 0, Math.max(0, fileData.length - 1));
      setViewOffset(clamped);
      if (syncGfx && syncViews) {
        setBmpConfig((prev) => ({ ...prev, offset: clamped }));
      }
    },
    [fileData.length, syncViews]
  );

  const setPosition = useCallback(
    (offset: number, source: PositionSource = 'hex') => {
      if (fileData.length === 0) return;
      const clamped = clamp(offset, 0, fileData.length - 1);

      if (source === 'gfx') {
        setBmpConfig((prev) => ({ ...prev, offset: clamped }));
        if (syncViews) {
          setSelectedIndex(clamped);
          setViewOffset((prev) =>
            clamped < prev || clamped >= prev + WINDOW_SIZE ? clamped : prev
          );
          setScrollTrigger((t) => t + 1);
        }
      } else {
        setSelectedIndex(clamped);
        setViewOffset((prev) =>
          clamped < prev || clamped >= prev + WINDOW_SIZE ? clamped : prev
        );
        if (syncViews) {
          setBmpConfig((prev) => ({ ...prev, offset: clamped }));
        }
        setScrollTrigger((t) => t + 1);
      }
    },
    [fileData.length, syncViews]
  );

  const loadBuffer = useCallback((bytes: Uint8Array, name: string, resetBmp = false) => {
    setFileData(bytes);
    setDataVersion((v) => v + 1);
    setFileName(name);
    setModifiedIndices(new Set());
    setMarkStart(null);
    setMarkEnd(null);
    setSearchMatches([]);
    setSearchPatternLen(0);
    setCurrentMatchIdx(-1);
    setSearchStatus('');
    setViewOffset(0);
    setSelectedIndex(bytes.length > 0 ? 0 : -1);
    hexEditBufferRef.current = '';
    setBmpConfig((prev) =>
      resetBmp
        ? {
            ...prev,
            width: 16,
            height: 16,
            zoom: 5,
            offset: 0,
            step: 'frame',
            stripCount: 6,
          }
        : { ...prev, offset: 0 }
    );
  }, []);

  const handleLoadSample = useCallback(() => {
    loadBuffer(createSampleBinary(), 'sample_demo.bin', true);
  }, [loadBuffer]);

  const handleSaveFile = useCallback(() => {
    if (fileData.length === 0) return;
    downloadBinary(fileData, fileName);
  }, [fileData, fileName]);

  const handleExportRange = useCallback(() => {
    if (!normalizedRange || fileData.length === 0) return;
    const sliced = fileData.slice(normalizedRange.start, normalizedRange.end + 1);
    const outName = buildSliceFilename(fileName, normalizedRange.start, normalizedRange.end);
    downloadBinary(sliced, outName);
  }, [normalizedRange, fileData, fileName]);

  const handleSearchRun = useCallback(
    (direction: 1 | -1) => {
      if (fileData.length === 0) {
        setSearchStatus('未打开文件');
        return;
      }
      const parsed = parseSearchPattern(searchQuery, searchMode);
      if (parsed.error || !parsed.bytes) {
        setSearchStatus(parsed.error || '搜索格式无效');
        setSearchMatches([]);
        setSearchPatternLen(0);
        setCurrentMatchIdx(-1);
        return;
      }

      const matches = findMatches(fileData, parsed.bytes, MAX_SEARCH_MATCHES);
      setSearchMatches(matches);
      setSearchPatternLen(parsed.bytes.length);

      if (matches.length === 0) {
        setCurrentMatchIdx(-1);
        setSearchStatus('无匹配');
        return;
      }

      let targetIdx: number;
      if (direction >= 0) {
        const nextIdx = matches.findIndex((pos) => pos > selectedIndex);
        targetIdx = nextIdx !== -1 ? nextIdx : 0;
      } else {
        let prevIdx = -1;
        for (let i = matches.length - 1; i >= 0; i--) {
          if (matches[i] < selectedIndex) {
            prevIdx = i;
            break;
          }
        }
        targetIdx = prevIdx !== -1 ? prevIdx : matches.length - 1;
      }

      const targetPos = matches[targetIdx];
      const suffix = matches.length >= MAX_SEARCH_MATCHES ? '+' : '';
      setCurrentMatchIdx(targetIdx);
      setSearchStatus(`${targetIdx + 1}/${matches.length}${suffix} @0x${formatHex(targetPos)}`);

      if (searchMode === 'utf-8' || searchMode === 'gbk') {
        setEncoding(searchMode);
      }
      setPosition(targetPos, 'search');
    },
    [fileData, searchQuery, searchMode, selectedIndex, setPosition]
  );

  const handleSearchClear = useCallback(() => {
    setSearchQuery('');
    setSearchMatches([]);
    setSearchPatternLen(0);
    setCurrentMatchIdx(-1);
    setSearchStatus('');
  }, []);

  const handleSelectByte = useCallback(
    (idx: number, shiftKey: boolean) => {
      hexEditBufferRef.current = '';
      if (shiftKey && selectedIndex >= 0) {
        setMarkStart((prev) => (prev !== null ? prev : selectedIndex));
        setMarkEnd(idx);
      }
      setPosition(idx, 'hex');
    },
    [selectedIndex, setPosition]
  );

  const handleWindowShift = useCallback(
    (delta: number) => {
      setWindowOffset(viewOffset + delta, true);
    },
    [viewOffset, setWindowOffset]
  );

  const handleBmpConfigChange = useCallback((patch: Partial<BmpConfig>) => {
    setBmpConfig((prev) => {
      const next = { ...prev, ...patch };
      if (next.stripCount <= 1 && next.step === 'page') {
        next.step = 'frame';
      }
      return next;
    });
  }, []);

  const handleMarkRange = useCallback((start: number, end: number) => {
    setMarkStart(start);
    setMarkEnd(end);
  }, []);

  // 全局键盘导航、十六进制直接编辑、起止选区快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex < 0 || selectedIndex >= fileData.length) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPosition(selectedIndex + 1, 'hex');
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPosition(selectedIndex - 1, 'hex');
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPosition(selectedIndex + 16, 'hex');
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPosition(selectedIndex - 16, 'hex');
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        setMarkStart(selectedIndex);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        setMarkEnd(selectedIndex);
        return;
      }

      if (/^[0-9a-fA-F]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        hexEditBufferRef.current += e.key.toUpperCase();
        if (hexEditBufferRef.current.length === 1) {
          const low = fileData[selectedIndex] & 0x0f;
          fileData[selectedIndex] = (parseInt(hexEditBufferRef.current, 16) << 4) | low;
          setModifiedIndices((prev) => {
            const next = new Set(prev);
            next.add(selectedIndex);
            return next;
          });
          setDataVersion((v) => v + 1);
        } else if (hexEditBufferRef.current.length === 2) {
          fileData[selectedIndex] = parseInt(hexEditBufferRef.current, 16);
          setModifiedIndices((prev) => {
            const next = new Set(prev);
            next.add(selectedIndex);
            return next;
          });
          setDataVersion((v) => v + 1);
          hexEditBufferRef.current = '';
          setPosition(selectedIndex + 1, 'hex');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fileData, selectedIndex, setPosition]);

  // 当前滑动窗口内的文本 Token 切分
  const { tokens, activeCharStart, activeCharEnd } = useMemo(() => {
    if (fileData.length === 0) {
      return { tokens: [], activeCharStart: -1, activeCharEnd: -1 };
    }
    const end = Math.min(viewOffset + WINDOW_SIZE, fileData.length);
    const toks = tokenizeWindow(fileData, viewOffset, end, encoding);
    let cStart = -1;
    let cEnd = -1;
    for (const tok of toks) {
      if (selectedIndex >= tok.start && selectedIndex < tok.end) {
        cStart = tok.start;
        cEnd = tok.end;
        break;
      }
    }
    return { tokens: toks, activeCharStart: cStart, activeCharEnd: cEnd };
  }, [fileData, dataVersion, viewOffset, encoding, selectedIndex]);

  const gfxStart = Math.max(0, bmpConfig.offset);
  const gfxEnd = gfxStart + bmpMetrics.totalBytes;
  const matchStart = currentMatchIdx >= 0 ? searchMatches[currentMatchIdx] : -1;
  const matchEnd = matchStart >= 0 ? matchStart + searchPatternLen : -1;

  return (
    <div className="app-shell">
      <HeaderBar
        fileName={fileName}
        fileLength={fileData.length}
        encoding={encoding}
        syncViews={syncViews}
        onOpenFile={(bytes, name) => loadBuffer(bytes, name, false)}
        onSaveFile={handleSaveFile}
        onLoadSample={handleLoadSample}
        onEncodingChange={setEncoding}
        onSyncViewsChange={setSyncViews}
      />

      <ControlBar
        fileLength={fileData.length}
        viewOffset={viewOffset}
        selectedIndex={selectedIndex}
        searchMode={searchMode}
        searchQuery={searchQuery}
        searchStatus={searchStatus}
        markStart={markStart}
        markEnd={markEnd}
        normalizedRange={normalizedRange}
        onSearchModeChange={setSearchMode}
        onSearchQueryChange={setSearchQuery}
        onSearchRun={handleSearchRun}
        onSearchClear={handleSearchClear}
        onWindowOffsetChange={(off) => setWindowOffset(off, true)}
        onSetMarkStart={setMarkStart}
        onSetMarkEnd={setMarkEnd}
        onClearMarks={() => {
          setMarkStart(null);
          setMarkEnd(null);
        }}
        onExportRange={handleExportRange}
        onJumpToOffset={(off) => setPosition(off, 'jump')}
      />

      <main className="workspace">
        <HexPane
          fileData={fileData}
          viewOffset={viewOffset}
          windowSize={WINDOW_SIZE}
          selectedIndex={selectedIndex}
          modifiedIndices={modifiedIndices}
          activeCharStart={activeCharStart}
          activeCharEnd={activeCharEnd}
          gfxStart={gfxStart}
          gfxEnd={gfxEnd}
          matchStart={matchStart}
          matchEnd={matchEnd}
          markStart={markStart}
          markEnd={markEnd}
          normalizedRange={normalizedRange}
          scrollTrigger={scrollTrigger}
          onSelectByte={handleSelectByte}
          onWindowShift={handleWindowShift}
          onJumpOffset={(off) => setPosition(off, 'jump')}
        />

        <TextPane
          fileLength={fileData.length}
          tokens={tokens}
          selectedIndex={selectedIndex}
          gfxStart={gfxStart}
          gfxEnd={gfxEnd}
          matchStart={matchStart}
          matchEnd={matchEnd}
          normalizedRange={normalizedRange}
          scrollTrigger={scrollTrigger}
          onSelectToken={(off) => {
            hexEditBufferRef.current = '';
            setPosition(off, 'text');
          }}
          onWindowShift={handleWindowShift}
        />

        <GfxPane
          fileData={fileData}
          dataVersion={dataVersion}
          config={bmpConfig}
          metrics={bmpMetrics}
          onConfigChange={handleBmpConfigChange}
          onOffsetChange={(off) => setPosition(off, 'gfx')}
          onMarkRange={handleMarkRange}
        />
      </main>

      <StatusBar
        fileData={fileData}
        selectedIndex={selectedIndex}
        normalizedRange={normalizedRange}
        bmpOffset={bmpConfig.offset}
        stripCount={bmpConfig.stripCount}
        metrics={bmpMetrics}
      />
    </div>
  );
}

export default App;
