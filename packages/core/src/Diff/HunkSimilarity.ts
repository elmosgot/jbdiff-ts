import type { LineChunk } from '../Entity/Chunk/LineChunk.js';

const WHOLESALE_MIN_LINES = 8;
const WHOLESALE_JACCARD_MAX = 0.3;

function keyCounts(lines: LineChunk[], start: number, end: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (let index = start; index < end; index++) {
    const line = lines[index];
    if (!line || line.isBlank()) {
      continue;
    }
    const key = line.getEqualsKey();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function nonBlankCount(lines: LineChunk[], start: number, end: number): number {
  let count = 0;
  for (let index = start; index < end; index++) {
    const line = lines[index];
    if (line && !line.isBlank()) {
      count++;
    }
  }
  return count;
}

/** Multiset Jaccard on non-blank line equality keys inside a hunk. */
export function lineJaccard(
  lines1: LineChunk[],
  lines2: LineChunk[],
  start1: number,
  end1: number,
  start2: number,
  end2: number,
): number {
  const left = keyCounts(lines1, start1, end1);
  const right = keyCounts(lines2, start2, end2);
  let intersection = 0;
  let union = 0;
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(key) ?? 0;
    const b = right.get(key) ?? 0;
    intersection += Math.min(a, b);
    union += Math.max(a, b);
  }
  if (union === 0) {
    return 1;
  }
  return intersection / union;
}

/**
 * Large two-sided hunks with few shared whole lines skip word LCS and
 * render as a wholesale replace (delete block + add block).
 */
export function shouldWholesaleReplace(
  lines1: LineChunk[],
  lines2: LineChunk[],
  start1: number,
  end1: number,
  start2: number,
  end2: number,
): boolean {
  const maxLines = Math.max(
    nonBlankCount(lines1, start1, end1),
    nonBlankCount(lines2, start2, end2),
  );
  if (maxLines < WHOLESALE_MIN_LINES) {
    return false;
  }
  return lineJaccard(lines1, lines2, start1, end1, start2, end2) < WHOLESALE_JACCARD_MAX;
}
