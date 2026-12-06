export type ChangeLineHost = {
  newRow(): void;
  pushSide(side: 'left' | 'right', kind: 'removed' | 'added', line: string, complete: boolean): void;
};

/** Pair removed and added lines row by row; the longer side continues one-sided. */
export function appendZippedChangeLines(
  host: ChangeLineHost,
  leftLines: string[],
  rightLines: string[],
  leftEnds: boolean,
  rightEnds: boolean,
): void {
  const lineCount = Math.max(leftLines.length, rightLines.length);
  for (let index = 0; index < lineCount; index++) {
    if (index > 0) {
      host.newRow();
    }
    if (index < leftLines.length) {
      const isLast = index === leftLines.length - 1;
      host.pushSide('left', 'removed', leftLines[index]!, !isLast || leftEnds);
    }
    if (index < rightLines.length) {
      const isLast = index === rightLines.length - 1;
      host.pushSide('right', 'added', rightLines[index]!, !isLast || rightEnds);
    }
  }
}
