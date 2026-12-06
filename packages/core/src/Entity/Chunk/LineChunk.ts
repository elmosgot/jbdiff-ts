import type { Equatable } from '../EquatableInterface.js';

export class LineChunk implements Equatable {
  constructor(
    private readonly offset1: number,
    private readonly offset2: number,
    private readonly equalsKey: string,
    private readonly blank: boolean,
  ) {}

  getOffset1(): number {
    return this.offset1;
  }

  getOffset2(): number {
    return this.offset2;
  }

  isBlank(): boolean {
    return this.blank;
  }

  getEqualsKey(): string {
    return this.equalsKey;
  }

  equals(object: Equatable): boolean {
    if (!(object instanceof LineChunk)) {
      return false;
    }
    if (object === this) {
      return true;
    }
    return this.equalsKey === object.equalsKey;
  }
}
