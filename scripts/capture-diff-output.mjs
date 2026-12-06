#!/usr/bin/env node
/**
 * Capture exact compare() + LineBlockTextIterator output for fidelity checks.
 *
 * Usage:
 *   node scripts/capture-diff-output.mjs write   # write fixtures
 *   node scripts/capture-diff-output.mjs check   # compare against fixtures
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDir = join(root, 'packages/core/tests/fixtures/perf-output');
const { compare, ComparisonPolicy, LineBlockTextIterator } = await import(
  pathToFileURL(join(root, 'packages/core/dist/index.js')).href
);

const cases = {
  simple: {
    before: 'foo bar baz\n',
    after: 'foo qux baz\n',
    policy: 'DEFAULT',
  },
  multiLine: {
    before: 'line1\nline2\nline3\n',
    after: 'line1\nlineX\nline3\nline4\n',
    policy: 'DEFAULT',
  },
  nonBmp: {
    before: 'a\u{1F600}b\nc\u{1F601}d\n',
    after: 'a\u{1F600}x\nc\u{1F602}d\n',
    policy: 'DEFAULT',
  },
  crlf: {
    before: 'one\r\ntwo\r\nthree\r\n',
    after: 'one\r\ntwoX\r\nthree\r\n',
    policy: 'DEFAULT',
  },
  trimPolicy: {
    before: '  hello world  \n  foo  \n',
    after: 'hello world\n  bar  \n',
    policy: 'TRIM_WHITESPACES',
  },
  midLineRename: {
    before: '        $linkingCache,\n',
    after: '        $requestData,\n',
    policy: 'DEFAULT',
  },
};

function policyOf(name) {
  return ComparisonPolicy[name];
}

function serializeBlocks(blocks) {
  return blocks.map((block) => ({
    offsets: {
      start1: block.offsets.start1,
      end1: block.offsets.end1,
      start2: block.offsets.start2,
      end2: block.offsets.end2,
    },
    newlines1: block.newlines1,
    newlines2: block.newlines2,
    fragments: block.fragments.map((f) => ({
      startOffset1: f.getStartOffset1(),
      endOffset1: f.getEndOffset1(),
      startOffset2: f.getStartOffset2(),
      endOffset2: f.getEndOffset2(),
    })),
  }));
}

function captureCase(name, spec) {
  const policy = policyOf(spec.policy);
  const blocks = compare(spec.before, spec.after, policy);
  const parts = [...new LineBlockTextIterator(spec.before, spec.after, blocks)];
  const partsSplit = [
    ...new LineBlockTextIterator(spec.before, spec.after, blocks, true),
  ];
  return {
    name,
    policy: spec.policy,
    before: spec.before,
    after: spec.after,
    blocks: serializeBlocks(blocks),
    parts,
    partsSplit,
  };
}

const mode = process.argv[2] ?? 'write';

if (mode === 'write') {
  mkdirSync(fixtureDir, { recursive: true });
  const all = {};
  for (const [name, spec] of Object.entries(cases)) {
    all[name] = captureCase(name, spec);
    const path = join(fixtureDir, `${name}.json`);
    writeFileSync(path, JSON.stringify(all[name], null, 2) + '\n');
    console.log(`wrote ${path}`);
  }
  writeFileSync(join(fixtureDir, 'all.json'), JSON.stringify(all, null, 2) + '\n');
  console.log(`wrote ${join(fixtureDir, 'all.json')}`);
  process.exit(0);
}

if (mode === 'check') {
  if (!existsSync(join(fixtureDir, 'all.json'))) {
    console.error('fixtures missing; run write first');
    process.exit(1);
  }
  const expected = JSON.parse(readFileSync(join(fixtureDir, 'all.json'), 'utf8'));
  let failed = 0;
  for (const [name, spec] of Object.entries(cases)) {
    const actual = captureCase(name, spec);
    const exp = expected[name];
    const a = JSON.stringify(actual);
    const e = JSON.stringify(exp);
    if (a === e) {
      console.log(`OK  ${name}`);
    } else {
      failed++;
      console.error(`FAIL ${name}`);
      // Show length delta for debugging
      console.error(`  expected bytes=${e.length} actual bytes=${a.length}`);
    }
  }
  if (failed > 0) {
    console.error(`${failed} case(s) differed`);
    process.exit(1);
  }
  console.log('All fixtures match exactly.');
  process.exit(0);
}

console.error('usage: node scripts/capture-diff-output.mjs [write|check]');
process.exit(1);
