const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const root = path.join(__dirname, '..');

require.extensions['.ts'] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  filename,
);

const {
  buildManualAnalysisIndex,
  buildManualPackDraft,
  searchManualIndex,
  validateManualMetadata,
  MAX_MANUAL_PAGES,
  MAX_MANUAL_TEXT_CHARACTERS,
} = require('../lib/manual-analysis-model.ts');
const { parseAgencyPack } = require('../data/pack-validator.ts');

const metadata = {
  operatorName: 'Example Rotor Services',
  reocLabel: 'ReOC 123',
  sourceIssuer: 'Operator',
  manualTitle: 'Operations Manual',
  manualVersion: 'Revision 4.2',
  country: 'Australia',
  region: 'New South Wales',
  effectiveDateNote: 'Effective 1 October',
  rightsNote: 'Permission supplied by the manual owner',
  rightsConfirmed: true,
};

const sourcePages = [
  {
    pageNumber: 12,
    method: 'embedded-text',
    text: [
      '4.2 MAXIMUM HEIGHT',
      'The aircraft must not exceed 120 m AGL during standard operation.',
      '',
      'The remote pilot shall maintain visual line of sight throughout the operation.',
      '',
      'PRE-FLIGHT CHECKLIST',
      '- Confirm the battery level before take-off.',
      '',
      'RADIO PROCEDURE',
      'Use VHF radio on 123.45 MHz and read back the instruction.',
      '',
      'WIND LIMIT',
      'Maximum wind during launch is 10 kt.',
    ].join('\n'),
  },
  {
    pageNumber: 13,
    method: 'vision-ocr',
    text: [
      'WIND LIMIT',
      'Do not operate when wind exceeds 15 kt.',
      '',
      'LOST LINK',
      'In the event of a lost link, follow this procedure and immediately land.',
      '',
      'ADMINISTRATIVE NOTE',
      'The manual review team met in the hangar.',
    ].join('\n'),
  },
];

test('requires complete source metadata and an explicit local-storage rights declaration', () => {
  assert.equal(validateManualMetadata(metadata), null);
  assert.match(validateManualMetadata({ ...metadata, rightsConfirmed: false }), /Confirm that you are permitted/);
  assert.match(validateManualMetadata({ ...metadata, manualVersion: '' }), /revision or Unknown/);
});

test('extracts review candidates with exact page and section references and OCR warning', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-abc',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: sourcePages,
    now: '2026-12-18T00:00:00.000Z',
  });
  assert.equal(index.pages.length, 2);
  assert.ok(index.candidates.some((candidate) => candidate.kind === 'rule'));
  assert.ok(index.candidates.some((candidate) => candidate.kind === 'checklist'));
  assert.ok(index.candidates.some((candidate) => candidate.kind === 'communications'));
  assert.ok(index.candidates.some((candidate) => candidate.kind === 'procedure'));
  assert.equal(index.candidates.every((candidate) => candidate.status === 'review-required'), true);
  assert.ok(index.candidates.some((candidate) => candidate.sourceReference === 'PDF page 12 · 4.2 MAXIMUM HEIGHT'));
  assert.ok(index.warnings.some((warning) => warning.includes('OCR text can contain recognition errors')));

  const windCandidates = index.candidates.filter(
    (candidate) => candidate.kind === 'operating-figure' && /wind/i.test(candidate.evidenceText),
  );
  assert.equal(windCandidates.length, 2);
  assert.ok(windCandidates.every((candidate) => candidate.possibleConflictWith.length === 1));
  assert.ok(index.candidates.every((candidate) => candidate.title !== 'The manual review team met in the hangar.'));
});

