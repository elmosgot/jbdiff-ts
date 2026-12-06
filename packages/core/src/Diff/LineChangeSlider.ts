import type { LineChunk } from '../Entity/Chunk/LineChunk.js';

export type LineChange = { start1: number; end1: number; start2: number; end2: number };

/**
 * Diff non-empty lines, slide pure insert/delete windows off repeated
 * boundaries (e.g. `});`), then map ranges back onto the full line list.
 */
export function diffNonEmptyLineChanges(
  lines1: LineChunk[],
  lines2: LineChunk[],
  isEmpty: (chunk: LineChunk) => boolean,
  diff: (left: LineChunk[], right: LineChunk[]) => LineChange[],
): LineChange[] {
  const filtered1: number[] = [];
  const filtered2: number[] = [];
  const chunks1: LineChunk[] = [];
  const chunks2: LineChunk[] = [];

  for (let index = 0; index < lines1.length; index++) {
    if (isEmpty(lines1[index]!)) {
      continue;
    }
    filtered1.push(index);
    chunks1.push(lines1[index]!);
  }
  for (let index = 0; index < lines2.length; index++) {
    if (isEmpty(lines2[index]!)) {
      continue;
    }
    filtered2.push(index);
    chunks2.push(lines2[index]!);
  }

  return diff(chunks1, chunks2).map((change) => {
    const slid = slideOneSidedChange(chunks1, chunks2, change.start1, change.end1, change.start2, change.end2);
    return {
      start1: mapFilteredStart(filtered1, slid.start1, lines1.length),
      end1: mapFilteredEnd(filtered1, slid.end1, lines1.length),
      start2: mapFilteredStart(filtered2, slid.start2, lines2.length),
      end2: mapFilteredEnd(filtered2, slid.end2, lines2.length),
    };
  });
}

/** Slide pure insert/delete windows off repeated boundary lines (e.g. `});`). */
export function slideOneSidedChange(
  lines1: LineChunk[],
  lines2: LineChunk[],
  start1: number,
  end1: number,
  start2: number,
  end2: number,
): LineChange {
  // Keep empty-side start==end while sliding, otherwise mapped full-line
  // indices invert (start > end) and DiffFragment construction throws.
  if (start2 === end2 && start1 < end1) {
    while (end1 < lines1.length && start1 < end1 && lines1[start1]!.equals(lines1[end1]!)) {
      start1++;
      end1++;
      start2++;
      end2++;
    }
  }

  if (start1 === end1 && start2 < end2) {
    while (end2 < lines2.length && start2 < end2 && lines2[start2]!.equals(lines2[end2]!)) {
      start1++;
      end1++;
      start2++;
      end2++;
    }
  }

  return { start1, end1, start2, end2 };
}

function mapFilteredStart(filtered: number[], filteredIndex: number, lineCount: number): number {
  if (filteredIndex < filtered.length) {
    return filtered[filteredIndex]!;
  }
  return lineCount;
}

function mapFilteredEnd(filtered: number[], filteredIndex: number, lineCount: number): number {
  if (filteredIndex < filtered.length) {
    return filtered[filteredIndex]!;
  }
  return lineCount;
}
