// 18a imageSize.ts
// Server-only. Reads the width and height of a PNG, JPEG or WebP file from its first bytes.
export function imageSize(b: Buffer): {width: number; height: number} | null {
  // PNG
  if (b.length > 24 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') {
    return {width: b.readUInt32BE(16), height: b.readUInt32BE(20)};
  }
  // JPEG: walk the segments until a "start of frame" marker.
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return {height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7)};
      }
      i += 2 + len;
    }
    return null;
  }
  // WebP
  if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return {width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3)};
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return {width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff)};
    }
    if (kind === 'VP8 ') return {width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff};
  }
  return null;
}
