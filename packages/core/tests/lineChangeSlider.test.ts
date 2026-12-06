import { describe, expect, it } from 'vitest';
import { LineChunk } from '../src/Entity/Chunk/LineChunk.js';
import { slideOneSidedChange } from '../src/Diff/LineChangeSlider.js';

function line(key: string): LineChunk {
  return new LineChunk(0, 1, key, false);
}

describe('slideOneSidedChange', () => {
  it('keeps empty side start==end when sliding an insert past repeated boundaries', () => {
    const left = [line('a'), line('});'), line('});')];
    const right = [line('a'), line('});'), line('inserted'), line('});')];
    // Pure insert after first }); in filtered view: start1=end1=2, start2=2, end2=3
    const slid = slideOneSidedChange(left, right, 2, 2, 2, 3);
    expect(slid.start1).toBe(slid.end1);
    expect(slid.start2).toBeLessThanOrEqual(slid.end2);
  });

  it('keeps empty side start==end when sliding a delete past repeated boundaries', () => {
    const left = [line('a'), line('});'), line('removed'), line('});')];
    const right = [line('a'), line('});'), line('});')];
    const slid = slideOneSidedChange(left, right, 2, 3, 2, 2);
    expect(slid.start2).toBe(slid.end2);
    expect(slid.start1).toBeLessThanOrEqual(slid.end1);
  });
});
