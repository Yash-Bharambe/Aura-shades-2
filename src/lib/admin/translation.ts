const MAX_TRANSLATION_CHUNK_BYTES = 450;

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function splitOversizedToken(token: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let chunk = "";
  for (const character of token) {
    if (chunk && byteLength(chunk + character) > maxBytes) {
      chunks.push(chunk);
      chunk = character;
    } else {
      chunk += character;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export function splitTranslationText(
  text: string,
  maxBytes = MAX_TRANSLATION_CHUNK_BYTES
): string[] {
  if (!text) return [];
  const chunks: string[] = [];
  let chunk = "";
  const tokens = text.match(/\s+|[^\s]+/gu) ?? [];

  for (const token of tokens) {
    const pieces =
      byteLength(token) > maxBytes
        ? splitOversizedToken(token, maxBytes)
        : [token];
    for (const piece of pieces) {
      if (chunk && byteLength(chunk + piece) > maxBytes) {
        chunks.push(chunk);
        chunk = "";
      }
      chunk += piece;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}
