import { TextPartType, type TextPart } from '@jbdiff/core';
import { buildSideBySideRows, type Segment } from './sideBySide.js';

export type { Row, Segment, SegmentKind } from './sideBySide.js';
export { buildSideBySideRows } from './sideBySide.js';

export interface RenderOptions {
  color: boolean;
}

const ANSI = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
};

function paint(text: string, code: string, color: boolean): string {
  return color ? `${code}${text}${ANSI.reset}` : text;
}

function visibleLength(text: string): number {
  return text.replace(/\x1b\[[0-9;]*m/g, '').length;
}

function paintSegment(segment: Segment, options: RenderOptions): string {
  switch (segment.kind) {
    case 'removed':
      return paint(segment.text, ANSI.red, options.color);
    case 'added':
      return paint(segment.text, ANSI.green, options.color);
    default:
      return segment.text;
  }
}

function renderRowSegments(segments: Segment[], options: RenderOptions): string {
  return segments.map((segment) => paintSegment(segment, options)).join('');
}

export function renderInline(parts: Iterable<TextPart>, options: RenderOptions): string {
  let out = '';
  for (const [type, text] of parts) {
    switch (type) {
      case TextPartType.UNCHANGED_BEFORE:
        break;
      case TextPartType.UNCHANGED_AFTER:
        out += text;
        break;
      case TextPartType.REMOVED:
        out += paint(text, ANSI.red, options.color);
        break;
      case TextPartType.ADDED:
        out += paint(text, ANSI.green, options.color);
        break;
    }
  }
  return out;
}

export function renderSideBySide(parts: Iterable<TextPart>, options: RenderOptions): string {
  const rows = buildSideBySideRows(parts);
  const minWidth = 40;
  let maxLeftWidth = minWidth;

  const renderedRows = rows.map((row) => {
    const leftText = renderRowSegments(row.left, options);
    maxLeftWidth = Math.max(maxLeftWidth, visibleLength(leftText));
    return {
      row,
      leftText,
      rightText: renderRowSegments(row.right, options),
    };
  });

  return renderedRows
    .map(({ row, leftText, rightText }) => {
      const leftGutter = row.left.some((segment) => segment.kind === 'removed') ? '−' : ' ';
      const rightGutter = row.right.some((segment) => segment.kind === 'added') ? '+' : ' ';
      const paddedLeft = leftText + ' '.repeat(Math.max(0, maxLeftWidth - visibleLength(leftText)));
      return `${leftGutter} ${paddedLeft}  ${rightGutter} ${rightText}`;
    })
    .join('\n');
}