test('local search is word based and returns source-anchored text without interpreting it', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-abc',
    sourceFileName: 'manual.md',
    sourceMimeType: 'text/plain',
    extractionMethod: 'text',
    metadata,
    pages: [{ pageNumber: null, method: 'plain-text', text: 'Radio calls use VHF radio. Wind limits are in the local manual.' }],
    now: '2026-12-18T00:00:00.000Z',
  });
  const results = searchManualIndex(index, 'radio VHF');
  assert.equal(results.length, 1);
  assert.equal(results[0].sourceReference, 'Text file · Section not identified');
  assert.match(results[0].excerpt, /Radio calls use VHF radio/);
  assert.equal(searchManualIndex(index, 'radio unavailable').length, 0);
  assert.equal(searchManualIndex(index, '  ').length, 0);

  const headed = buildManualAnalysisIndex({
    documentId: 'local-section',
    sourceFileName: 'manual.md',
    sourceMimeType: 'text/plain',
    extractionMethod: 'text',
    metadata,
    pages: [{ pageNumber: null, method: 'plain-text', text: '## Radio procedure\nUse VHF radio and read back.' }],
  });
  assert.equal(searchManualIndex(headed, 'VHF').at(0).sourceReference, 'Text file · Radio procedure');
});

test('packs include only accepted entries, keep evidence anchors, and create a separate review version', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-abc',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: sourcePages,
    now: '2026-12-18T00:00:00.000Z',
  });
  const selected = index.candidates.find((candidate) => candidate.kind === 'rule');
  const selectedChecklist = index.candidates.find((candidate) => candidate.kind === 'checklist');
  const unselected = index.candidates.find((candidate) => candidate.kind === 'communications');
  selected.status = 'accepted';
  selectedChecklist.status = 'accepted';
  unselected.status = 'review-required';

  const pack = buildManualPackDraft(index, 2);
  assert.match(pack.name, /Example Rotor Services.*ReOC 123.*Operations Manual/);
  assert.match(pack.version, /Revision 4\.2.*review 2/);
  assert.equal(pack.documents.length, 1);
  assert.equal(pack.rules.length, 1);
  assert.equal(pack.checklists.length, 1);
  assert.match(pack.rules[0].sourceReference, /PDF page 12.*maintain visual line of sight/);
  assert.match(pack.documents[0].sections[0].body, /The remote pilot shall maintain visual line of sight/);
  assert.doesNotMatch(pack.documents[0].sections[0].body, /Use VHF radio/);
  assert.match(pack.rightsSummary, /User declaration only/);
  const parsedPack = parseAgencyPack(pack, 'file:///manual.pdf');
  assert.equal(parsedPack.contentState, 'user-imported-unverified');
  assert.equal(parsedPack.isBuiltIn, false);
  assert.equal(parsedPack.sourceFileUri, 'file:///manual.pdf');
});

test('large same-section reviews split safely across local pack sections', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-large',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [{ pageNumber: 7, method: 'embedded-text', text: 'A readable source page for a large review.' }],
    now: '2026-12-18T00:00:00.000Z',
  });
  const template = {
    id: 'candidate-template',
    kind: 'rule',
    title: 'Reviewed rule',
    proposedText: 'x'.repeat(1_200),
    evidenceText: 'y'.repeat(1_200),
    pageNumber: 7,
    section: 'One long section',
    sourceReference: 'PDF page 7 · One long section',
    status: 'accepted',
    possibleConflictWith: [],
  };
  const pack = buildManualPackDraft({
    ...index,
    candidates: Array.from({ length: 100 }, (_, item) => ({
      ...template,
      id: `candidate-${item + 1}`,
      title: `Reviewed rule ${item + 1}`,
    })),
  }, 1);
  assert.ok(pack.documents[0].sections.length > 1);
  assert.ok(pack.documents[0].sections.every((section) => section.body.length <= 100_000));
});

test('rejects empty, oversized, and over-page-limit extraction before indexing', () => {
  const base = {
    documentId: 'local-abc',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
  };
  assert.throws(() => buildManualAnalysisIndex({ ...base, pages: [] }), /No document pages/);
  assert.throws(
    () => buildManualAnalysisIndex({
      ...base,
      pages: Array.from({ length: MAX_MANUAL_PAGES + 1 }, (_, index) => ({
        pageNumber: index + 1,
        method: 'embedded-text',
        text: 'A page with sufficient source text for the local index.',
      })),
    }),
    /more than 200 pages/,
  );
  assert.throws(
    () => buildManualAnalysisIndex({
      ...base,
      pages: [{
        pageNumber: 1,
        method: 'embedded-text',
        text: 'x'.repeat(MAX_MANUAL_TEXT_CHARACTERS + 1),
      }],
    }),
    /900,000-character/,
  );
});

