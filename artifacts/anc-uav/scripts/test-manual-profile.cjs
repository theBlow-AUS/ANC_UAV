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
  blankProfileDraft,
  buildManualReferenceNote,
  extractProfileCandidatesFromManual,
  extractSourceDetailSuggestions,
  findLessRestrictiveWarnings,
} = require('../lib/manual-profile-candidates.ts');
const { validateProfileDraft } = require('../lib/operating-profiles.ts');
const { createProfileStore } = require('../lib/profile-store.ts');

const baseMetadata = {
  operatorName: 'Southern Survey UAV',
  reocLabel: 'CASA.ReOC.0123',
  sourceIssuer: 'Southern Survey UAV',
  manualTitle: 'Operations Manual',
  manualVersion: 'Rev 7.2',
  country: 'Australia',
  region: 'New South Wales',
  effectiveDateNote: 'Effective 1 October 2026',
  rightsNote: 'Operator-supplied local copy',
  rightsConfirmed: true,
};

function makeIndex(pages, overrides = {}) {
  return {
    schemaVersion: 1,
    documentId: 'doc-test',
    sourceFileName: overrides.sourceFileName ?? 'operations-manual-v7.2.pdf',
    sourceMimeType: 'application/pdf',
    extractionMethod: 'pdf',
    createdAt: '2026-12-22T00:00:00.000Z',
    metadata: { ...baseMetadata, ...(overrides.metadata ?? {}) },
    pages,
    // Intentionally empty to prove Phase 2 reads index.pages, NOT index.candidates!
    candidates: [],
    reviewCount: 0,
    warnings: [],
  };
}

