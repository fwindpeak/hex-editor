export type TextEncoding = 'utf-8' | 'gbk';

export type SearchMode = 'hex' | 'utf-8' | 'gbk';

export type PositionSource = 'hex' | 'text' | 'gfx' | 'search' | 'jump';

export type BmpStepMode = 'page' | 'frame' | 'row' | '1' | '8' | '16' | '32' | '64';

export interface TextToken {
  start: number;
  end: number;
  text: string;
  isCtrl: boolean;
}

export interface BmpConfig {
  width: number;
  height: number;
  zoom: number;
  offset: number;
  step: BmpStepMode;
  stripCount: number;
  invert: boolean;
  lsbFirst: boolean;
  showGrid: boolean;
}

export interface BmpMetrics {
  width: number;
  height: number;
  bytesPerRow: number;
  frameBytes: number;
  totalBytes: number;
}

export interface NormalizedRange {
  start: number;
  end: number;
  length: number;
}
