import { compare, ComparisonPolicy, LineBlockTextIterator } from '../packages/core/dist/index.js';
import { buildSideBySideRows } from '../packages/cli/dist/render.js';

function toPolicy(value) {
  switch (String(value || '').toLowerCase()) {
    case 'trim':
    case 'trim-whitespaces':
      return ComparisonPolicy.TRIM_WHITESPACES;
    case 'ignore':
    case 'ignore-whitespaces':
      return ComparisonPolicy.IGNORE_WHITESPACES;
    default:
      return ComparisonPolicy.DEFAULT;
  }
}

globalThis.compareRowsJSON = function compareRowsJSON(before, after, policy) {
  const text1 = String(before ?? '');
  const text2 = String(after ?? '');
  const blocks = compare(text1, text2, toPolicy(policy));
  const parts = [...new LineBlockTextIterator(text1, text2, blocks)];
  const rows = buildSideBySideRows(parts);
  return JSON.stringify({ rows });
};
