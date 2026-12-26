/** Reject client-supplied MIME labels that do not match the file signature. */
export function matchesMediaSignature(type: string, bytes: Uint8Array): boolean {
  const ascii = (start: number, count: number) => String.fromCharCode(...bytes.slice(start, start + count));
  if (type === 'image/jpeg' || type === 'image/jpg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value);
  if (type === 'image/webp') return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
  if (type === 'image/gif') return ['GIF87a', 'GIF89a'].includes(ascii(0, 6));
  if (type === 'image/avif') return ascii(4, 4) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 4));
  if (type === 'video/mp4' || type === 'video/quicktime') return ascii(4, 4) === 'ftyp';
  if (type === 'video/webm') return [0x1a, 0x45, 0xdf, 0xa3].every((value, i) => bytes[i] === value);
  return false;
}
