// Text decoding for imported files.
//
// Bank exports are not consistently UTF-8: German exports frequently use
// Windows-1252, where an umlaut would become a replacement character under a
// strict UTF-8 read. The decoder therefore reads as UTF-8 first and only falls
// back to Windows-1252 when the result actually contains replacement
// characters, so a correctly encoded file is never mis-read.

export function decodeBytes(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!utf8.includes('\uFFFD')) return utf8
  return new TextDecoder('windows-1252').decode(bytes)
}
