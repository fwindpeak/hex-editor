import { useRef } from 'react';
import type { TextEncoding } from '../types/hex';

interface HeaderBarProps {
  fileName: string;
  fileLength: number;
  encoding: TextEncoding;
  syncViews: boolean;
  onOpenFile: (data: Uint8Array, name: string) => void;
  onSaveFile: () => void;
  onLoadSample: () => void;
  onEncodingChange: (encoding: TextEncoding) => void;
  onSyncViewsChange: (sync: boolean) => void;
}

export function HeaderBar({
  fileName,
  fileLength,
  encoding,
  syncViews,
  onOpenFile,
  onSaveFile,
  onLoadSample,
  onEncodingChange,
  onSyncViewsChange,
}: HeaderBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    onOpenFile(new Uint8Array(buf), file.name);
    e.target.value = '';
  };

  return (
    <header className="top-header">
      <span className="brand">HEX 编辑器</span>
      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={handleFileChange}
      />
      <button
        type="button"
        className="primary"
        onClick={() => fileInputRef.current?.click()}
      >
        打开文件
      </button>
      <button type="button" onClick={onSaveFile} disabled={fileLength === 0}>
        保存文件
      </button>
      <button type="button" onClick={onLoadSample}>
        加载示例
      </button>

      <div className="divider" />

      <label htmlFor="encodingSelect">编码:</label>
      <select
        id="encodingSelect"
        value={encoding}
        onChange={(e) => onEncodingChange(e.target.value as TextEncoding)}
      >
        <option value="utf-8">UTF-8</option>
        <option value="gbk">GBK</option>
      </select>

      <div className="divider" />

      <label
        className="sync-label"
        title="开启后，HEX、文本、图形视图的位置偏移将自动同步"
      >
        <input
          type="checkbox"
          checked={syncViews}
          onChange={(e) => onSyncViewsChange(e.target.checked)}
        />
        同步三栏位置
      </label>

      <div className="file-info">
        {fileLength > 0
          ? `${fileName} (${fileLength.toLocaleString()} 字节)`
          : '未打开文件 (0 字节)'}
      </div>
    </header>
  );
}
