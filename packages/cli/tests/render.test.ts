import { describe, expect, it } from 'vitest';
import {
  compare,
  ComparisonPolicy,
  LineBlockTextIterator,
  TextPartType,
} from '@jbdiff/core';
import { buildSideBySideRows, renderInline, renderSideBySide } from '../src/render.js';

const beforeSnippet = `    "allow-plugins": {
        "symfony/flex": true,
        "php-http/discovery": true
    },
    "autoload": {
        "psr-4": {
            "App\\\\": "src/"
        }
    }`;

const afterSnippet = `    "allow-plugins": {
        "symfony/flex": true,
        "php-http/discovery": true,
        "pestphp/pest-plugin": true
    },
    "autoload": {
        "psr-4": {
            "App\\\\": "src/"
        }
    }`;

function stripAnsi(text: string): string {
  return text.replace(/\x1b\[[0-9;]*m/g, '');
}

function partsFor(text1: string, text2: string) {
  const blocks = compare(text1, text2, ComparisonPolicy.TRIM_WHITESPACES);
  return [...new LineBlockTextIterator(text1, text2, blocks)];
}

describe('renderSideBySide', () => {
  it('highlights comma insertion and fully marks the new pestphp line', () => {
    const parts = partsFor(beforeSnippet, afterSnippet);
    const output = renderSideBySide(parts, { color: true });
    const plain = stripAnsi(output);
    const lines = plain.split('\n');

    const discoveryRow = lines.find((line) => line.includes('php-http/discovery'));
    const pestphpRow = lines.find((line) => line.includes('pestphp/pest-plugin'));
    const autoloadRow = lines.find((line) => line.includes('"autoload"'));

    expect(discoveryRow).toBeDefined();
    expect(pestphpRow).toBeDefined();
    expect(autoloadRow).toBeDefined();

    expect(discoveryRow).toMatch(/\+ .*true,/);
    expect(pestphpRow).toMatch(/\+ .*pestphp\/pest-plugin/);
    expect(autoloadRow).toMatch(/^  .*  + "autoload"/);

    expect(output).toContain('\x1b[32m,\x1b[0m');
    expect(output).toContain('\x1b[32m"pestphp/pest-plugin": true\x1b[0m');
  });

  it('does not mark unchanged rows with change gutters', () => {
    const parts = partsFor(beforeSnippet, afterSnippet);
    const rows = buildSideBySideRows(parts);

    const autoloadRows = rows.filter(
      (row) =>
        row.left.some((segment) => segment.text.includes('"autoload"')) ||
        row.right.some((segment) => segment.text.includes('"autoload"')),
    );

    expect(autoloadRows.length).toBeGreaterThan(0);
    for (const row of autoloadRows) {
      expect(row.left.some((segment) => segment.kind === 'removed')).toBe(false);
      expect(row.right.some((segment) => segment.kind === 'added')).toBe(false);
    }
  });

  it('keeps unchanged rows aligned after a line insertion under trim policy', () => {
    const before = `    "scripts": {
        "phpunit": "vendor/bin/phpunit",
        "rector": "@rector:fix --dry-run",
    }`;
    const after = `    "scripts": {
        "phpunit": "vendor/bin/phpunit",
        "pest": "vendor/bin/pest",
        "rector": "@rector:fix --dry-run",
    }`;

    const parts = partsFor(before, after);
    const plain = stripAnsi(renderSideBySide(parts, { color: false }));
    const lines = plain.split('\n');

    const rectorRow = lines.find((line) => line.includes('"rector"'));
    const closingRow = lines.find((line) => /}\s+}/.test(line));

    expect(rectorRow).toBeDefined();
    expect(closingRow).toBeDefined();
    expect(rectorRow).toMatch(/"rector".*"rector"/);
  });

  it('keeps multi-line added spans highlighted on every affected row', () => {
    const parts: Array<[number, string]> = [
      [TextPartType.UNCHANGED_BEFORE, 'line1: true'],
      [TextPartType.UNCHANGED_AFTER, 'line1: true'],
      [TextPartType.REMOVED, ''],
      [TextPartType.ADDED, ',\nline2: new'],
    ];

    const output = renderSideBySide(parts, { color: true });
    const plain = stripAnsi(output).split('\n');

    expect(plain[0]).toContain('line1: true,');
    expect(plain[1]).toContain('line2: new');
    expect(output.split('\n')[1]).toContain('\x1b[32mline2: new\x1b[0m');
  });

  it('keeps removed callback block boundaries on onValidating under trim policy', () => {
    const before = `            });
        });

        onValidating(() => {
            if (!isMounted) return;

            customFile.validating = true;
            setFiles((previousFiles) => [...previousFiles] as Files);
        });

        onInit((session) => {
            x();
        });`;
    const after = `            });
        });

        onInit((session) => {
            x();
        });`;

    const rows = buildSideBySideRows(partsFor(before, after));
    const removedRows = rows.filter((row) => row.left.some((segment) => segment.kind === 'removed'));

    expect(removedRows.length).toBeGreaterThan(0);
    expect(removedRows[0]?.left.map((segment) => segment.text).join('')).toContain('onValidating(() => {');
    expect(rows.some((row) => row.right.some((segment) => segment.text.includes('onValidating(() => {')))).toBe(false);
  });

  it('keeps full-line removed segment for customFile.validating assignment', () => {
    const before = `        onError(() => {
            customFile.progress = 100;
            customFile.validating = false;
            customFile.response = message;
            customFile.errorMessage = message;
        });`;
    const after = `        onError(() => {
            customFile.progress = 100;
            customFile.errorMessage = message;
        });`;

    const rows = buildSideBySideRows(partsFor(before, after));
    const validatingRow = rows.find((row) =>
      row.left.some((segment) => segment.text.includes('customFile.validating = false;')),
    );

    expect(validatingRow).toBeDefined();
    expect(validatingRow?.left.some((segment) => segment.kind === 'removed')).toBe(true);
    expect(validatingRow?.left.some((segment) => segment.text.includes('customFile.validating = false;'))).toBe(true);
    expect(validatingRow?.right.length).toBe(0);
  });

  it('keeps removed blank lines represented in side-by-side rows', () => {
    const rows = buildSideBySideRows(partsFor('a\n\nb\n\nc\n', 'a\n\nc\n'));

    const bRowIndex = rows.findIndex((row) => row.left.some((segment) => segment.text === 'b'));
    expect(bRowIndex).toBeGreaterThan(0);
    expect(rows[bRowIndex + 1]?.left.some((segment) => segment.text === '')).toBe(true);
    expect(rows[bRowIndex + 1]?.left.some((segment) => segment.kind === 'removed')).toBe(true);
  });

  it('keeps mid-line renames on a single side-by-side row', () => {
    const rows = buildSideBySideRows(partsFor('        $linkingCache,\n', '        $requestData,\n'));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.left.map((segment) => segment.text).join('')).toBe('        $linkingCache,');
    expect(rows[0]?.right.map((segment) => segment.text).join('')).toBe('        $requestData,');
    expect(rows[0]?.left.some((segment) => segment.kind === 'removed' && segment.text === 'linkingCache')).toBe(
      true,
    );
    expect(rows[0]?.right.some((segment) => segment.kind === 'added' && segment.text === 'requestData')).toBe(
      true,
    );
  });

  it('keeps same-line after continuation on the const row with one rightLine', () => {
    const before = `            let
                response: Response | null = null;
                try {
                    response = await upload(
`;
    const after = `            const response = await upload(
`;
    const rows = buildSideBySideRows(partsFor(before, after));
    const constRow = rows.find((row) =>
      row.right.some((segment) => segment.text.includes('const')),
    );
    expect(constRow).toBeDefined();
    expect(constRow?.right.map((segment) => segment.text).join('')).toContain(
      'const response = await upload(',
    );
    expect(constRow?.rightLine).toBe(1);
    expect(
      rows.filter((row) =>
        row.right.some((segment) => segment.text.includes('response = await upload(')),
      ),
    ).toHaveLength(1);
  });

  it('shows a large rewrite side by side as whole removed and added lines', () => {
    const before = Array.from(
      { length: 10 },
      (_, i) => `            $cache[${i}] = $document->resolve($category);`,
    ).join('\n') + '\n';
    const after = Array.from(
      { length: 6 },
      (_, i) => `            $result[${i}] = $this->upsert($document, $category);`,
    ).join('\n') + '\n';
    const rows = buildSideBySideRows(partsFor(before, after));

    expect(rows).toHaveLength(10);
    for (const [index, row] of rows.entries()) {
      expect(row.left.every((segment) => segment.kind === 'removed')).toBe(true);
      expect(row.right.every((segment) => segment.kind === 'added')).toBe(true);
      expect(row.leftLine).toBe(index + 1);
      expect(row.rightLine).toBe(index < 6 ? index + 1 : undefined);
    }
    expect(rows[0]?.left.map((segment) => segment.text).join('')).toContain('$cache[0]');
    expect(rows[0]?.right.map((segment) => segment.text).join('')).toContain('$result[0]');
  });

  it('does not glue later use imports onto a finished BlobasService row', () => {
    const before = `use App\\Entity\\DynamicForm\\DynamicFormGroup;
use App\\Entity\\DynamicForm\\DynamicFormValue;
use App\\Service\\ImportService;
use App\\Service\\BlobasService;
use Symfony\\Component\\HttpFoundation\\Response;
`;
    const after = `use App\\Entity\\DynamicForm\\DynamicFormGroup;
use App\\Entity\\DynamicForm\\DynamicFormValue;
use App\\Metadata\\DocumentConfidentialitySync;
use App\\Service\\BlobasService;
use App\\Service\\DocumentService;
use Symfony\\Component\\HttpFoundation\\Response;
`;
    const rows = buildSideBySideRows(partsFor(before, after));
    const rightTexts = rows.map((row) => row.right.map((segment) => segment.text).join(''));
    const blobas = rightTexts.find((text) => text.includes('BlobasService'));
    expect(blobas).toBe('use App\\Service\\BlobasService;');
    expect(rightTexts.some((text) => text.includes('DocumentService'))).toBe(true);
    expect(rightTexts.some((text) => text.includes('Symfony\\Component\\HttpFoundation\\Response'))).toBe(
      true,
    );
    expect(rightTexts.some((text) => /BlobasService;use /.test(text))).toBe(false);
  });
});