test('analysis and search use no network or hosted language model', () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = () => {
    calls += 1;
    throw new Error('unexpected network access');
  };
  try {
    const index = buildManualAnalysisIndex({
      documentId: 'local-abc',
      sourceFileName: 'manual.txt',
      sourceMimeType: 'text/plain',
      extractionMethod: 'text',
      metadata,
      pages: [{ pageNumber: null, method: 'plain-text', text: 'The operator must confirm this record before launch.' }],
    });
    searchManualIndex(index, 'operator confirm');
    assert.equal(calls, 0);
  } finally {
    global.fetch = originalFetch;
  }
  const source = fs.readFileSync(path.join(root, 'lib/manual-analysis-model.ts'), 'utf8');
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|api-client-react|AsyncStorage/i);
  const swift = fs.readFileSync(
    path.join(root, 'modules/anc-uav-manual-extractor/ios/ANCUAVManualExtractorModule.swift'),
    'utf8',
  );
  assert.match(swift, /import PDFKit/);
  assert.match(swift, /import Vision/);
  assert.doesNotMatch(swift, /URLSession|URLRequest|fetch\s*\(/i);
});

test('manual text and its index are file backed, with legacy preference text removed on load', () => {
  const importer = fs.readFileSync(path.join(root, 'lib/imports.ts'), 'utf8');
  const storage = fs.readFileSync(path.join(root, 'lib/manual-analysis-storage.ts'), 'utf8');
  const context = fs.readFileSync(path.join(root, 'context/AppDataContext.tsx'), 'utf8');
  const screen = fs.readFileSync(path.join(root, 'app/manual-analysis.tsx'), 'utf8');
  assert.match(importer, /copyAsync/);
  assert.doesNotMatch(importer, /textContent\s*:/);
  assert.match(storage, /anc-uav\/manual-analysis/);
  assert.doesNotMatch(storage, /AsyncStorage/);
  assert.match(context, /delete withoutLegacyText\.textContent/);
  assert.match(screen, /addPack\(parsedPack, false\)/);
  assert.match(screen, /active content pack and operating profile were not changed/);
});

test('Phase 1.1: numbered rule paragraphs are not dropped as headings while true headings remain headings', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-numbered',
    sourceFileName: 'antarctic-sample.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 20,
        method: 'embedded-text',
        text: [
          '4.2 MAXIMUM HEIGHT',
          '7. The aircraft must not exceed 120 m AGL.',
          '',
          '4.4.3.9 Hazardous Operations',
          '10. Flights must maintain a distance of 30 m (laterally) from people, buildings, vehicles or boats, unless',
          'approved in writing by the Chief Remote Pilot.',
          '',
          '15. RPA operations are generally only permitted:',
          'd. below 121 m (400 ft) above ground level',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });

  const figures = index.candidates.filter((candidate) => candidate.kind === 'operating-figure');
  assert.ok(
    figures.some((c) => /120 m AGL/i.test(c.evidenceText) && c.section === '4.2 MAXIMUM HEIGHT'),
    'numbered height sentence must be extracted under 4.2 MAXIMUM HEIGHT',
  );
  assert.ok(
    figures.some(
      (c) =>
        /30 m \(laterally\) from people/i.test(c.evidenceText) &&
        /approved in writing/i.test(c.evidenceText) &&
        c.section === '4.4.3.9 Hazardous Operations',
    ),
    'multi-line numbered people-distance sentence must be extracted whole under 4.4.3.9 Hazardous Operations',
  );
  assert.ok(
    figures.some((c) => /121 m \(400 ft\) above ground level/i.test(c.evidenceText)),
    'lettered sub-item with above ground level must be extracted as operating-figure',
  );
});

