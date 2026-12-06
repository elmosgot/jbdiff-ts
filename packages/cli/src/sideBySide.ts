import { TextPartType, type TextPart } from '@jbdiff/core';
import { SideBySideBuilder } from './sideBySideBuilder.js';
import type { Row } from './sideBySideTypes.js';

export type { Row, Segment, SegmentKind } from './sideBySideTypes.js';

export function buildSideBySideRows(parts: Iterable<TextPart>): Row[] {
  const builder = new SideBySideBuilder();
  let pendingBefore: string | null = null;
  let pendingRemoved: string | null = null;

  const takeTrailingSharedUnchanged = (): string => {
    const rows = builder.rows;
    const current = rows[rows.length - 1];
    if (!current) return '';
    const left = current.left[current.left.length - 1];
    const right = current.right[current.right.length - 1];
    if (!left || !right) return '';
    if (left.kind !== 'unchanged' || right.kind !== 'unchanged' || left.text !== right.text) {
      return '';
    }
    if (left.text.includes('\n')) return '';
    current.left.pop();
    current.right.pop();
    return left.text;
  };

  const flushPendingRemoved = (nextBeforeText = ''): string => {
    if (pendingRemoved === null) {
      return nextBeforeText;
    }
    const trailingPrefix = takeTrailingSharedUnchanged();
    if (trailingPrefix !== '') {
      pendingRemoved = trailingPrefix + pendingRemoved;
    }

    let beforeText = nextBeforeText;
    let newlineCount = 0;
    while (newlineCount < beforeText.length && beforeText[newlineCount] === '\n') {
      newlineCount++;
    }
    if (newlineCount > 0) {
      pendingRemoved += beforeText.slice(0, newlineCount);
      beforeText = beforeText.slice(newlineCount);
    }

    if (
      pendingRemoved.length > 0 &&
      !pendingRemoved.endsWith('\n') &&
      beforeText !== '' &&
      beforeText[0] !== '\n'
    ) {
      const lastNewline = pendingRemoved.lastIndexOf('\n');
      if (lastNewline >= 0) {
        const trailingLinePrefix = pendingRemoved.slice(lastNewline + 1);
        pendingRemoved = pendingRemoved.slice(0, lastNewline + 1);
        beforeText = trailingLinePrefix + beforeText;
      }
    }

    builder.appendChangePair(pendingRemoved, '');
    pendingRemoved = null;
    return beforeText;
  };

  for (const [type, text] of parts) {
    switch (type) {
      case TextPartType.UNCHANGED_BEFORE:
        pendingBefore = flushPendingRemoved(text);
        break;
      case TextPartType.UNCHANGED_AFTER:
        flushPendingRemoved();
        builder.appendUnchangedPair(pendingBefore ?? '', text);
        pendingBefore = null;
        break;
      case TextPartType.REMOVED:
        flushPendingRemoved();
        pendingRemoved = text;
        break;
      case TextPartType.ADDED:
        builder.appendChangePair(pendingRemoved ?? '', text);
        pendingRemoved = null;
        break;
    }
  }
  flushPendingRemoved();

  return builder.rows.filter((row) => row.left.length > 0 || row.right.length > 0);
}
