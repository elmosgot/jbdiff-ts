import { appendAlignedLinePairs } from './sideBySideAlign.js';
import { appendZippedChangeLines } from './sideBySideStack.js';
import {
  rowHasInlineContent,
  splitLines,
  type Row,
  type SegmentKind,
} from './sideBySideTypes.js';

/** Builds side-by-side rows with open-line continuation and absolute line stamps. */
export class SideBySideBuilder {
  readonly rows: Row[] = [{ left: [], right: [] }];
  private openLeft: Row | null = null;
  private openRight: Row | null = null;
  private oldLine = 1;
  private newLine = 1;

  current(): Row {
    return this.rows[this.rows.length - 1]!;
  }

  newRow(): void {
    this.rows.push({ left: [], right: [] });
  }

  private stamp(row: Row, side: 'left' | 'right'): void {
    if (side === 'left' && !row.leftLine) {
      row.leftLine = this.oldLine;
      return;
    }
    if (side === 'right' && !row.rightLine) {
      row.rightLine = this.newLine;
    }
  }

  finishLine(side: 'left' | 'right'): void {
    if (side === 'left') {
      this.oldLine++;
      this.openLeft = null;
      return;
    }
    this.newLine++;
    this.openRight = null;
  }

  markOpenBoth(): void {
    this.openLeft = this.current();
    this.openRight = this.current();
  }

  /** Append onto an open same-file line; returns unconsumed text. */
  continueOpen(side: 'left' | 'right', kind: SegmentKind, text: string): string {
    const open = side === 'left' ? this.openLeft : this.openRight;
    if (!open || text === '' || text.startsWith('\n')) {
      return text;
    }
    const newline = text.indexOf('\n');
    if (newline < 0) {
      open[side].push({ kind, text });
      this.stamp(open, side);
      return '';
    }
    open[side].push({ kind, text: text.slice(0, newline) });
    this.stamp(open, side);
    this.finishLine(side);
    return text.slice(newline + 1);
  }

  pushSide(
    side: 'left' | 'right',
    kind: SegmentKind,
    line: string,
    complete: boolean,
  ): void {
    const row = this.current();
    row[side].push({ kind, text: line });
    this.stamp(row, side);
    if (complete) {
      this.finishLine(side);
      return;
    }
    if (side === 'left') {
      this.openLeft = row;
      return;
    }
    this.openRight = row;
  }

  appendLineToSide(side: 'left' | 'right', kind: SegmentKind, line: string): void {
    if (line === '') {
      return;
    }
    this.current()[side].push({ kind, text: line });
    this.stamp(this.current(), side);
  }

  private newRowAfterOpenContinue(
    leftWasOpen: boolean,
    rightWasOpen: boolean,
    leftText: string,
    rightText: string,
  ): void {
    if (!(leftWasOpen || rightWasOpen)) {
      return;
    }
    if (leftText === '' && rightText === '') {
      return;
    }
    if (rowHasInlineContent(this.current())) {
      this.newRow();
    }
  }

  /** True when remaining text would land on a side that is not still open. */
  private needsNewRowForRemaining(leftText: string, rightText: string): boolean {
    const current = this.current();
    if (!rowHasInlineContent(current)) {
      return false;
    }
    const leftNeeds =
      leftText !== '' && !leftText.startsWith('\n') && this.openLeft === null;
    const rightNeeds =
      rightText !== '' && !rightText.startsWith('\n') && this.openRight === null;
    return leftNeeds || rightNeeds;
  }

  appendUnchangedPair(leftText: string, rightText: string): void {
    const leftWasOpen = this.openLeft !== null;
    const rightWasOpen = this.openRight !== null;
    leftText = this.continueOpen('left', 'unchanged', leftText);
    rightText = this.continueOpen('right', 'unchanged', rightText);
    if (leftText === '' && rightText === '') {
      return;
    }
    this.newRowAfterOpenContinue(leftWasOpen, rightWasOpen, leftText, rightText);
    if (this.needsNewRowForRemaining(leftText, rightText)) {
      this.newRow();
    }
    appendAlignedLinePairs(this, leftText, rightText, 'unchanged', 'unchanged');
  }

  appendChangePair(removed: string, added: string): void {
    const leftWasOpen = this.openLeft !== null;
    const rightWasOpen = this.openRight !== null;
    removed = this.continueOpen('left', 'removed', removed);
    added = this.continueOpen('right', 'added', added);
    if (removed === '' && added === '') {
      return;
    }
    this.newRowAfterOpenContinue(leftWasOpen, rightWasOpen, removed, added);
    const leftLines = splitLines(removed);
    const rightLines = splitLines(added);
    const firstAddedLine = rightLines[0] ?? '';
    const isSameLineSuffix = (line: string) => line === '' || /^[, \t]*$/.test(line);
    const sameLineSuffixOnOpen =
      this.openRight !== null && isSameLineSuffix(firstAddedLine);

    if (this.needsNewRowForRemaining(removed, added) && !sameLineSuffixOnOpen) {
      this.newRow();
    }

    const leftEnds = removed.endsWith('\n');
    const rightEnds = added.endsWith('\n');
    appendZippedChangeLines(this, leftLines, rightLines, leftEnds, rightEnds);
  }
}