test('Phase 1.2: recognises common limit wording and aircraft-distance table rows', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-wording',
    sourceFileName: 'example-uav-sop-sample.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 29,
        method: 'embedded-text',
        text: [
          '3.2 STANDARD OPERATING LIMITS',
          'A UAV cannot be flown more than 120m or 400ft high.',
          'Operations must not occur within 30m of any person not directly associated with the flight.',
          'the RP should not operate the UAV within 500 ft vertically or 1500 m horizontally of any airborne conventionally piloted aircraft.',
        ].join('\n'),
      },
      {
        pageNumber: 28,
        method: 'embedded-text',
        text: [
          'AIRCRAFT MAXIMUM DISTANCE FROM PILOT',
          'Aircraft Type   Maximum Distance   Reference',
          'DJI Mavic Mini   500 m   from Pilot',
          'DJI Matrice 30T   1000 m   from Pilot',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });

  const figures = index.candidates.filter((candidate) => candidate.kind === 'operating-figure');
  assert.ok(figures.some((c) => /120m or 400ft high/i.test(c.evidenceText)), 'recognises 120m or 400ft high');
  assert.ok(figures.some((c) => /within 30m of any person/i.test(c.evidenceText)), 'recognises within 30m of any person');
  assert.ok(
    figures.some((c) => /500 ft vertically or 1500 m horizontally/i.test(c.evidenceText)),
    'recognises 500 ft vertically or 1500 m horizontally',
  );
  assert.ok(figures.some((c) => /DJI Mavic Mini/i.test(c.evidenceText) && /500 m/i.test(c.evidenceText)), 'recognises Mavic Mini table row');
  assert.ok(figures.some((c) => /DJI Matrice 30T/i.test(c.evidenceText) && /1000 m/i.test(c.evidenceText)), 'recognises Matrice 30T table row');
});

test('Phase 1.3: compares like with like for possible differing figures and treats 400 ft / 120-122 m as equivalent', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-conflicts',
    sourceFileName: 'limits.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 1,
        method: 'embedded-text',
        text: [
          'OPERATING LIMITS',
          'The aircraft must not exceed 120 m AGL.',
          'Maximum height is 400 ft above ground level.',
          'Do not fly above 121 m AGL.',
          'Flights must maintain a minimum distance of 30 m from uninvolved people.',
          'Do not operate within 500 ft vertically or 1500 m horizontally of any crewed aircraft.',
          'DJI Mavic Mini   500 m   from Pilot',
          'DJI Matrice 30T   1000 m   from Pilot',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });

  const figures = index.candidates.filter((c) => c.kind === 'operating-figure');
  assert.ok(figures.length >= 6);
  for (const fig of figures) {
    assert.equal(
      fig.possibleConflictWith.length,
      0,
      `Expected no false conflict on "${fig.evidenceText}", got ${fig.possibleConflictWith.join(', ')}`,
    );
  }
});

test('Phase 1.4 & 1.5: carries sections across page breaks marked continued and skips contents dot leaders', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-sections',
    sourceFileName: 'sections.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 1,
        method: 'embedded-text',
        text: [
          'TABLE OF CONTENTS',
          '4.2 Maximum Height 120 m AGL ......................... 21',
          '4.3 Radio Procedures 123.45 MHz . . . . . . . . . . 25',
        ].join('\n'),
      },
      {
        pageNumber: 2,
        method: 'embedded-text',
        text: [
          '4.2 MAXIMUM HEIGHT',
          'The remote pilot must not exceed 120 m AGL.',
        ].join('\n'),
      },
      {
        pageNumber: 3,
        method: 'embedded-text',
        text: [
          'Flights must also remain at least 30 m from uninvolved people.',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });

  assert.equal(
    index.candidates.some((c) => c.pageNumber === 1),
    false,
    'Table of contents lines with dot leaders must not produce candidates',
  );
  const page3Candidate = index.candidates.find((c) => c.pageNumber === 3);
  assert.ok(page3Candidate, 'Page 3 candidate must exist');
  assert.equal(page3Candidate.section, '4.2 MAXIMUM HEIGHT (continued)');
  assert.equal(page3Candidate.sourceReference, 'PDF page 3 · 4.2 MAXIMUM HEIGHT (continued)');
});

