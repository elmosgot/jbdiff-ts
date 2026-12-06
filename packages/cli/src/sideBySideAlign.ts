import type { Row, SegmentKind } from './sideBySideTypes.js';

export type AlignHost = {
  current(): Row;
  newRow(): void;
  finishLine(side: 'left' | 'right'): void;
  pushSide(side: 'left' | 'right', kind: SegmentKind, line: string, complete: boolean): void;
  appendLineToSide(side: 'left' | 'right', kind: SegmentKind, line: string): void;
  markOpenBoth(): void;
};

export function appendAlignedLinePairs(
  host: AlignHost,
  leftText: string,
  rightText: string,
  leftKind: SegmentKind,
  rightKind: SegmentKind,
): void {
  if (leftText === rightText) {
    appendIdenticalPairs(host, leftText, leftKind, rightKind);
    return;
  }
  appendZippedPairs(host, leftText, rightText, leftKind, rightKind);
}

function appendIdenticalPairs(
  host: AlignHost,
  text: string,
  leftKind: SegmentKind,
  rightKind: SegmentKind,
): void {
  const ends = text.endsWith('\n');
  const lines = text.split('\n');
  if (ends && lines[lines.length - 1] === '') {
    lines.pop();
  }
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      host.newRow();
    }
    host.appendLineToSide('left', leftKind, line);
    host.appendLineToSide('right', rightKind, line);
    const isLast = index === lines.length - 1;
    if (!isLast || ends) {
      host.finishLine('left');
      host.finishLine('right');
    } else {
      host.markOpenBoth();
    }
  }
}

function appendZippedPairs(
  host: AlignHost,
  leftText: string,
  rightText: string,
  leftKind: SegmentKind,
  rightKind: SegmentKind,
): void {
  const leftEnds = leftText.endsWith('\n');
  const rightEnds = rightText.endsWith('\n');
  const leftLines = leftText.split('\n');
  const rightLines = rightText.split('\n');
  if (leftEnds && leftLines[leftLines.length - 1] === '') leftLines.pop();
  if (rightEnds && rightLines[rightLines.length - 1] === '') rightLines.pop();
  let leftIndex = 0;
  let rightIndex = 0;
  let started = false;

  while (leftIndex < leftLines.length || rightIndex < rightLines.length) {
    if (leftIndex >= leftLines.length) {
      if (started) host.newRow();
      const isLast = rightIndex === rightLines.length - 1;
      host.pushSide('right', rightKind, rightLines[rightIndex] ?? '', !isLast || rightEnds);
      rightIndex++;
      started = true;
      continue;
    }
    if (rightIndex >= rightLines.length) {
      if (started) host.newRow();
      const isLast = leftIndex === leftLines.length - 1;
      host.pushSide('left', leftKind, leftLines[leftIndex] ?? '', !isLast || leftEnds);
      leftIndex++;
      started = true;
      continue;
    }

    const leftLine = leftLines[leftIndex]!;
    const rightLine = rightLines[rightIndex]!;
    if (leftLine === '' && rightLine !== '') {
      leftIndex++;
      host.finishLine('left');
      continue;
    }
    if (rightLine === '' && leftLine !== '') {
      rightIndex++;
      host.finishLine('right');
      continue;
    }
    if (leftLine === '' && rightLine === '') {
      leftIndex++;
      rightIndex++;
      host.finishLine('left');
      host.finishLine('right');
      continue;
    }
    if (started) host.newRow();
    const leftLast = leftIndex === leftLines.length - 1;
    const rightLast = rightIndex === rightLines.length - 1;
    if (leftLine !== '') {
      host.pushSide('left', leftKind, leftLine, !leftLast || leftEnds);
    } else if (!leftLast || leftEnds) {
      host.finishLine('left');
    }
    if (rightLine !== '') {
      host.pushSide('right', rightKind, rightLine, !rightLast || rightEnds);
    } else if (!rightLast || rightEnds) {
      host.finishLine('right');
    }
    leftIndex++;
    rightIndex++;
    started = true;
  }
}
