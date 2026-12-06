import type { LineChunk } from '../Entity/Chunk/LineChunk.js';
import { shouldWholesaleReplace } from './HunkSimilarity.js';
import type { LineChange } from './LineChangeSlider.js';

const MAX_TRIVIAL_GAP_LINES = 2;
const PUNCT_ONLY = /^[)\]};,([{]+$/;
const IDENT_COMMA = /^\$?[A-Za-z_]\w*,?$/;

function isTrivialKey(key: string): boolean {
  return PUNCT_ONLY.test(key) || IDENT_COMMA.test(key);
}

function gapIsTrivial(lines: LineChunk[], start: number, end: number): boolean {
  if (end < start) {
    return false;
  }
  let nonBlank = 0;
  for (let index = start; index < end; index++) {
    const line = lines[index];
    if (!line || line.isBlank()) {
      continue;
    }
    nonBlank++;
    if (nonBlank > MAX_TRIVIAL_GAP_LINES) {
      return false;
    }
    if (!isTrivialKey(line.getEqualsKey())) {
      return false;
    }
  }
  return true;
}

function canMergeNeighbours(
  lines1: LineChunk[],
  lines2: LineChunk[],
  left: LineChange,
  right: LineChange,
): boolean {
  if (left.end1 > right.start1 || left.end2 > right.start2) {
    return false;
  }
  return (
    gapIsTrivial(lines1, left.end1, right.start1) &&
    gapIsTrivial(lines2, left.end2, right.start2)
  );
}

function mergeRun(changes: LineChange[]): LineChange {
  const first = changes[0]!;
  const last = changes[changes.length - 1]!;
  return {
    start1: first.start1,
    end1: last.end1,
    start2: first.start2,
    end2: last.end2,
  };
}

/**
 * Collapse neighbouring line changes separated only by short trivial
 * unchanged anchors (e.g. `);`, `$document,`) when the merged span is a
 * wholesale rewrite. Otherwise leave the original changes untouched.
 */
export function mergeTrivialAnchorRuns(
  lines1: LineChunk[],
  lines2: LineChunk[],
  changes: LineChange[],
): LineChange[] {
  if (changes.length < 2) {
    return changes;
  }

  const result: LineChange[] = [];
  let index = 0;
  while (index < changes.length) {
    let end = index + 1;
    while (
      end < changes.length &&
      canMergeNeighbours(lines1, lines2, changes[end - 1]!, changes[end]!)
    ) {
      end++;
    }
    if (end > index + 1) {
      const run = changes.slice(index, end);
      const merged = mergeRun(run);
      if (
        shouldWholesaleReplace(
          lines1,
          lines2,
          merged.start1,
          merged.end1,
          merged.start2,
          merged.end2,
        )
      ) {
        result.push(merged);
      } else {
        result.push(...run);
      }
      index = end;
      continue;
    }
    result.push(changes[index]!);
    index++;
  }
  return result;
}
