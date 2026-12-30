import type { Chunk, ChunkOptions, SourceDocument } from './types';

export interface TextPiece {
  text: string;
  start: number;
  end: number;
}

/**
 * Splits text into fixed-size windows that overlap by `overlap` characters.
 * Together the pieces must cover every character of the text.
 */
export function chunkText(text: string, { size, overlap }: ChunkOptions): TextPiece[] {
  if (!Number.isInteger(size) || size <= 0) throw new RangeError('size must be a positive integer');
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= size) {
    throw new RangeError('overlap must be an integer >= 0 and < size');
  }
  if (text.length === 0) return [];

  const step = size - overlap;
  const count = Math.max(1, Math.floor((text.length - overlap) / step));
  const pieces: TextPiece[] = [];
  for (let i = 0; i < count; i++) {
    const start = i * step;
    const end = Math.min(start + size, text.length);
    pieces.push({ text: text.slice(start, end), start, end });
  }
  return pieces;
}

export function chunkDocument(doc: SourceDocument, options: ChunkOptions): Chunk[] {
  return chunkText(doc.text, options).map((piece, index) => ({
    id: `${doc.id}#${index}`,
    docId: doc.id,
    index,
    text: piece.text,
    start: piece.start,
    end: piece.end,
    metadata: { ...doc.metadata },
  }));
}
