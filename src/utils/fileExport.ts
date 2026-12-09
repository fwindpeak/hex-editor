export function downloadBinary(data: Uint8Array | ArrayBuffer, filename: string, mime = 'application/octet-stream'): void {
  const blob = new Blob([data instanceof Uint8Array ? data : new Uint8Array(data)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildSliceFilename(originalName: string, start: number, end: number): string {
  const dotIdx = originalName.lastIndexOf('.');
  const base = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  const startHex = start.toString(16).toUpperCase();
  const endHex = end.toString(16).toUpperCase();
  return `${base}_0x${startHex}-0x${endHex}.bin`;
}
