import type { SearchMode, TextEncoding, TextToken } from '../types/hex';

let gbkEncodeMap: Map<string, [number, number]> | null = null;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatHex(value: number, pad = 0): string {
  const hex = value.toString(16).toUpperCase();
  return pad > 0 ? hex.padStart(pad, '0') : hex;
}

export function parseHexOffset(raw: string): number | null {
  const cleaned = raw.trim().replace(/^0x/i, '');
  if (!cleaned || !/^[0-9a-fA-F]+$/.test(cleaned)) {
    return null;
  }
  const parsed = parseInt(cleaned, 16);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * 按当前编码将窗口内字节精准切分为字符 Token（带起止字节索引）
 */
export function tokenizeWindow(
  data: Uint8Array,
  start: number,
  end: number,
  encoding: TextEncoding
): TextToken[] {
  const tokens: TextToken[] = [];
  const decoder = new TextDecoder(encoding, { fatal: false });
  let i = start;

  while (i < end) {
    let len = 1;
    const b0 = data[i];

    if (encoding === 'utf-8') {
      if (b0 < 0x80) {
        len = 1;
      } else if ((b0 & 0xe0) === 0xc0 && i + 1 < end && (data[i + 1] & 0xc0) === 0x80) {
        len = 2;
      } else if (
        (b0 & 0xf0) === 0xe0 &&
        i + 2 < end &&
        (data[i + 1] & 0xc0) === 0x80 &&
        (data[i + 2] & 0xc0) === 0x80
      ) {
        len = 3;
      } else if (
        (b0 & 0xf8) === 0xf0 &&
        i + 3 < end &&
        (data[i + 1] & 0xc0) === 0x80 &&
        (data[i + 2] & 0xc0) === 0x80 &&
        (data[i + 3] & 0xc0) === 0x80
      ) {
        len = 4;
      } else {
        len = 1;
      }
    } else {
      // GBK
      if (b0 < 0x80) {
        len = 1;
      } else if (
        b0 >= 0x81 &&
        b0 <= 0xfe &&
        i + 1 < end &&
        data[i + 1] >= 0x40 &&
        data[i + 1] <= 0xfe &&
        data[i + 1] !== 0x7f
      ) {
        len = 2;
      } else {
        len = 1;
      }
    }

    const slice = data.subarray(i, i + len);
    let text = decoder.decode(slice);
    let isCtrl = false;
    if (len === 1 && (b0 < 0x20 || b0 === 0x7f)) {
      text = '.';
      isCtrl = true;
    }

    tokens.push({ start: i, end: i + len, text, isCtrl });
    i += len;
  }

  return tokens;
}

/**
 * 惰性构建 Unicode -> GBK 编码表（用于 GBK 搜索）
 */
function getGbkEncodeMap(): Map<string, [number, number]> {
  if (gbkEncodeMap) return gbkEncodeMap;

  gbkEncodeMap = new Map();
  const pairs: number[] = [];
  for (let b1 = 0x81; b1 <= 0xfe; b1++) {
    for (let b2 = 0x40; b2 <= 0xfe; b2++) {
      if (b2 === 0x7f) continue;
      pairs.push(b1, b2, 0x00);
    }
  }

  const decoded = new TextDecoder('gbk', { fatal: false })
    .decode(new Uint8Array(pairs))
    .split('\x00');

  let idx = 0;
  for (let b1 = 0x81; b1 <= 0xfe; b1++) {
    for (let b2 = 0x40; b2 <= 0xfe; b2++) {
      if (b2 === 0x7f) continue;
      const ch = decoded[idx++];
      if (ch && ch.length === 1 && ch !== '\uFFFD' && !gbkEncodeMap.has(ch)) {
        gbkEncodeMap.set(ch, [b1, b2]);
      }
    }
  }
  return gbkEncodeMap;
}

export function encodeToGbk(str: string): { bytes?: Uint8Array; error?: string } {
  const map = getGbkEncodeMap();
  const out: number[] = [];
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code < 0x80) {
      out.push(code);
    } else {
      const pair = map.get(ch);
      if (!pair) {
        return { error: `字符 "${ch}" 无法编码为 GBK` };
      }
      out.push(pair[0], pair[1]);
    }
  }
  return { bytes: new Uint8Array(out) };
}

export function parseSearchPattern(
  raw: string,
  mode: SearchMode
): { bytes?: Uint8Array; error?: string } {
  if (!raw.trim()) return { error: '请输入搜索内容' };

  if (mode === 'hex') {
    const cleaned = raw.replace(/0x/gi, '').replace(/[\s,:-]+/g, '');
    if (!/^[0-9a-fA-F]+$/.test(cleaned) || cleaned.length % 2 !== 0) {
      return { error: 'HEX 格式无效' };
    }
    const bytes = new Uint8Array(cleaned.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
    }
    return { bytes };
  }

  if (mode === 'utf-8') {
    return { bytes: new TextEncoder().encode(raw) };
  }

  if (mode === 'gbk') {
    return encodeToGbk(raw);
  }

  return { error: '未知搜索模式' };
}

export function findMatches(
  data: Uint8Array,
  pattern: Uint8Array,
  maxMatches = 5000
): number[] {
  const matches: number[] = [];
  if (pattern.length === 0 || data.length < pattern.length) return matches;

  const limit = data.length - pattern.length;
  for (let i = 0; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < pattern.length; j++) {
      if (data[i + j] !== pattern[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      matches.push(i);
      if (matches.length >= maxMatches) break;
    }
  }
  return matches;
}
