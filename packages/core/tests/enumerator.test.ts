import { describe, expect, it } from 'vitest';
import { ComparisonPolicy } from '../src/ComparisonPolicy.js';
import { ByCharRt } from '../src/Diff/ByCharRt.js';
import { ByLineRt } from '../src/Diff/ByLineRt.js';
import { ByWordRt } from '../src/Diff/ByWordRt.js';
import { CharSequence } from '../src/Entity/Character/CharSequence.js';
import type { Equatable } from '../src/Entity/EquatableInterface.js';
import { Enumerator } from '../src/Util/Enumerator.js';

/**
 * Reference copy of the pre-fix linear-scan Enumerator.
 * Kept here so production IDs must stay identical for every token stream.
 */
class LinearScanEnumerator {
  private readonly numbers = new Map<number, number | Equatable>();
  private nextNumber = 1;

  enumerate(objects: Array<number | Equatable>, startShift: number, endCut: number): number[] {
    const len = objects.length - endCut;
    const idx: number[] = [];
    for (let i = startShift; i < len; i++) {
      idx.push(this.enumerateObject(objects[i]!));
    }
    return idx;
  }

  private enumerateObject(object: number | Equatable): number {
    let number = this.getInt(object);
    if (number === 0) {
      number = this.nextNumber++;
      this.numbers.set(number, object);
    }
    return number;
  }

  private getInt(object: number | Equatable): number {
    for (const [number, entry] of this.numbers) {
      if (
        typeof entry === 'object' &&
        typeof object === 'object' &&
        'equals' in entry &&
        'equals' in object
      ) {
        if ((entry as Equatable).equals(object as Equatable)) {
          return number;
        }
      } else if (entry === object) {
        return number;
      }
    }
    return 0;
  }
}

function enumerateBoth(objects1: Array<number | Equatable>, objects2: Array<number | Equatable>) {
  const linear = new LinearScanEnumerator();
  const hashed = new Enumerator();
  return {
    linear: [...linear.enumerate(objects1, 0, 0), ...linear.enumerate(objects2, 0, 0)],
    hashed: [...hashed.enumerate(objects1, 0, 0), ...hashed.enumerate(objects2, 0, 0)],
  };
}

describe('Enumerator hashed lookup matches linear scan', () => {
  it('assigns identical IDs for LineChunk streams', () => {
    const before = 'alpha\nbeta\ngamma\nalpha\n';
    const after = 'alpha\nbetaX\ngamma\nalpha\n';
    const lines1 = ByLineRt.getLineChunks(CharSequence.fromString(before), ComparisonPolicy.DEFAULT);
    const lines2 = ByLineRt.getLineChunks(CharSequence.fromString(after), ComparisonPolicy.DEFAULT);
    const { linear, hashed } = enumerateBoth(lines1, lines2);
    expect(hashed).toEqual(linear);
  });

  it('assigns identical IDs for WordChunk and NewLineChunk streams', () => {
    const before = 'hello world\nfoo bar\nhello\n';
    const after = 'hello qux\nfoo bar\nhello\n';
    const words1 = ByWordRt.getInlineChunks(CharSequence.fromString(before));
    const words2 = ByWordRt.getInlineChunks(CharSequence.fromString(after));
    const { linear, hashed } = enumerateBoth(words1, words2);
    expect(hashed).toEqual(linear);
  });

  it('assigns identical IDs for punctuation code-point number streams', () => {
    const before = CharSequence.fromString('a(b), c; d{e}');
    const after = CharSequence.fromString('a(b), c; x{e}');
    const chars1 = ByCharRt.getPunctuationChars(before).codePoints;
    const chars2 = ByCharRt.getPunctuationChars(after).codePoints;
    const { linear, hashed } = enumerateBoth(chars1, chars2);
    expect(hashed).toEqual(linear);
  });

  it('assigns identical IDs across a mixed real compare-sized token mix', () => {
    const before = `switch ($strategy) {
    case RateLimiterConfig::FIXED_WINDOW:
        return new FixedWindow($this->redisService->getConnection(), $config);
}`;
    const after = `return match ($strategy) {
    RateLimiterConfig::FIXED_WINDOW => new FixedWindow($this->redisService->getConnection(), $config),
};`;
    const seq1 = CharSequence.fromString(before);
    const seq2 = CharSequence.fromString(after);

    const lines1 = ByLineRt.getLineChunks(seq1, ComparisonPolicy.DEFAULT);
    const lines2 = ByLineRt.getLineChunks(seq2, ComparisonPolicy.DEFAULT);
    const words1 = ByWordRt.getInlineChunks(seq1);
    const words2 = ByWordRt.getInlineChunks(seq2);
    const punct1 = ByCharRt.getPunctuationChars(seq1).codePoints;
    const punct2 = ByCharRt.getPunctuationChars(seq2).codePoints;

    for (const [left, right] of [
      [lines1, lines2],
      [words1, words2],
      [punct1, punct2],
    ] as Array<[Array<number | Equatable>, Array<number | Equatable>]>) {
      const { linear, hashed } = enumerateBoth(left, right);
      expect(hashed).toEqual(linear);
    }
  });
});
