#!/usr/bin/env node
/**
 * Confirm Enumerator vs yieldText hotspots on a 16k-line pair.
 * Does not modify production sources.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { compare, LineBlockTextIterator } = await import(
  pathToFileURL(join(root, 'packages/core/dist/index.js')).href
);
const { Enumerator } = await import(
  pathToFileURL(join(root, 'packages/core/dist/Util/Enumerator.js')).href
);
const { DiffIterableUtil } = await import(
  pathToFileURL(join(root, 'packages/core/dist/Diff/DiffIterableUtil.js')).href
);
const { ByLineRt } = await import(
  pathToFileURL(join(root, 'packages/core/dist/Diff/ByLineRt.js')).href
);
const { CharSequence } = await import(
  pathToFileURL(join(root, 'packages/core/dist/Entity/Character/CharSequence.js')).href
);
const { ComparisonPolicy } = await import(
  pathToFileURL(join(root, 'packages/core/dist/ComparisonPolicy.js')).href
);

const source = readFileSync(join(root, 'node_modules/typescript/lib/typescript.js'), 'utf8');
const allLines = source.split('\n');
const lineCount = 16000;
const beforeLines = allLines.slice(0, lineCount);
const afterLines = beforeLines.map((line, index) =>
  index % 40 < 3 ? `${line} /*edit${index}*/` : line,
);
const before = beforeLines.join('\n') + '\n';
const after = afterLines.join('\n') + '\n';

// --- Enumerator cost on line chunks ---
const lines1 = ByLineRt.getLineChunks(CharSequence.fromString(before), ComparisonPolicy.DEFAULT);
const lines2 = ByLineRt.getLineChunks(CharSequence.fromString(after), ComparisonPolicy.DEFAULT);
const nonEmpty1 = lines1.filter((c) => !c.isBlank());
const nonEmpty2 = lines2.filter((c) => !c.isBlank());

const enumStart = performance.now();
const enumerator = new Enumerator();
enumerator.enumerate(nonEmpty1, 0, 0);
enumerator.enumerate(nonEmpty2, 0, 0);
const enumMs = performance.now() - enumStart;
console.log(`Enumerator on ${nonEmpty1.length}+${nonEmpty2.length} line chunks: ${enumMs.toFixed(1)} ms`);

// Plain Map of equalsKey (sanity check from the ticket)
const mapStart = performance.now();
const ids = new Map();
let next = 1;
for (const chunk of [...nonEmpty1, ...nonEmpty2]) {
  const key = chunk.getEqualsKey();
  if (!ids.has(key)) ids.set(key, next++);
}
console.log(`Plain Map same keys: ${(performance.now() - mapStart).toFixed(1)} ms (distinct=${ids.size})`);

// --- yieldText [...text] cost estimate ---
const blocks = compare(before, after);
let yieldCalls = 0;
let fragmentCount = 0;
for (const block of blocks) {
  fragmentCount += block.fragments.length;
  // 4 yieldText calls per fragment + 2 tails
  yieldCalls += 4;
}
yieldCalls += 2;

const spreadStart = performance.now();
for (let i = 0; i < yieldCalls; i++) {
  void [...before];
}
const spreadMs = performance.now() - spreadStart;
console.log(
  `fragments=${fragmentCount} yieldText≈${yieldCalls} × [...text] on before (${[...before].length} cps): ${spreadMs.toFixed(1)} ms`,
);

const iterStart = performance.now();
let consumed = 0;
for (const part of new LineBlockTextIterator(before, after, blocks)) {
  consumed += part[1].length;
}
console.log(`Full iterator consume: ${(performance.now() - iterStart).toFixed(1)} ms (chars=${consumed})`);

// Also run DiffIterableUtil.diff to include LCS around enumerator
const diffStart = performance.now();
DiffIterableUtil.diff(nonEmpty1, nonEmpty2);
console.log(`DiffIterableUtil.diff(line chunks): ${(performance.now() - diffStart).toFixed(1)} ms`);