test('Phase 1.6: reserves candidate capacity for operating figures on later pages and supports document sets', () => {
  const fillerPages = Array.from({ length: 12 }, (_, idx) => ({
    pageNumber: idx + 1,
    method: 'embedded-text',
    text: [
      `SECTION ${idx + 1} GENERAL RULES`,
      ...Array.from(
        { length: 30 },
        (__, item) => `Rule ${idx + 1}.${item + 1}: The remote pilot must complete administrative log item ${idx + 1}-${item + 1} before closing.`,
      ),
    ].join('\n'),
  }));
  fillerPages.push({
    pageNumber: 13,
    method: 'embedded-text',
    text: [
      'OPERATING LIMITS',
      'The aircraft must not exceed 120 m AGL.',
      'Maintain at least 30 m from uninvolved people.',
    ].join('\n'),
  });

  const index = buildManualAnalysisIndex({
    documentId: 'local-long-part-1',
    sourceFileName: 'manual-part1.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata: { ...metadata, documentSetId: 'example-manual-7.2', documentSetLabel: 'Example UAV Operations Manual 7.2', partNumber: 1, partCount: 3 },
    pages: fillerPages,
    now: '2026-12-22T00:00:00.000Z',
  });

  assert.ok(index.candidates.length <= 300);
  const lateFigures = index.candidates.filter((c) => c.kind === 'operating-figure' && c.pageNumber === 13);
  assert.equal(lateFigures.length, 2, 'Operating figures from late pages must be preserved even when earlier pages hit the cap');
  assert.equal(index.metadata.documentSetId, 'example-manual-7.2');
});

test('Phase 1.7: re-extraction preserves unchanged review decisions and resets changed ones', () => {
  const { mergeReviewDecisions } = require('../lib/manual-analysis-model.ts');
  assert.equal(typeof mergeReviewDecisions, 'function');

  const first = buildManualAnalysisIndex({
    documentId: 'local-reextract',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 5,
        method: 'embedded-text',
        text: [
          '4.2 MAXIMUM HEIGHT',
          'The aircraft must not exceed 120 m AGL.',
          'Maximum wind during launch is 10 kt.',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });
  first.candidates[0].status = 'accepted';
  first.candidates[0].proposedText = 'Edited height note: 120 m AGL';
  first.candidates[1].status = 'discarded';

  const second = buildManualAnalysisIndex({
    documentId: 'local-reextract',
    sourceFileName: 'manual.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 5,
        method: 'embedded-text',
        text: [
          '4.2 MAXIMUM HEIGHT',
          'The aircraft must not exceed 120 m AGL.',
          'Maximum wind during launch is 15 kt.',
        ].join('\n'),
      },
    ],
    now: '2026-12-22T01:00:00.000Z',
  });

  const merged = mergeReviewDecisions(first, second);
  const heightCandidate = merged.candidates.find((c) => /120 m AGL/.test(c.evidenceText));
  const windCandidate = merged.candidates.find((c) => /15 kt/.test(c.evidenceText));
  assert.equal(heightCandidate.status, 'accepted');
  assert.equal(heightCandidate.proposedText, 'Edited height note: 120 m AGL');
  assert.equal(windCandidate.status, 'review-required');
});

