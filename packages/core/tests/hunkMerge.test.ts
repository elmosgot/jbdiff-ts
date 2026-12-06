import { describe, expect, it } from 'vitest';
import { compare } from '../src/compare.js';
import { ComparisonPolicy } from '../src/ComparisonPolicy.js';
import { CharSequence } from '../src/Entity/Character/CharSequence.js';
import { ByLineRt } from '../src/Diff/ByLineRt.js';
import { mergeTrivialAnchorRuns } from '../src/Diff/HunkMerge.js';
import { LineBlockTextIterator, TextPartType } from '../src/LineBlockTextIterator.js';
import type { LineChange } from '../src/Diff/LineChangeSlider.js';

function chunks(text: string) {
  return ByLineRt.getLineChunks(CharSequence.fromString(text), ComparisonPolicy.TRIM_WHITESPACES);
}

const rewriteBefore = `        $fieldCache = [];
        $groupCache = [];
        $linkingCache = [];
        foreach ($requestData as $entry) {
            $rawValue = $entry;
            $linking = $metadataService->resolveLinking(
                $document,
                $category,
            );
            if ($linking === null) {
                continue;
            }
            $existing = $documentMetaDataRepository->findOne(
                $document,
                $linking,
            );
            $metadataUpsertService->upsert(
                $linking,
                $rawValue,
                $existing,
            );
            // Lege waarde: verwijderen als er al iets staat
            if ($rawValue === '') {
                unset($fieldCache[$category]);
            }
        }
`;

const rewriteAfter = `        $confidentialityChanges = $this->upsertDocumentConfidentiality(
            $request,
            $document,
            $category,
            $requestData['metadata'] ?? [],
            $documentMetaDataRepository,
            $metadataUpsertService,
            $metadataService,
            $entityManager,
        );
        $relocationError = $this->relocateForLevelC(
            $document,
            $confidentialityChanges['writtenValue'],
            $confidentialityChanges['removedRows'],
            $blobRelocation,
            $confidentialitySync,
            $request,
        );
        if ($relocationError instanceof JsonResponse) {
            return $relocationError;
        }
`;

describe('mergeTrivialAnchorRuns', () => {
  it('merges rewrite hunks split by $category / ); / $document anchors', () => {
    const blocks = compare(rewriteBefore, rewriteAfter, ComparisonPolicy.TRIM_WHITESPACES);
    expect(blocks.length).toBe(1);
    const parts = [...new LineBlockTextIterator(rewriteBefore, rewriteAfter, blocks)];
    const removed = parts
      .filter(([type]) => type === TextPartType.REMOVED)
      .map(([, text]) => text)
      .join('');
    const added = parts
      .filter(([type]) => type === TextPartType.ADDED)
      .map(([, text]) => text)
      .join('');
    expect(removed).toContain('$fieldCache');
    expect(removed).toContain('foreach');
    expect(added).toContain('upsertDocumentConfidentiality');
    expect(added).toContain('relocateForLevelC');
    expect(removed.includes('upsertDocumentConfidentiality')).toBe(false);
  });

  it('does not merge across a meaningful unchanged function signature', () => {
    const before = `        $oldOne = 1;
        $oldTwo = 2;
        $oldThree = 3;
        $oldFour = 4;
        $oldFive = 5;
        $oldSix = 6;
        $oldSeven = 7;
        $oldEight = 8;
public function foo() {
        $oldNine = 9;
        $oldTen = 10;
        $oldEleven = 11;
        $oldTwelve = 12;
        $oldThirteen = 13;
        $oldFourteen = 14;
        $oldFifteen = 15;
        $oldSixteen = 16;
`;
    const after = `        $newOne = 1;
        $newTwo = 2;
        $newThree = 3;
        $newFour = 4;
        $newFive = 5;
        $newSix = 6;
        $newSeven = 7;
        $newEight = 8;
public function foo() {
        $newNine = 9;
        $newTen = 10;
        $newEleven = 11;
        $newTwelve = 12;
        $newThirteen = 13;
        $newFourteen = 14;
        $newFifteen = 15;
        $newSixteen = 16;
`;
    const blocks = compare(before, after, ComparisonPolicy.TRIM_WHITESPACES);
    expect(blocks.length).toBeGreaterThan(1);
  });

  it('does not merge similar small hunks around );', () => {
    const lines1 = chunks(`foo(
  $a
);
bar(
  $b
);
`);
    const lines2 = chunks(`foo(
  $a2
);
bar(
  $b2
);
`);
    const changes: LineChange[] = [
      { start1: 1, end1: 2, start2: 1, end2: 2 },
      { start1: 4, end1: 5, start2: 4, end2: 5 },
    ];
    const merged = mergeTrivialAnchorRuns(lines1, lines2, changes);
    expect(merged).toEqual(changes);
  });
});