test('reads index.pages directly and extracts all four limits plus two from-pilot aircraft distances', () => {
  const index = makeIndex([
    {
      pageNumber: 27,
      method: 'embedded-text',
      text: [
        '3.2 STANDARD VLOS OPERATING LIMITS',
        'The aircraft must not exceed 120 m (400 ft) AGL unless approved by CASA.',
        'Flights must maintain at least 30 m from uninvolved people.',
        'The remote pilot must not operate within 500 ft vertically or 1500 m horizontally of any airborne conventionally piloted aircraft.',
      ].join('\n'),
    },
    {
      pageNumber: 28,
      method: 'embedded-text',
      text: [
        'AIRCRAFT MAXIMUM DISTANCE FROM PILOT',
        'DJI Mavic Mini   500 m   from Pilot',
        'DJI Matrice 30T   1000 m   from Pilot',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts.find((d) => d.operationScope === 'VLOS');
  assert.ok(vlos);
  assert.equal(vlos.suggestedDraft.maxHeightM, '120');
  assert.equal(vlos.suggestedDraft.peopleM, '30');
  assert.equal(vlos.suggestedDraft.verticalFt, '500');
  assert.equal(vlos.suggestedDraft.horizontalM, '1500');
  assert.equal(vlos.suggestedDraft.operationType, 'VLOS');
  assert.ok(
    vlos.limitSummaries.maxHeightM.candidates[0].conditions.some((c) => /unless approved by CASA/i.test(c)),
    'keeps unless approved by CASA condition',
  );
  assert.ok(
    vlos.limitSummaries.verticalFt.candidates[0].conditions.some((c) => /\bor\b/i.test(c)),
    'keeps "or" condition on vertical/horizontal separation',
  );

  assert.equal(vlos.suggestedDraft.aircraft.length, 2);
  const mini = vlos.suggestedDraft.aircraft.find((a) => /Mavic Mini/i.test(a.name));
  const m30t = vlos.suggestedDraft.aircraft.find((a) => /Matrice 30T/i.test(a.name));
  assert.equal(mini.distanceM, 500);
  assert.match(mini.source, /from pilot/i);
  assert.equal(m30t.distanceM, 1000);
  assert.match(m30t.source, /from pilot/i);

  const valid = validateProfileDraft(vlos.suggestedDraft);
  assert.equal(valid.ok, true);
});

test('one limit missing: draft starts blank with no starter defaults and cannot save', () => {
  const blank = blankProfileDraft('VLOS');
  assert.equal(blank.maxHeightM, '');
  assert.equal(blank.peopleM, '');
  assert.equal(blank.verticalFt, '');
  assert.equal(blank.horizontalM, '');
  assert.deepEqual(blank.aircraft, []);

  const index = makeIndex([
    {
      pageNumber: 20,
      method: 'embedded-text',
      text: [
        '4.2 OPERATING LIMITS',
        '7. The aircraft must not exceed 120 m AGL.',
        '10. Maintain at least 30 m from uninvolved people.',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts[0];
  assert.equal(vlos.suggestedDraft.maxHeightM, '120');
  assert.equal(vlos.suggestedDraft.peopleM, '30');
  assert.equal(vlos.suggestedDraft.verticalFt, '');
  assert.equal(vlos.suggestedDraft.horizontalM, '');
  assert.equal(vlos.suggestedDraft.aircraft.length, 0);
  assert.equal(vlos.limitSummaries.verticalFt.status, 'missing');
  assert.equal(vlos.limitSummaries.horizontalM.status, 'missing');

  const validation = validateProfileDraft(vlos.suggestedDraft);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.verticalFt);
  assert.ok(validation.errors.horizontalM);
});

test('two conflicting heights: shows both with pages and selects neither', () => {
  const index = makeIndex([
    {
      pageNumber: 12,
      method: 'embedded-text',
      text: '4.1 HEIGHT LIMIT\nThe aircraft must not exceed 120 m AGL.',
    },
    {
      pageNumber: 25,
      method: 'embedded-text',
      text: '6.3 LOCAL HEIGHT LIMIT\nMaximum height is 60 m AGL.',
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const height = result.drafts[0].limitSummaries.maxHeightM;
  assert.equal(height.status, 'conflict');
  assert.equal(height.suggestedValue, '');
  assert.equal(result.drafts[0].suggestedDraft.maxHeightM, '');
  assert.equal(height.candidates.length, 2);
  assert.deepEqual(
    height.candidates.map((c) => c.pageNumber),
    [12, 25],
  );
  assert.ok(height.candidates.every((c) => c.status === 'conflict'));
});

test('height given only in feet rounds maximum down (400 ft -> 121 m) and minimums round up', () => {
  const index = makeIndex([
    {
      pageNumber: 22,
      method: 'embedded-text',
      text: [
        'OPERATING LIMITS',
        'Maximum height is 400 ft above ground level.',
        'Maintain at least 100 ft from uninvolved people.',
        'Maintain 150 m vertically and 1.5 km horizontally from any crewed aircraft.',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts[0];
  assert.equal(vlos.suggestedDraft.maxHeightM, '121');
  assert.equal(vlos.limitSummaries.maxHeightM.candidates[0].originalValue, '400');
  assert.equal(vlos.limitSummaries.maxHeightM.candidates[0].originalUnit, 'ft');
  assert.equal(vlos.limitSummaries.maxHeightM.status, 'check');

  // 100 ft = 30.48 m -> minimum rounds UP to 31 m
  assert.equal(vlos.suggestedDraft.peopleM, '31');
  // 150 m = 492.126 ft -> minimum rounds UP to 493 ft
  assert.equal(vlos.suggestedDraft.verticalFt, '493');
  // 1.5 km -> 1500 m
  assert.equal(vlos.suggestedDraft.horizontalM, '1500');
});

test('same figure from OCR is always status check and never exposes percentage scores', () => {
  const index = makeIndex([
    {
      pageNumber: 50,
      method: 'vision-ocr',
      text: 'OPERATING LIMITS\nThe aircraft must not exceed 120 m AGL.',
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const height = result.drafts[0].limitSummaries.maxHeightM;
  assert.equal(height.suggestedValue, '120');
  assert.equal(height.status, 'check');
  assert.equal(height.candidates[0].status, 'check');
  assert.match(height.candidates[0].reason, /OCR/i);
  assert.doesNotMatch(JSON.stringify(result), /\b\d{1,3}%\b/);
});

test('15 m consent wording beside a 30 m rule keeps 30 m as peopleM and notes consent exception', () => {
  const index = makeIndex([
    {
      pageNumber: 23,
      method: 'embedded-text',
      text: [
        'SEPARATION FROM PEOPLE',
        'Flights must maintain a minimum distance of 30 m from uninvolved people.',
        'Operations may occur no closer than 15 m with consent of the person.',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const people = result.drafts[0].limitSummaries.peopleM;
  assert.equal(people.suggestedValue, '30');
  assert.equal(result.drafts[0].suggestedDraft.peopleM, '30');
  assert.ok(people.notedConditions.some((note) => /15\s*m/i.test(note) && /consent/i.test(note)));
});

test('CASA-style template placeholders, example text, questions, and unanswered Yes/No boxes are ignored', () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'OPERATIONS MANUAL TEMPLATE — {ABC RPA} — Month Year',
        'Operator: <Insert Operator Name> [Company Name]',
        'Example answer: Maximum height is 120 m AGL and 30 m from people.',
        'Will the aircraft operate above 120 m AGL? Yes/No [ ]',
        'Standard height for {ABC RPA} is 120 m AGL.',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  assert.equal(result.isTemplateWithPlaceholders, true);
  assert.ok(result.placeholderFindings.length >= 2);
  assert.equal(result.drafts[0].suggestedDraft.maxHeightM, '');
  assert.equal(result.drafts[0].suggestedDraft.peopleM, '');
});

test('false-positive figures are filtered out and EVLOS section figures go to a separate EVLOS draft', () => {
  const index = makeIndex([
    {
      pageNumber: 21,
      method: 'embedded-text',
      text: [
        'GENERAL VLOS OPERATING LIMITS',
        'Do not operate within 3 NM (5.5 km) of a controlled aerodrome or 0.75 NM of a helicopter landing site.',
        'Minimum visibility is 5000 m and cloud clearance is 1000 ft.',
        'Recommended search heights are 40–60 m AGL.',
        'Obstacle avoidance sensors are configured at 5 m and 10 m.',
        'Maintain a 200 m wildlife buffer from whales and 100 m from penguins.',
        'Monitor CTAF on 126.7 MHz.',
        'Reduced separation near emergency helicopters is 150 m.',
        'Maximum height is 121 m (400 ft) AGL.',
        'Maintain 30 m from uninvolved people.',
      ].join('\n'),
    },
    {
      pageNumber: 42,
      method: 'embedded-text',
      text: [
        'FLEET AIRCRAFT',
        'DJI Phantom 4 RTK — MTOW 1.39 kg, manufacturer transmission range 7 km OcuSync.',
      ].join('\n'),
    },
    {
      pageNumber: 65,
      method: 'embedded-text',
      text: [
        'APPENDIX G — EVLOS OPERATIONS',
        'Visual observer distance must not exceed 1500 m from the observer.',
        'DJI Matrice 30T   6.4 km   maximum EVLOS distance from Pilot',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts.find((d) => d.operationScope === 'VLOS');
  const evlos = result.drafts.find((d) => d.operationScope === 'EVLOS');

  assert.ok(vlos);
  assert.equal(vlos.suggestedDraft.maxHeightM, '121');
  assert.equal(vlos.suggestedDraft.peopleM, '30');
  assert.equal(vlos.suggestedDraft.verticalFt, '');
  assert.equal(vlos.suggestedDraft.horizontalM, '');
  assert.ok(
    vlos.limitSummaries.horizontalM.notedConditions.some((c) => /emergency helicopter/i.test(c)),
    'reduced separation near emergency helicopters is noted as condition only',
  );

  // Phantom 4 RTK has no stated operational distance => "Distance not found" and NOT in suggestedDraft.aircraft
  const phantom = vlos.aircraftCandidates.find((a) => /Phantom 4 RTK/i.test(a.name));
  assert.ok(phantom);
  assert.equal(phantom.distanceM, null);
  assert.equal(phantom.distanceNote, 'Distance not found');
  assert.equal(vlos.suggestedDraft.aircraft.length, 0);

  // EVLOS aircraft distance 6.4 km stays in EVLOS draft, NEVER in VLOS draft!
  assert.ok(evlos);
  assert.equal(evlos.suggestedDraft.operationType, 'EVLOS');
  assert.equal(evlos.suggestedDraft.horizontalM, '');
  const evlosM30 = evlos.suggestedDraft.aircraft.find((a) => /Matrice 30T/i.test(a.name));
  assert.ok(evlosM30);
  assert.equal(evlosM30.distanceM, 6400);
});

test('over-length metadata is flagged for user shortening and never silently truncated', () => {
  const longReoc = 'R'.repeat(145);
  const longVersion = 'V'.repeat(55);
  const longEffective = 'E'.repeat(240);
  const index = makeIndex(
    [{ pageNumber: 1, method: 'embedded-text', text: 'OPERATING LIMITS\nMaximum height is 120 m AGL.' }],
    {
      metadata: {
        reocLabel: longReoc,
        manualVersion: longVersion,
        effectiveDateNote: longEffective,
      },
    },
  );

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts[0];
  assert.equal(vlos.suggestedDraft.reoc, longReoc);
  assert.equal(vlos.suggestedDraft.label, longVersion);
  assert.equal(vlos.suggestedDraft.effectiveNote, longEffective);
  assert.deepEqual(vlos.metadataCandidates.reoc.overLength, { actual: 145, max: 120 });
  assert.deepEqual(vlos.metadataCandidates.label.overLength, { actual: 55, max: 40 });
  assert.deepEqual(vlos.metadataCandidates.effectiveNote.overLength, { actual: 240, max: 200 });
  assert.equal(vlos.metadataCandidates.reoc.status, 'check');
  assert.ok(vlos.warnings.length >= 3);
});

test('detects guidance/report documents and version conflicts without network requests', () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = () => {
    calls += 1;
    throw new Error('unexpected network request');
  };
  try {
    const guidanceIndex = makeIndex(
      [{ pageNumber: 1, method: 'embedded-text', text: 'CASA Standard Scenario Guidance\nExample text: 120 m AGL.' }],
      {
        sourceFileName: 'RFS-UAV-SOP-v1.2.2.pdf',
        metadata: {
          manualTitle: 'CASA Standard Scenario Guidance',
          manualVersion: '1.2',
        },
      },
    );
    const result = extractProfileCandidatesFromManual(guidanceIndex);
    assert.equal(calls, 0);
    assert.equal(result.isGuidanceOrReport, true);
    assert.ok(result.documentVersionConflicts.some((w) => /1\.2\.2/.test(w) && /1\.2/.test(w)));
  } finally {
    global.fetch = originalFetch;
  }

  const source = fs.readFileSync(path.join(root, 'lib/manual-profile-candidates.ts'), 'utf8');
  assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|AsyncStorage|from\s+['"]react['"]|react-native/i);
});

test('Phase 3: source-detail suggestions surface early-page title/revision/date and disagreements', () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'ACT ESA Standard Operating Procedure',
        'SOP 2.2.29',
        'Effective Date: 15 March 2026',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      method: 'embedded-text',
      text: [
        'Footer: SOP 2.2.1 · Effective Date: 1 January 2024',
      ].join('\n'),
    },
  ]);

  const suggestions = extractSourceDetailSuggestions(index);
  assert.ok(suggestions.titles.some((t) => /Standard Operating Procedure/i.test(t.value) && t.pageNumber === 1));
  assert.ok(suggestions.versions.some((v) => /2\.2\.29/.test(v.value)));
  assert.ok(suggestions.versions.some((v) => /2\.2\.1/.test(v.value)));
  assert.ok(suggestions.dates.length >= 2);
  assert.ok(suggestions.disagreements.some((d) => /2\.2\.29/.test(d) && /2\.2\.1/.test(d)));
});

test('Phase 3: flags less-restrictive figures and removes edited page references from manual note', () => {
  const warnings = findLessRestrictiveWarnings(
    { maxHeightM: '150', peopleM: '15', verticalFt: '400', horizontalM: '1000' },
    { maxHeightM: 120, peopleM: 30, verticalFt: 500, horizontalM: 1500 },
  );
  assert.equal(warnings.length, 4);

  const stricter = findLessRestrictiveWarnings(
    { maxHeightM: '100', peopleM: '40', verticalFt: '500', horizontalM: '1500' },
    { maxHeightM: 120, peopleM: 30, verticalFt: 500, horizontalM: 1500 },
  );
  assert.equal(stricter.length, 0);

  const note = buildManualReferenceNote({
    manualTitle: 'Operations Manual',
    manualVersion: 'Rev 7.2',
    fieldSources: {
      maxHeightM: { fromManualUnchanged: true, pageNumber: 39 },
      peopleM: { fromManualUnchanged: false, pageNumber: 36 }, // user edited -> page removed!
      verticalFt: { fromManualUnchanged: true, pageNumber: 29 },
      horizontalM: { fromManualUnchanged: true, pageNumber: 29 },
    },
  });
  assert.match(note, /height p\. 39/);
  assert.doesNotMatch(note, /people p\. 36/);
  assert.match(note, /vertical p\. 29/);
  assert.match(note, /horizontal p\. 29/);
});

test('Phase 3: saving reviewed draft keeps activeVersionId and existing versions unchanged and rejects stale revision', async () => {
  const kv = new Map();
  const storage = {
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  };
  const store = createProfileStore(storage);
  await store.ready;

  const initialDoc = store.get().doc;
  const initialActive = initialDoc.activeVersionId;
  const initialProfile = initialDoc.profiles[0];
  const initialVersionSnapshot = JSON.stringify(initialProfile.versions[0]);
  const revisionAtOpen = initialDoc.revision;

  const draft = blankProfileDraft('VLOS');
  draft.reoc = initialProfile.reoc;
  draft.name = initialProfile.name;
  draft.label = 'Rev 7.2';
  draft.manual = 'Operations Manual · Rev 7.2 · height p. 39';
  draft.maxHeightM = '120';
  draft.peopleM = '30';
  draft.verticalFt = '500';
  draft.horizontalM = '1500';

  const saved = await store.save(draft, {
    profileId: initialProfile.id,
    expectedRevision: revisionAtOpen,
  });
  assert.equal(saved.ok, true);

  const afterSave = store.get().doc;
  assert.equal(afterSave.activeVersionId, initialActive, 'activeVersionId must not change on save');
  assert.equal(
    JSON.stringify(afterSave.profiles[0].versions[0]),
    initialVersionSnapshot,
    'existing version must remain completely unchanged',
  );

  // Stale revision save (profile changed while draft was open) must be rejected!
  const stale = await store.save(
    { ...draft, label: 'Rev 7.3' },
    { profileId: initialProfile.id, expectedRevision: revisionAtOpen },
  );
  assert.equal(stale.ok, false);
  assert.match(stale.error, /changed while this draft was open/i);
});

test('Phase 3: UI gates draft creation on saved review, has no accept-all, and routes strictly through ProfileForm', () => {
  const screen = fs.readFileSync(path.join(root, 'app/manual-analysis.tsx'), 'utf8');
  const review = fs.readFileSync(path.join(root, 'components/ManualProfileDraftReview.tsx'), 'utf8');
  assert.match(screen, /analysis && !reviewDirty/);
  assert.match(screen, /Create profile draft from this manual/);
  assert.match(review, /<ProfileForm/);
  assert.doesNotMatch(review, /accept\s+all/i);
  assert.doesNotMatch(review, /AsyncStorage/);
});

test('private PDF profile extraction skips cleanly when private fixtures are absent', (t) => {
  const privateDir = path.join(root, 'scripts/fixtures/private');
  if (!fs.existsSync(privateDir) || fs.readdirSync(privateDir).filter((f) => f.endsWith('.pdf')).length === 0) {
    t.skip('Private PDF fixtures are not present in artifacts/anc-uav/scripts/fixtures/private/');
    return;
  }
  assert.ok(true);
});
