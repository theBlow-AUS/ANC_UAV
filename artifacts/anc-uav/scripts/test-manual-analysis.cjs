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
  operatorName: 'Southern Survey UAV',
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
  assert.match(pack.name, /Southern Survey UAV.*ReOC 123.*Operations Manual/);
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
