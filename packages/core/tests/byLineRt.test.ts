import { describe, expect, it } from 'vitest';
import { compare } from '../src/compare.js';
import { ComparisonPolicy } from '../src/ComparisonPolicy.js';
import { LineBlockTextIterator, TextPartType } from '../src/LineBlockTextIterator.js';

const multiHunkBefore = `const {onProgress, onAbort, onInit, onError, onComplete, onValidating} = await useUpload(url, customFile, {
                    asset: asset,
                });

                onProgress((percentage) => {
                    if (isMounted) {
                        setFiles((previousFiles) => [...previousFiles]);
                    }

                });

                onValidating(() => {
                    if (!isMounted) return;

                    customFile.validating = true;
                    setFiles((previousFiles) => [...previousFiles] as Files);
                });

                onInit((session: UploadSession) => {
                    return session.id;
                });

                onError((message: string) => {
                    customFile.progress = 100;
                    customFile.validating = false;
                    customFile.response = message;
                    customFile.errorMessage = message;
                });
`;

const multiHunkAfter = `const {onProgress, onAbort, onInit, onError, onComplete} = await useUpload(url, customFile, {
                    asset: asset,
                });

                onProgress((percentage) => {
                    if (isMounted) {
                        setFiles((previousFiles) => [...previousFiles]);
                    }

                });

                onInit((session: UploadSession) => {
                    return session.id;
                });

                onError((message: string) => {
                    customFile.progress = 100;
                    customFile.response = message;
                    customFile.errorMessage = message;
                });
`;

describe('ByLineRt via compare', () => {
  it('keeps onValidating block boundaries under multi-hunk trim diff', () => {
    const blocks = compare(multiHunkBefore, multiHunkAfter, ComparisonPolicy.TRIM_WHITESPACES);
    const parts = [...new LineBlockTextIterator(multiHunkBefore, multiHunkAfter, blocks)];
    const removed = parts
      .filter(([type]) => type === TextPartType.REMOVED)
      .map(([, text]) => text)
      .join('');

    expect(removed).toContain('onValidating(() => {');
    expect(removed).toContain('setFiles((previousFiles) => [...previousFiles] as Files);');
    expect(removed).toMatch(/onValidating\([\s\S]*\}\);/);
    expect(removed.trimStart().startsWith('});')).toBe(false);
    expect(removed.includes('                });\n\n                onValidating')).toBe(false);

    const progressCloseUnchanged = parts.some(
      ([type, text]) =>
        type === TextPartType.UNCHANGED_BEFORE &&
        text.includes('onProgress((percentage)') &&
        text.trimEnd().endsWith('});'),
    );
    expect(progressCloseUnchanged).toBe(true);
  });

  it('treats indent-only line changes as unchanged under trim', () => {
    const blocks = compare('    x = 1;\n', '  x = 1;\n', ComparisonPolicy.TRIM_WHITESPACES);
    expect(blocks.every((block) => block.fragments.length === 0)).toBe(true);
  });

  it('treats large rewrite hunks as wholesale replace without keyword word-split', () => {
    const before = Array.from(
      { length: 12 },
      (_, i) => `            $fieldCache[${i}] = $document->get($category);`,
    ).join('\n') + '\n';
    const after = [
      '            $confidentialityChanges = $this->upsertDocumentConfidentiality(',
      '                $request,',
      '                $document,',
      "                $requestData['metadata'] ?? [],",
      '                $documentMetaDataRepository,',
      '                $metadataUpsertService,',
      '                $metadataService,',
      '                $entityManager,',
      '            );',
      '            $relocationError = $this->relocateForLevelC(',
      "                $confidentialityChanges['writtenValue'],",
      "                $confidentialityChanges['removedRows'],",
      '            );',
    ].join('\n') + '\n';

    const blocks = compare(before, after, ComparisonPolicy.TRIM_WHITESPACES);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.fragments.length).toBe(1);
    const parts = [...new LineBlockTextIterator(before, after, blocks)];
    const removed = parts
      .filter(([type]) => type === TextPartType.REMOVED)
      .map(([, text]) => text)
      .join('');
    const added = parts
      .filter(([type]) => type === TextPartType.ADDED)
      .map(([, text]) => text)
      .join('');
    expect(removed).toContain('$fieldCache');
    expect(added).toContain('upsertDocumentConfidentiality');
    expect(removed.includes('upsertDocumentConfidentiality')).toBe(false);
  });

  it('keeps mid-line renames on word-diffed fragments for small hunks', () => {
    const before = '        $linkingCache,\n';
    const after = '        $requestData,\n';
    const blocks = compare(before, after, ComparisonPolicy.TRIM_WHITESPACES);
    expect(blocks.length).toBeGreaterThan(0);
    const parts = [...new LineBlockTextIterator(before, after, blocks)];
    const removed = parts
      .filter(([type]) => type === TextPartType.REMOVED)
      .map(([, text]) => text)
      .join('');
    const added = parts
      .filter(([type]) => type === TextPartType.ADDED)
      .map(([, text]) => text)
      .join('');
    expect(removed).toContain('linkingCache');
    expect(added).toContain('requestData');
    expect(removed.includes('$linkingCache,') && added.includes('$requestData,')).toBe(false);
  });
});