describe('renderInline', () => {
  it('puts inserted lines on their own line after the preceding content', () => {
    const before = `    "scripts": {\n        "phpunit": "vendor/bin/phpunit",\n        "rector": "@rector:fix --dry-run",\n    }`;
    const after = `    "scripts": {\n        "phpunit": "vendor/bin/phpunit",\n        "pest": "vendor/bin/pest",\n        "rector": "@rector:fix --dry-run",\n    }`;

    const parts = partsFor(before, after);
    const plain = stripAnsi(renderInline(parts, { color: true }));
    const lines = plain.split('\n');

    const pestLine = lines.find((line) => line.includes('"pest"'));
    const rectorLine = lines.find((line) => line.includes('"rector"'));

    expect(pestLine).toBeDefined();
    expect(rectorLine).toBeDefined();
    expect(pestLine).toMatch(/^ {8}"pest"/);
    expect(rectorLine).toMatch(/^ {8}"rector"/);
    expect(pestLine).not.toContain('"rector"');
    expect(rectorLine).not.toContain('"pest"');
    expect(lines.indexOf(pestLine!)).toBeLessThan(lines.indexOf(rectorLine!));
  });

  it('preserves indentation on modified lines', () => {
    const parts = partsFor(beforeSnippet, afterSnippet);
    const plain = stripAnsi(renderInline(parts, { color: true }));
    const lines = plain.split('\n');

    expect(lines.some((line) => line.startsWith('    "allow-plugins"'))).toBe(true);
    expect(lines.some((line) => line.startsWith('        "pestphp/pest-plugin"'))).toBe(true);
    expect(lines.some((line) => line.startsWith('    "autoload"'))).toBe(true);
  });

  it('highlights comma insertion without duplicating unchanged text', () => {
    const parts = partsFor(beforeSnippet, afterSnippet);
    const output = renderInline(parts, { color: true });
    const plain = stripAnsi(output);

    expect(plain).toContain('"php-http/discovery": true,');
    expect(plain).toContain('"pestphp/pest-plugin": true');
    expect(plain.match(/"autoload"/g)?.length).toBe(1);
    expect(output).toContain('\x1b[32m,\x1b[0m');
  });
});