test('Phase 1.8: picture-heavy pages with text headers combine embedded and OCR text or warn if unread', () => {
  const index = buildManualAnalysisIndex({
    documentId: 'local-picture-page',
    sourceFileName: 'example-operator-reoc.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: [
      {
        pageNumber: 50,
        method: 'embedded-and-ocr',
        text: [
          'Example UAV Operations Manual Revision 7.2 · Page 50 of 443',
          'CASA.ReOC.0123 · Expiry 30 April 2029',
        ].join('\n'),
        imageCoverage: 0.78,
      },
      {
        pageNumber: 131,
        method: 'embedded-text',
        text: 'Example UAV Operations Manual Revision 7.2 · Page 131 of 443',
        imageCoverage: 0.85,
        ocrSkippedImageHeavy: true,
      },
    ],
    now: '2026-12-22T00:00:00.000Z',
  });

  assert.ok(index.warnings.some((w) => /OCR text can contain recognition errors/i.test(w)));
  assert.ok(
    index.warnings.some((w) => /page 131/i.test(w) && /picture|image/i.test(w)),
    'Unread picture-heavy page must produce a warning',
  );
  const swift = fs.readFileSync(
    path.join(root, 'modules/anc-uav-manual-extractor/ios/ANCUAVManualExtractorModule.swift'),
    'utf8',
  );
  assert.match(swift, /embedded-and-ocr/, 'Swift extractor must support combining embedded and OCR text');
  assert.match(swift, /imageCoverage/, 'Swift extractor must compute page image coverage');
});

test('Phase 1: extracted manual text export helper formats readable offline export without network calls', () => {
  const { formatExtractedManualTextExport } = require('../lib/manual-analysis-model.ts');
  assert.equal(typeof formatExtractedManualTextExport, 'function');
  const index = buildManualAnalysisIndex({
    documentId: 'local-export',
    sourceFileName: 'sample.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: sourcePages,
    now: '2026-12-22T00:00:00.000Z',
  });
  const exported = formatExtractedManualTextExport(index);
  assert.match(exported, /Operations Manual/);
  assert.match(exported, /=== Page 12 \(embedded-text\) ===/);
  assert.match(exported, /=== Page 13 \(vision-ocr\) ===/);
  assert.match(exported, /120 m AGL/);
});

