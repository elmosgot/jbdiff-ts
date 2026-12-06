import { describe, expect, it } from 'vitest';
import { ComparisonPolicy } from '../src/ComparisonPolicy.js';
import { CharSequence } from '../src/Entity/Character/CharSequence.js';
import { ByLineRt } from '../src/Diff/ByLineRt.js';
import { lineJaccard, shouldWholesaleReplace } from '../src/Diff/HunkSimilarity.js';

function chunks(text: string) {
  return ByLineRt.getLineChunks(CharSequence.fromString(text), ComparisonPolicy.TRIM_WHITESPACES);
}

describe('HunkSimilarity', () => {
  it('scores identical line sets as Jaccard 1', () => {
    const lines = chunks('a\nb\nc\n');
    expect(lineJaccard(lines, lines, 0, 3, 0, 3)).toBe(1);
    expect(shouldWholesaleReplace(lines, lines, 0, 3, 0, 3)).toBe(false);
  });

  it('wholesale-replaces large low-overlap hunks', () => {
    const left = chunks(
      Array.from({ length: 10 }, (_, i) => `oldLine${i}($document);`).join('\n') + '\n',
    );
    const right = chunks(
      Array.from({ length: 8 }, (_, i) => `newLine${i}($document);`).join('\n') + '\n',
    );
    expect(lineJaccard(left, right, 0, 10, 0, 8)).toBeLessThan(0.3);
    expect(shouldWholesaleReplace(left, right, 0, 10, 0, 8)).toBe(true);
  });

  it('keeps word diff for small hunks even with low overlap', () => {
    const left = chunks('foo($document);\nbar($category);\n');
    const right = chunks('baz($document);\nqux($category);\n');
    expect(shouldWholesaleReplace(left, right, 0, 2, 0, 2)).toBe(false);
  });
});
