import { LineChunk } from '../Entity/Chunk/LineChunk.js';
import { NewLineChunk } from '../Entity/Chunk/NewLineChunk.js';
import { WordChunk } from '../Entity/Chunk/WordChunk.js';
import type { Equatable } from '../Entity/EquatableInterface.js';

type BucketEntry = { id: number; entry: number | Equatable };

export class Enumerator {
  /** Buckets keyed by equality key; within a bucket, first equals/=== match wins (insertion order). */
  private readonly buckets = new Map<string | number, BucketEntry[]>();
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
      const key = this.equalityKey(object);
      let bucket = this.buckets.get(key);
      if (!bucket) {
        bucket = [];
        this.buckets.set(key, bucket);
      }
      bucket.push({ id: number, entry: object });
    }
    return number;
  }

  private getInt(object: number | Equatable): number {
    const bucket = this.buckets.get(this.equalityKey(object));
    if (!bucket) {
      return 0;
    }
    for (const { id, entry } of bucket) {
      if (
        typeof entry === 'object' &&
        typeof object === 'object' &&
        'equals' in entry &&
        'equals' in object
      ) {
        if ((entry as Equatable).equals(object as Equatable)) {
          return id;
        }
      } else if (entry === object) {
        return id;
      }
    }
    return 0;
  }

  private equalityKey(object: number | Equatable): string | number {
    if (typeof object === 'number') {
      return object;
    }
    if (object instanceof LineChunk) {
      return `l:${object.getEqualsKey()}`;
    }
    if (object instanceof WordChunk) {
      return `w:${object.getContent()}`;
    }
    if (object instanceof NewLineChunk) {
      return 'nl';
    }
    return 'unknown';
  }
}
