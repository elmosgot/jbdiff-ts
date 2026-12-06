#!/usr/bin/env node
/**
 * Benchmark compare() + LineBlockTextIterator on slices of typescript.js
 * with 3 of every 40 lines edited.
 *
 * Usage: node scripts/bench-compare.mjs
 * Requires: npm run build -w @jbdiff/core
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coreDist = join(root, 'packages/core/dist/index.js');
const { compare, LineBlockTextIterator } = await import(pathToFileURL(coreDist).href);

const source = readFileSync(join(root, 'node_modules/typescript/lib/typescript.js'), 'utf8');
const allLines = source.split('\n');

function buildPair(lineCount) {
  const beforeLines = allLines.slice(0, lineCount);
  const afterLines = beforeLines.map((line, index) => {
    if (index % 40 < 3) {
      return `${line} /*edit${index}*/`;
    }
    return line;
  });
  return {
    before: beforeLines.join('\n') + '\n',
    after: afterLines.join('\n') + '\n',
  };
}

function countWords(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

function timeMs(fn) {
  const start = performance.now();
  const result = fn();
  return { ms: performance.now() - start, result };
}

const sizes = [1000, 4000, 8000, 16000];
console.log('Lines\tWords\tcompare()\tIterating the result');
for (const lines of sizes) {
  const { before, after } = buildPair(lines);
  const words = countWords(before);

  // Warm once for smaller JIT noise on first size only
  if (lines === 1000) {
    const warm = compare(before, after);
    void [...new LineBlockTextIterator(before, after, warm)];
  }

  const compareRun = timeMs(() => compare(before, after));
  const iterateRun = timeMs(() => {
    let n = 0;
    for (const part of new LineBlockTextIterator(before, after, compareRun.result)) {
      n += part[1].length;
    }
    return n;
  });

  console.log(
    `${lines}\t${words}\t${compareRun.ms.toFixed(1)} ms\t${iterateRun.ms.toFixed(1)} ms`,
  );
}