test('Phase 5: offline DOCX extractor preserves headings, lists, table rows, ignores macros/external links, and labels references as Word document', async () => {
  const Module = require('node:module');
  const { zipSync, strToU8 } = require('fflate');
  const {
    DOCX_MIME_TYPE,
    extractDocxFromBytes,
    isLegacyDocFile,
    MAX_DOCX_ENTRIES,
  } = require('../lib/docx-extractor.ts');

  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'expo-file-system/legacy') {
      return { documentDirectory: 'file:///mock/', EncodingType: { UTF8: 'utf8', Base64: 'base64' } };
    }
    if (request === 'react-native') {
      return { Platform: { OS: 'ios' }, Share: { share: async () => ({ action: 'sharedAction' }), dismissedAction: 'dismissedAction' } };
    }
    return origLoad.call(this, request, parent, isMain);
  };
  let validateManualAnalysisIndex;
  let extractManualPages;
  try {
    ({ validateManualAnalysisIndex, extractManualPages } = require('../lib/manual-analysis-storage.ts'));
  } finally {
    Module._load = origLoad;
  }

  assert.equal(isLegacyDocFile('old-manual.doc', 'application/msword'), true);
  assert.equal(isLegacyDocFile('current-manual.docx', DOCX_MIME_TYPE), false);
  await assert.rejects(
    () => extractManualPages({ fileName: 'legacy.doc', mimeType: 'application/msword', localUri: 'file:///mock/legacy.doc' }, () => {}, () => false),
    /Legacy \.doc files are not supported/i,
  );

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Operating Limits</w:t></w:r></w:p>
      <w:p><w:r><w:t xml:space="preserve"/></w:r><w:r><w:t>The remote pilot must not exceed 120 m AGL and must remain at least 30 m from uninvolved people.</w:t></w:r></w:p>
      <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Confirm battery voltage &amp; propellers before launch.</w:t></w:r></w:p>
      <w:p w:rsidR="001"/>
      <w:tbl>
        <w:tr>
          <w:tc><w:p w:rsidR="002"/><w:p><w:r><w:t>DJI Matrice 30T</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Maximum distance from pilot 1000 m</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    </w:body>
  </w:document>`;

  const docxBytes = zipSync({
    'word/document.xml': strToU8(documentXml),
    'word/vbaProject.bin': strToU8('fake-macro-payload'),
    'word/_rels/document.xml.rels': strToU8('<Relationships><Relationship Target="https://example.invalid/tracker" TargetMode="External"/></Relationships>'),
  });

  const extracted = extractDocxFromBytes(docxBytes);
  assert.equal(extracted.extractionMethod, 'docx');
  assert.equal(extracted.pages.length, 1);
  assert.equal(extracted.pages[0].method, 'word-xml');
  assert.match(extracted.pages[0].text, /# Operating Limits/);
  assert.match(extracted.pages[0].text, /- Confirm battery voltage & propellers before launch\./);
  assert.match(extracted.pages[0].text, /DJI Matrice 30T  \|  Maximum distance from pilot 1000 m/);
  assert.doesNotMatch(extracted.pages[0].text, /<w:|<\/w:/, 'self-closing XML tags must never leak raw XML into extracted text');
  assert.doesNotMatch(extracted.pages[0].text, /fake-macro-payload|example\.invalid/);

  const index = buildManualAnalysisIndex({
    documentId: 'local-docx-1',
    sourceFileName: 'example-operator-sample.docx',
    sourceMimeType: DOCX_MIME_TYPE,
    extractionMethod: extracted.extractionMethod,
    metadata,
    pages: extracted.pages,
    now: '2026-12-22T00:00:00.000Z',
  });

  // References cite Word document + heading, never "Text file"
  assert.ok(index.candidates.length >= 2);
  assert.ok(index.candidates.every((c) => c.sourceReference.startsWith('Word document · Operating Limits')));
  assert.equal(index.candidates.some((c) => c.sourceReference.startsWith('Text file')), false);

  const hits = searchManualIndex(index, 'Matrice 30T');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].sourceReference, 'Word document · Operating Limits');

  // Validator accepts both new docx index and legacy pdf/text indexes
  const validatedDocx = validateManualAnalysisIndex(JSON.parse(JSON.stringify(index)));
  assert.equal(validatedDocx.extractionMethod, 'docx');
  assert.equal(validatedDocx.pages[0].method, 'word-xml');

  const legacyPdfIndex = buildManualAnalysisIndex({
    documentId: 'local-legacy-pdf',
    sourceFileName: 'legacy.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata,
    pages: sourcePages,
    now: '2026-12-22T00:00:00.000Z',
  });
  const validatedLegacy = validateManualAnalysisIndex(JSON.parse(JSON.stringify(legacyPdfIndex)));
  assert.equal(validatedLegacy.extractionMethod, 'pdf');

  // Archive entry-count cap rejects overly large ZIP entry counts
  const tooManyEntries = {};
  for (let i = 0; i <= MAX_DOCX_ENTRIES; i += 1) {
    tooManyEntries[`dummy/${i}.txt`] = strToU8('x');
  }
  tooManyEntries['word/document.xml'] = strToU8(documentXml);
  assert.throws(
    () => extractDocxFromBytes(zipSync(tooManyEntries)),
    /entry archive safety limit/i,
  );

  // Missing word/document.xml throws clear error
  assert.throws(
    () => extractDocxFromBytes(zipSync({ 'other.xml': strToU8('<a/>') })),
    /missing word\/document\.xml/i,
  );
});

test('Private fixtures runner skips cleanly when private PDFs are absent', (t) => {
  const privateDir = path.join(root, 'scripts/fixtures/private');
  if (!fs.existsSync(privateDir) || fs.readdirSync(privateDir).filter((f) => f.endsWith('.pdf')).length === 0) {
    t.skip('Private PDF fixtures are not present in artifacts/anc-uav/scripts/fixtures/private/');
    return;
  }
  assert.ok(true);
});
