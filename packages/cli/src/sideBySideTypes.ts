export type SegmentKind = 'unchanged' | 'removed' | 'added';
export type Segment = { kind: SegmentKind; text: string };
export type Row = {
  left: Segment[];
  right: Segment[];
  leftLine?: number;
  rightLine?: number;
};

export function splitLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function rowHasInlineContent(row: Row): boolean {
  return [...row.left, ...row.right].some((segment) => segment.text !== '');
}
