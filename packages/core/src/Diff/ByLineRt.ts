import { ComparisonPolicy } from '../ComparisonPolicy.js';
import type { CharSequenceInterface } from '../Entity/Character/CharSequenceInterface.js';
import { LineChunk } from '../Entity/Chunk/LineChunk.js';
import { DiffFragment } from '../Entity/LineFragmentSplitter/DiffFragment.js';
import { LineBlock } from '../Entity/LineFragmentSplitter/LineBlock.js';
import { Range } from '../Entity/Range.js';
import { Character } from '../Util/Character.js';
import { ByWordRt } from './ByWordRt.js';
import { DiffIterableUtil } from './DiffIterableUtil.js';
import { mergeTrivialAnchorRuns } from './HunkMerge.js';
import { shouldWholesaleReplace } from './HunkSimilarity.js';
import { diffNonEmptyLineChanges } from './LineChangeSlider.js';

export class ByLineRt {
  static compareAndSplit(
    text1: CharSequenceInterface,
    text2: CharSequenceInterface,
    policy: ComparisonPolicy,
  ): LineBlock[] {
    const lines1 = ByLineRt.getLineChunks(text1, policy);
    const lines2 = ByLineRt.getLineChunks(text2, policy);
    const lineChanges = mergeTrivialAnchorRuns(
      lines1,
      lines2,
      diffNonEmptyLineChanges(
        lines1,
        lines2,
        (chunk) => chunk.isBlank(),
        (left, right) =>
          [...DiffIterableUtil.diff(left, right).changes()]
            .filter((change) => !(change.start1 === change.end1 && change.start2 === change.end2))
            .map((change) => ({
              start1: change.start1,
              end1: change.end1,
              start2: change.start2,
              end2: change.end2,
            })),
      ),
    );
    const blocks: LineBlock[] = [];

    for (const change of lineChanges) {
      const start1 = ByLineRt.lineStartOffset(lines1, change.start1, text1.length());
      const end1 = ByLineRt.lineEndOffset(lines1, change.end1, start1);
      const start2 = ByLineRt.lineStartOffset(lines2, change.start2, text2.length());
      const end2 = ByLineRt.lineEndOffset(lines2, change.end2, start2);

      if (end1 < start1 || end2 < start2) {
        continue;
      }
      if (start1 === end1 && start2 === end2) {
        continue;
      }

      if (start1 === end1 || start2 === end2) {
        blocks.push(ByLineRt.wholeLineBlock(text1, text2, start1, end1, start2, end2));
        continue;
      }

      if (
        shouldWholesaleReplace(
          lines1,
          lines2,
          change.start1,
          change.end1,
          change.start2,
          change.end2,
        )
      ) {
        // One two-sided whole block; CLI stacks low-overlap pairs for display.
        blocks.push(ByLineRt.wholeLineBlock(text1, text2, start1, end1, start2, end2));
        continue;
      }

      const refined = ByWordRt.compareAndSplit(
        text1.subSequence(start1, end1),
        text2.subSequence(start2, end2),
        policy,
      );
      for (const block of refined) {
        blocks.push(
          new LineBlock(
            block.fragments,
            new Range(
              block.offsets.start1 + start1,
              block.offsets.end1 + start1,
              block.offsets.start2 + start2,
              block.offsets.end2 + start2,
            ),
            block.newlines1,
            block.newlines2,
          ),
        );
      }
    }

    return blocks;
  }

  static getLineChunks(text: CharSequenceInterface, policy: ComparisonPolicy): LineChunk[] {
    const chars = text.chars();
    const chunks: LineChunk[] = [];
    let start = 0;

    for (let index = 0; index < chars.length; index++) {
      if (chars[index] !== '\n') {
        continue;
      }
      chunks.push(ByLineRt.makeChunk(chars, start, index + 1, policy));
      start = index + 1;
    }

    if (start < chars.length) {
      chunks.push(ByLineRt.makeChunk(chars, start, chars.length, policy));
    }

    return chunks;
  }

  private static makeChunk(
    chars: string[],
    start: number,
    end: number,
    policy: ComparisonPolicy,
  ): LineChunk {
    const rawEnd = end > start && chars[end - 1] === '\n' ? end - 1 : end;
    const content = chars.slice(start, rawEnd).join('');
    return new LineChunk(start, end, ByLineRt.equalsKey(content, policy), content.trim() === '');
  }

  private static equalsKey(content: string, policy: ComparisonPolicy): string {
    switch (policy) {
      case ComparisonPolicy.DEFAULT:
        return content;
      case ComparisonPolicy.TRIM_WHITESPACES:
        return content.trim();
      case ComparisonPolicy.IGNORE_WHITESPACES:
        return [...content].filter((char) => !Character.isWhiteSpace(char)).join('');
      default:
        throw new Error('invalid policy');
    }
  }

  private static lineStartOffset(lines: LineChunk[], index: number, textLength: number): number {
    if (index < lines.length) {
      return lines[index]!.getOffset1();
    }
    return textLength;
  }

  private static lineEndOffset(lines: LineChunk[], index: number, startOffset: number): number {
    if (index <= 0) {
      return startOffset;
    }
    if (index <= lines.length) {
      return lines[index - 1]!.getOffset2();
    }
    return startOffset;
  }

  private static wholeLineBlock(
    text1: CharSequenceInterface,
    text2: CharSequenceInterface,
    start1: number,
    end1: number,
    start2: number,
    end2: number,
  ): LineBlock {
    return new LineBlock(
      [new DiffFragment(0, end1 - start1, 0, end2 - start2)],
      new Range(start1, end1, start2, end2),
      ByLineRt.countNewlinesInRange(text1, start1, end1),
      ByLineRt.countNewlinesInRange(text2, start2, end2),
    );
  }

  private static countNewlinesInRange(text: CharSequenceInterface, start: number, end: number): number {
    let count = 0;
    const chars = text.chars();
    for (let index = start; index < end; index++) {
      if (chars[index] === '\n') {
        count++;
      }
    }
    return count;
  }
}
