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
const { PROFILES_KEY, starterDoc, validateProfileDraft, exportProfiles } = require('../lib/operating-profiles.ts');
const { createProfileStore } = require('../lib/profile-store.ts');
const {
  REOC_RECORDS_KEY,
  approvalExpiryStatus,
  computeOperationStatus,
  exportReocRecords,
  findLinkedReocRecord,
  readReocRecords,
  REOC_OPERATIONS,
} = require('../lib/reoc-records.ts');
const { createReocStore } = require('../lib/reoc-store.ts');
const {
  buildReocRecordFromExtraction,
  extractCasaInstrument,
  extractReocFromManual,
  getUnreviewedReocItems,
  mergeKeyPeopleHistory,
  mergeReocRecords,
  skipAllInSection,
  summarizeReocReviewProgress,
} = require('../lib/reoc-extractor.ts');
const {
  createReocReviewDraftStore,
  emptyReocReviewDecisions,
} = require('../lib/reoc-review-draft.ts');
const {
  DOCX_VIEWER_NOTICE,
  loadLocalDocumentForViewing,
} = require('../lib/local-document-reader.ts');
const { DOCX_MIME_TYPE } = require('../lib/docx-extractor.ts');
const { zipSync, strToU8 } = require('fflate');

function includeAllDecisions(extraction) {
  return {
    identity: 'include',
    keyPeople: Object.fromEntries(extraction.keyPeople.map((item) => [item.id, 'include'])),
    contacts: Object.fromEntries(extraction.contacts.map((item) => [item.id, 'include'])),
    approvals: Object.fromEntries(extraction.approvals.map((item) => [item.id, 'include'])),
    requirements: Object.fromEntries(extraction.requirements.map((item) => [item.id, 'include'])),
    disagreements: Object.fromEntries(extraction.disagreements.map((item) => [item.id, 'include'])),
    listedApprovals: Object.fromEntries(extraction.listedApprovalsInManual.map((op) => [op, 'include'])),
  };
}

const baseMetadata = {
  operatorName: 'Example Rotor Services',
  reocLabel: 'CASA.ReOC.0123',
  sourceIssuer: 'Example Rotor Services',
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
        sourceFileName: 'example-region-uav-sop-v1.2.2.pdf',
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
        'Example Region Standard Operating Procedure',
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
  const kv = new Map([[PROFILES_KEY, JSON.stringify(starterDoc())]]);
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

test('Phase 4: extracts organisation table, wrapped key-people labels, unnumbered roles, blocks 000, and keeps ATSB reporting separate', () => {
  const index = makeIndex([
    {
      pageNumber: 7,
      method: 'embedded-text',
      text: [
        'ORGANISATION DETAILS',
        'Name of legal entity: Example Rotor Services Pty Ltd',
        'Trading name: Example Aerial Services',
        'ARN: 0000001',
        'ABN: 00 000 000 000',
        'Operating agency: Example Regional Response Unit',
        'Managed service provider: Example Rotor Services Pty Ltd',
      ].join('\n'),
    },
    {
      pageNumber: 8,
      method: 'embedded-text',
      text: [
        'KEY PERSONNEL',
        'Chief Remote Pilot   Morgan Example   ARN 0000002   12 March 2025',
        'BVLOS Responsible',
        'Person Riley Sample   ARN 0000003   01 April 2026',
        'Emergency Services   000',
        'ATSB Aviation Reporting   1800 000 000',
        'In an incident, contact the Example Duty Officer immediately.',
      ].join('\n'),
    },
    {
      pageNumber: 50,
      method: 'embedded-and-ocr',
      text: [
        'Trading name: Example Rotor Response UAV',
        'Number CASA.ReOC.0123 · Expiry date: 30 April 2029',
        'Page 50 of 443',
      ].join('\n'),
    },
  ]);

  const extraction = extractReocFromManual(index);
  assert.equal(extraction.identity.legalName, 'Example Rotor Services Pty Ltd');
  assert.equal(extraction.identity.arn, '0000001');
  assert.equal(extraction.identity.reocNumber, 'CASA.ReOC.0123');
  assert.equal(extraction.operatingAgency, 'Example Regional Response Unit');
  assert.equal(extraction.reocHolder, 'Example Rotor Services Pty Ltd');
  assert.ok(
    extraction.keyPeople.some((p) => p.position === 'BVLOS Responsible Person' && /Riley Sample/.test(p.name)),
    'wrapped BVLOS Responsible Person label must be joined and extracted',
  );
  assert.equal(
    extraction.contacts.some((c) => c.number === '000'),
    false,
    '000 must never be added to extracted contacts',
  );
  assert.equal(
    extraction.contacts.some((c) => /12 345 678 901/.test(c.number)),
    false,
    'ABN must not be extracted as a phone contact',
  );
  assert.equal(
    extraction.approvals.some((a) => a.allows === 'BVLOS' || a.allows === 'EVLOS class 1'),
    false,
    'CASA.ReOC.* reference in a manual mentioning BVLOS Responsible Person must not fabricate a BVLOS/EVLOS approval',
  );
  const atsb = extraction.contacts.find((c) => /ATSB/i.test(c.nameOrRole));
  assert.ok(atsb);
  assert.equal(atsb.isReportingContact, true);
  const dutyOfficer = extraction.contacts.find((c) => /Duty Officer/i.test(c.nameOrRole));
  assert.ok(dutyOfficer);
  assert.equal(dutyOfficer.number, 'Number not found');
  assert.ok(
    extraction.disagreements.some((d) => /Trading name differs/i.test(d.topic)),
    'trading name disagreement between pages 7 and 50 must be preserved',
  );
  assert.equal(extraction.statedTotalPages, 443);
});

test('Phase 4: dedicated CASA instrument reader parses dates, conditions, aircraft, expiry warnings, and status transitions', () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0123',
        'Revision: 2',
        'Holder: Example Rotor Services Pty Ltd',
        'ARN: 0000001',
        'This instrument commences on 5 May 2026 and is repealed at the end of 30 April 2029.',
        'Definitions of approved RPA:',
        'Group 1 multirotor: DJI Matrice 30T',
        'Schedule 1 — Conditions',
        '1. Operations must not exceed 400 ft AGL outside controlled airspace (OCTA).',
        '2. Do not operate within 3 NM of a controlled aerodrome without ATC approval.',
        '3. Schedule 1 conditions override the operator procedures where inconsistent.',
      ].join('\n'),
    },
  ]);

  const approvals = extractCasaInstrument(index);
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].instrumentNumber, 'CASA.EVLOS.0123');
  assert.equal(approvals[0].revision, '2');
  assert.equal(approvals[0].arn, '0000001');
  assert.equal(approvals[0].startDate, '5 May 2026');
  assert.equal(approvals[0].expiryDate, '30 April 2029');
  assert.equal(approvals[0].allows, 'EVLOS class 1');
  assert.ok(approvals[0].conditions.length >= 3);
  assert.equal(approvals[0].confirmedByUser, false);

  // Unconfirmed => Listed only; Confirmed & valid => Approval on file
  assert.equal(
    computeOperationStatus({
      operation: 'EVLOS class 1',
      approvals,
      listedInManual: true,
      hasProcedures: true,
      missingInContents: false,
      now: new Date('2026-12-22T00:00:00Z'),
    }),
    'Listed only',
  );
  approvals[0].confirmedByUser = true;
  assert.equal(
    computeOperationStatus({
      operation: 'EVLOS class 1',
      approvals,
      listedInManual: true,
      hasProcedures: true,
      missingInContents: false,
      now: new Date('2026-12-22T00:00:00Z'),
    }),
    'Approval on file',
  );

  // Expiry warnings: within 60 days vs expired
  assert.equal(approvalExpiryStatus('2027-02-01', new Date('2026-12-22T00:00:00Z')).state, 'expiring-soon');
  assert.equal(approvalExpiryStatus('2026-11-01', new Date('2026-12-22T00:00:00Z')).state, 'expired');
  assert.equal(REOC_OPERATIONS.includes('OCTA'), false, 'OCTA must never be an operation type');
});

test('Phase 4: two documents naming different people in the same role flag older entry and keep ReOC storage separate from profiles', async () => {
  const older = [{
    id: 'p1', position: 'Chief Remote Pilot', name: 'Casey Sample', arn: '0000011',
    dateApproved: '1 Jan 2023', phone: '', email: '', sourceDocument: 'Manual 6.8',
    sourcePage: 8, documentDate: '1 January 2024', possiblyOutOfDate: false, exactWording: 'CRP Casey Sample',
  }];
  const newer = [{
    id: 'p2', position: 'Chief Remote Pilot', name: 'Jordan Sample', arn: '0000012',
    dateApproved: '1 Feb 2026', phone: '', email: '', sourceDocument: 'Manual 7.2',
    sourcePage: 8, documentDate: '1 March 2026', possiblyOutOfDate: false, exactWording: 'CRP Jordan Sample',
  }];
  const merged = mergeKeyPeopleHistory(older, newer);
  assert.equal(merged.find((p) => p.id === 'p1').possiblyOutOfDate, true);
  assert.equal(merged.find((p) => p.id === 'p2').possiblyOutOfDate, false);

  const kv = new Map();
  const storage = {
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  };
  const profiles = createProfileStore(storage);
  const reocs = createReocStore(storage);
  await Promise.all([profiles.ready, reocs.ready]);

  const idx = makeIndex([{ pageNumber: 1, method: 'embedded-text', text: 'Chief Remote Pilot   Jordan Sample   ARN 0000012\nATSB Reporting   1800 000 000' }]);
  const ext = extractReocFromManual(idx);
  const rec = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: idx,
    extraction: ext,
    decisions: includeAllDecisions(ext),
  });
  const saved = await reocs.saveRecord(rec);
  assert.equal(saved.ok, true);

  // Ordinary profile backup must NOT contain personal names, phone numbers, or ARNs from ReOC records
  const profileBackup = exportProfiles(profiles.get().doc);
  assert.doesNotMatch(profileBackup, /Jordan Sample|0000012|1800 000 000/);

  // Separate ReOC export contains the privacy warning and the record
  const reocExport = exportReocRecords(reocs.get().doc);
  assert.match(reocExport, /personal names, phone numbers/i);
  assert.match(reocExport, /Jordan Sample/);
});

test('Phase 4: saving a manual followed by a CASA instrument and newer manual merges into one linked ReOC record', async () => {
  const kv = new Map();
  const storage = {
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  };
  const reocs = createReocStore(storage);
  await reocs.ready;

  const reocLabel = 'Example Rotor Services';
  const manualV1 = {
    ...makeIndex(
      [{ pageNumber: 7, method: 'embedded-text', text: 'Name of legal entity: Example Rotor Services Pty Ltd\nChief Remote Pilot   Casey Sample   ARN 0000011\nATSB Reporting   1800 000 000' }],
      { manualTitle: 'Example Operations Manual 6.8', manualVersion: '6.8', effectiveDateNote: '1 January 2024' },
    ),
    documentId: 'doc-manual-1',
  };
  const ext1 = extractReocFromManual(manualV1);
  const save1 = await reocs.saveRecord(
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: manualV1, extraction: ext1, decisions: includeAllDecisions(ext1) }),
  );
  assert.equal(save1.ok, true);

  const casaInst = {
    ...makeIndex(
      [{
        pageNumber: 1,
        method: 'embedded-text',
        text: [
          'Instrument number CASA.EVLOS.0123',
          'Revision: 2',
          'Holder: Example Rotor Services Pty Ltd',
          'ARN: 0000001',
          'This instrument commences on 5 May 2026 and is repealed at the end of 30 April 2029.',
        ].join('\n'),
      }],
      { manualTitle: 'Example EVLOS Instrument 2', manualVersion: '2', effectiveDateNote: '5 May 2026' },
    ),
    documentId: 'doc-casa-evlos',
  };
  const ext2 = extractReocFromManual(casaInst);
  const save2 = await reocs.saveRecord(
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: casaInst, extraction: ext2, decisions: includeAllDecisions(ext2) }),
  );
  assert.equal(save2.ok, true);

  const manualV2 = {
    ...makeIndex(
      [{ pageNumber: 8, method: 'embedded-text', text: 'Chief Remote Pilot   Jordan Sample   ARN 0000012' }],
      { manualTitle: 'Example Operations Manual 7.2', manualVersion: '7.2', effectiveDateNote: '1 March 2026' },
    ),
    documentId: 'doc-manual-2',
  };
  const ext3 = extractReocFromManual(manualV2);
  const save3 = await reocs.saveRecord(
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: manualV2, extraction: ext3, decisions: includeAllDecisions(ext3) }),
  );
  assert.equal(save3.ok, true);

  assert.equal(reocs.get().doc.records.length, 1, 'sequential saves for the same linkedReocLabel must merge into one record');
  const linked = findLinkedReocRecord(reocs.get().doc, reocLabel);
  assert.ok(linked);
  assert.equal(linked.documents.length, 3);
  assert.ok(linked.approvals.some((a) => a.instrumentNumber === 'CASA.EVLOS.0123' && a.allows === 'EVLOS class 1'));
  assert.equal(linked.keyPeople.find((p) => /Casey Sample/.test(p.name)).possiblyOutOfDate, true);
  assert.equal(linked.keyPeople.find((p) => /Jordan Sample/.test(p.name)).possiblyOutOfDate, false);
});

test('Phase 1 safety: instrument revisions stay separate, unconfirmed, and older revisions cannot overwrite newer', () => {
  const rev1Index = makeIndex(
    [{
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0456',
        'Revision Number: 1',
        'Holder: Example Rotor Services Pty Ltd',
        'This instrument commences on 1 January 2025 and is repealed at the end of 31 December 2027.',
        'Schedule 1 — Conditions',
        '1. Operations must remain within visual line of sight of an observer.',
      ].join('\n'),
    }],
    { manualTitle: 'Example EVLOS Rev 1', manualVersion: '1', effectiveDateNote: '1 January 2025' },
  );
  const rev2Index = makeIndex(
    [{
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0456',
        'Revision Number: 2',
        'Holder: Example Rotor Services Pty Ltd',
        'This instrument commences on 1 June 2026 and is repealed at the end of 30 June 2029.',
        'Schedule 1 — Conditions',
        '1. Operations must remain within visual line of sight of a trained observer.',
        '2. Radio communication must be maintained continuously.',
      ].join('\n'),
    }],
    { manualTitle: 'Example EVLOS Rev 2', manualVersion: '2', effectiveDateNote: '1 June 2026' },
  );

  const ext1 = extractReocFromManual(rev1Index);
  const ext2 = extractReocFromManual(rev2Index);
  assert.equal(ext1.approvals[0].revision, '1', 'Revision Number must extract "1", not "Number"');
  assert.equal(ext2.approvals[0].revision, '2');
  assert.equal(ext2.approvals[0].conditions.length, 2);

  // Confirm Rev 1, then merge Rev 2 -> Rev 2 must stay separate and UNCONFIRMED; Rev 1 becomes superseded
  const rec1 = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: rev1Index,
    extraction: ext1,
    decisions: includeAllDecisions(ext1),
  });
  rec1.approvals[0].confirmedByUser = true;

  const rec2 = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: rev2Index,
    extraction: ext2,
    decisions: includeAllDecisions(ext2),
  });
  const mergedForward = mergeReocRecords(rec1, rec2, new Date('2026-12-22T00:00:00Z'));
  assert.equal(mergedForward.approvals.length, 2, 'different revisions must remain separate entries');
  const mergedRev1 = mergedForward.approvals.find((a) => a.revision === '1');
  const mergedRev2 = mergedForward.approvals.find((a) => a.revision === '2');
  assert.equal(mergedRev1.superseded, true, 'older revision should be marked superseded');
  assert.equal(mergedRev2.confirmedByUser, false, 'new revision must NOT inherit confirmation from older revision');
  assert.equal(mergedRev2.superseded, false);
  assert.notEqual(
    mergedForward.operationStatuses['EVLOS class 1'],
    'Approval on file',
    'superseded Rev 1 and unconfirmed Rev 2 must not produce Approval on file',
  );

  // Now merge older Rev 1 after confirmed Rev 2 -> Rev 2 must remain active and confirmed, Rev 1 superseded
  mergedRev2.confirmedByUser = true;
  const mergedBackward = mergeReocRecords(mergedForward, rec1, new Date('2026-12-22T00:00:00Z'));
  const backRev1 = mergedBackward.approvals.find((a) => a.revision === '1');
  const backRev2 = mergedBackward.approvals.find((a) => a.revision === '2');
  assert.equal(backRev2.confirmedByUser, true);
  assert.equal(backRev2.superseded, false, 'importing an older revision must not supersede a newer one');
  assert.equal(backRev1.superseded, true);

  // Three revisions out of order: confirmed Rev 2 -> unconfirmed Rev 3 -> older Rev 1
  const rev3Index = makeIndex(
    [{
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0456',
        'Revision Number: 3',
        'Holder: Example Rotor Services Pty Ltd',
        'This instrument commences on 1 November 2026 and is repealed at the end of 30 November 2029.',
      ].join('\n'),
    }],
    { manualTitle: 'Example EVLOS Rev 3', manualVersion: '3', effectiveDateNote: '1 November 2026' },
  );
  const ext3 = extractReocFromManual(rev3Index);
  const rec3 = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: rev3Index,
    extraction: ext3,
    decisions: includeAllDecisions(ext3),
  });
  const rec2Confirmed = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: rev2Index,
    extraction: ext2,
    decisions: includeAllDecisions(ext2),
  });
  rec2Confirmed.approvals[0].confirmedByUser = true;
  const merged2Then3 = mergeReocRecords(rec2Confirmed, rec3, new Date('2026-12-22T00:00:00Z'));
  const merged2Then3Then1 = mergeReocRecords(merged2Then3, rec1, new Date('2026-12-22T00:00:00Z'));
  assert.equal(merged2Then3Then1.approvals.find((a) => a.revision === '1').superseded, true);
  assert.equal(merged2Then3Then1.approvals.find((a) => a.revision === '2').superseded, true, 'middle Rev 2 must stay superseded after importing older Rev 1');
  assert.equal(merged2Then3Then1.approvals.find((a) => a.revision === '3').superseded, false);
  assert.equal(merged2Then3Then1.approvals.find((a) => a.revision === '3').confirmedByUser, false);
  assert.notEqual(
    merged2Then3Then1.operationStatuses['EVLOS class 1'],
    'Approval on file',
    'superseded middle Rev 2 must never reactivate Approval on file',
  );
});

test('Phase 1 safety: unreadable expiry never counts as Approval on file and v1 migration resets confirmations', async () => {
  const unknownExpiry = approvalExpiryStatus('TBC', new Date('2026-12-22T00:00:00Z'));
  assert.equal(unknownExpiry.state, 'unknown');
  assert.match(unknownExpiry.message, /Expiry not readable: check/i);

  const invalidCalendar = approvalExpiryStatus('31/02/2028', new Date('2026-12-22T00:00:00Z'));
  assert.equal(invalidCalendar.state, 'unknown');

  const status = computeOperationStatus({
    operation: 'EVLOS class 1',
    approvals: [{
      id: 'a-unknown',
      instrumentNumber: 'CASA.EVLOS.0999',
      revision: '1',
      holder: 'Example Rotor Services',
      allows: 'EVLOS class 1',
      startDate: '1 January 2026',
      expiryDate: 'TBC',
      conditions: [],
      approvedAircraft: [],
      confirmedByUser: true,
      superseded: false,
      sourceDocument: 'Example Instrument',
      sourcePage: 1,
    }],
    listedInManual: false,
    hasProcedures: true,
    missingInContents: false,
    now: new Date('2026-12-22T00:00:00Z'),
  });
  assert.notEqual(status, 'Approval on file', 'unreadable expiry must never produce Approval on file');

  // Legacy v1 doc with confirmedByUser: true must migrate to v2 with confirmedByUser reset to false
  const kv = new Map();
  const legacyIndex = makeIndex(
    [{
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0123',
        'Revision: 2',
        'Holder: Example Rotor Services Pty Ltd',
        'ARN: 0000001',
        'This instrument commences on 1 May 2026 and is repealed at the end of 30 April 2029.',
      ].join('\n'),
    }],
    { manualTitle: 'Legacy Instrument', manualVersion: '2', effectiveDateNote: '1 May 2026' },
  );
  const legacyExt = extractReocFromManual(legacyIndex);
  const legacyRecord = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: legacyIndex,
    extraction: legacyExt,
    decisions: includeAllDecisions(legacyExt),
  });
  legacyRecord.approvals[0].confirmedByUser = true;
  legacyRecord.operationStatuses['EVLOS class 1'] = 'Approval on file';
  const legacyV1 = {
    version: 1,
    revision: 3,
    records: [legacyRecord],
  };
  kv.set(REOC_RECORDS_KEY, JSON.stringify(legacyV1));
  const migrated = readReocRecords(JSON.stringify(legacyV1));
  assert.equal(migrated.version, 2);
  assert.equal(migrated.records[0].approvals[0].confirmedByUser, false);
  assert.notEqual(
    migrated.records[0].operationStatuses['EVLOS class 1'],
    'Approval on file',
    'v1->v2 migration must recompute operationStatuses so stale Approval on file is cleared',
  );

  const store = createReocStore({
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  });
  await store.ready;
  assert.equal(store.get().reconfirmationRequired, true);
  assert.equal(store.get().doc.records[0].approvals[0].confirmedByUser, false);
});

test('Phase 1 safety: ReOC extraction requires explicit Include/Skip per item and filters false-positive people, contacts, requirements, and definitions', () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'RISK MATRIX',
        'Likely   4   Rare   1   2023-08-15',
        'August 2023   Job 884210   DJI Matrice 30T',
        'Chief Remote Pilot The',
        'Chief Remote Pilot NOTE: A copy of this page must be kept on site.',
        'KEY PERSONNEL',
        'Chief Remote Pilot   Taylor Sample   ARN 0000099   10 May 2026',
        'Operations Desk Phone   02 9000 0000',
        'EVLOS OPERATIONS',
        '1. The remote pilot must maintain continuous radio contact with',
        'the observer throughout the flight.',
        '2. The crew must not operate unless',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0777',
        'Revision Number: 3',
        'Definitions',
        'DJI Matrice 30T means an example multirotor mentioned only in definitions.',
        'Approved aircraft:',
        'DJI Mavic 3 Enterprise multirotor',
        'Schedule 1 — Conditions',
        '1. Flights must remain clear of cloud.',
      ].join('\n'),
    },
  ]);

  const extraction = extractReocFromManual(index);
  assert.equal(extraction.keyPeople.length, 1);
  assert.equal(extraction.keyPeople[0].name, 'Taylor Sample');
  assert.equal(extraction.contacts.length, 1);
  assert.equal(extraction.contacts[0].number, '02 9000 0000');
  assert.ok(
    extraction.requirements.some((r) => /continuous radio contact with the observer/i.test(r.exactWording) && r.operation === 'EVLOS class 1'),
    'wrapped requirement sentence should be reconstructed and tagged from section heading',
  );
  assert.equal(
    extraction.requirements.some((r) => /must not operate unless$/i.test(r.exactWording)),
    false,
    'incomplete trailing fragment must be discarded',
  );
  assert.equal(extraction.approvals[0].revision, '3');
  assert.deepEqual(extraction.approvals[0].approvedAircraft, ['DJI Mavic 3 Enterprise multirotor']);

  // Empty decisions leave every item Not reviewed and unsaved (never silently saved)
  const emptyDecisions = emptyReocReviewDecisions();
  assert.ok(getUnreviewedReocItems(extraction, emptyDecisions).length > 0);
  const unsavedPartial = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index,
    extraction,
    decisions: emptyDecisions,
  });
  assert.equal(unsavedPartial.keyPeople.length, 0);
  assert.equal(unsavedPartial.contacts.length, 0);
  assert.equal(unsavedPartial.approvals.length, 0);
  assert.equal(unsavedPartial.requirements.length, 0);

  // Explicit skip of people/contacts while including approval saves only the included items
  const selectiveDecisions = {
    identity: 'skip',
    keyPeople: Object.fromEntries(extraction.keyPeople.map((p) => [p.id, 'skip'])),
    contacts: Object.fromEntries(extraction.contacts.map((c) => [c.id, 'skip'])),
    approvals: Object.fromEntries(extraction.approvals.map((a) => [a.id, 'include'])),
    requirements: Object.fromEntries(extraction.requirements.map((r) => [r.id, 'include'])),
    disagreements: Object.fromEntries(extraction.disagreements.map((d) => [d.id, 'skip'])),
    listedApprovals: Object.fromEntries(extraction.listedApprovalsInManual.map((op) => [op, 'skip'])),
  };
  const saved = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index,
    extraction,
    decisions: selectiveDecisions,
  });
  assert.equal(saved.keyPeople.length, 0);
  assert.equal(saved.contacts.length, 0);
  assert.equal(saved.approvals.length, 1);
  assert.equal(saved.approvals[0].confirmedByUser, false);
  assert.ok(saved.requirements.length >= 1);
});

test('Phase 1 document viewing: DOCX renders headings, lists, and tables locally and browser blob:/data: files skip native file reader', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Operating Limits</w:t></w:r></w:p>
        <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Maintain 30 m from uninvolved people</w:t></w:r></w:p>
        <w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Aircraft</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>Max Distance</w:t></w:r></w:p></w:tc>
          </w:tr>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Example Multirotor</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>500 m</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      </w:body>
    </w:document>`;
  const docxBytes = zipSync({ 'word/document.xml': strToU8(xml) });
  const base64Docx = Buffer.from(docxBytes).toString('base64');

  // Native DOCX view
  const nativeDocx = await loadLocalDocumentForViewing(
    { fileName: 'example-manual.docx', mimeType: DOCX_MIME_TYPE, localUri: 'file:///app/example-manual.docx' },
    {
      platformOs: 'ios',
      readNativeBase64: async () => base64Docx,
      readNativeText: async () => { throw new Error('Should not read DOCX as plain text'); },
    },
  );
  assert.equal(nativeDocx.kind, 'docx');
  assert.equal(nativeDocx.notice, DOCX_VIEWER_NOTICE);
  assert.ok(nativeDocx.blocks.some((b) => b.kind === 'heading' && b.text === 'Operating Limits'));
  assert.ok(nativeDocx.blocks.some((b) => b.kind === 'list-item' && /30 m/.test(b.text)));
  assert.ok(nativeDocx.blocks.some((b) => b.kind === 'table-row' && b.cells[0] === 'Example Multirotor' && b.cells[1] === '500 m'));

  // Browser blob: text view must never touch native reader
  let nativeCalled = false;
  const webText = await loadLocalDocumentForViewing(
    { fileName: 'notes.txt', mimeType: 'text/plain', localUri: 'blob:https://example.invalid/abc-123' },
    {
      platformOs: 'web',
      fetchImpl: async () => ({ ok: true, text: async () => '# Notes\n- Check battery\n' }),
      readNativeText: async () => { nativeCalled = true; return ''; },
    },
  );
  assert.equal(nativeCalled, false);
  assert.equal(webText.kind, 'text');
  assert.match(webText.text, /Check battery/);

  // Browser data: DOCX view must never touch native reader
  const webDocx = await loadLocalDocumentForViewing(
    { fileName: 'example-manual.docx', mimeType: DOCX_MIME_TYPE, localUri: `data:${DOCX_MIME_TYPE};base64,${base64Docx}` },
    {
      platformOs: 'web',
      fetchImpl: async () => ({
        ok: true,
        arrayBuffer: async () => docxBytes.buffer.slice(docxBytes.byteOffset, docxBytes.byteOffset + docxBytes.byteLength),
      }),
      readNativeBase64: async () => { nativeCalled = true; return ''; },
    },
  );
  assert.equal(nativeCalled, false);
  assert.equal(webDocx.kind, 'docx');
  assert.ok(webDocx.blocks.some((b) => b.kind === 'heading' && b.text === 'Operating Limits'));

  // Non-local remote URLs must be rejected
  await assert.rejects(
    () => loadLocalDocumentForViewing(
      { fileName: 'remote.txt', mimeType: 'text/plain', localUri: 'https://example.invalid/remote.txt' },
      { platformOs: 'web', fetchImpl: async () => ({ ok: true, text: async () => 'nope' }) },
    ),
    /local browser files/i,
  );
});

test('Phase 1b.1: key personnel tables parse single-spaced rows, 2-line wrapped Deputy labels, Chief RePL Instructor, and CEO with N/A date', () => {
  const index = makeIndex([
    {
      pageNumber: 5,
      method: 'embedded-text',
      text: [
        'KEY PERSONNEL',
        'Chief Remote Pilot Alex Example 0000001 03/06/2025',
        'Deputy Chief Remote',
        'Pilot',
        'Sam Sample 0000002 01/07/2025',
        'Chief RePL Instructor Taylor Sample 0000003 15/08/2025',
        'CEO Jordan Example 0000004 N/A',
        'Chief Remote Pilot The',
        'Chief Remote Pilot must ensure all crew hold current qualifications.',
        'PERSONNEL HEADING',
      ].join('\n'),
    },
  ]);

  const extraction = extractReocFromManual(index);
  assert.equal(extraction.keyPeople.length, 4);

  const crp = extraction.keyPeople.find((p) => p.position === 'Chief Remote Pilot');
  assert.ok(crp);
  assert.equal(crp.name, 'Alex Example');
  assert.equal(crp.arn, '0000001');
  assert.equal(crp.dateApproved, '03/06/2025');

  const dcrp = extraction.keyPeople.find((p) => p.position === 'Deputy Chief Remote Pilot');
  assert.ok(dcrp, 'Deputy Chief Remote Pilot must be filed under Deputy, never as Chief');
  assert.equal(dcrp.name, 'Sam Sample');
  assert.equal(dcrp.arn, '0000002');
  assert.equal(dcrp.dateApproved, '01/07/2025');
  assert.equal(
    extraction.keyPeople.filter((p) => p.position === 'Chief Remote Pilot').length,
    1,
    'Deputy must never be filed as Chief Remote Pilot',
  );

  const cri = extraction.keyPeople.find((p) => p.position === 'Chief RePL Instructor');
  assert.ok(cri);
  assert.equal(cri.name, 'Taylor Sample');
  assert.equal(cri.arn, '0000003');
  assert.equal(cri.dateApproved, '15/08/2025');

  const ceo = extraction.keyPeople.find((p) => p.position === 'Chief Executive Officer');
  assert.ok(ceo);
  assert.equal(ceo.name, 'Jordan Example');
  assert.equal(ceo.arn, '0000004');
  assert.equal(ceo.dateApproved, 'N/A');
});

test('Phase 1b.2: contacts restore role + name + phone rows while still rejecting risk matrices, dates, job numbers, and aircraft models', () => {
  const index = makeIndex([
    {
      pageNumber: 6,
      method: 'embedded-text',
      text: [
        'CONTACTS',
        'Safety Manager Sam Sample 0400 000 002',
        'Maintenance Controller Jordan Example 02 9000 0001',
        'Chief Remote Pilot Alex Example ARN 0000001 0400 000 001',
        'Likely   4   Rare   1   2023-08-15',
        'August 2023   Job 134567   DJI Matrice 30T',
        'DJI Matrice 30T   0400 000 009',
        'Rare   0400 000 008',
      ].join('\n'),
    },
  ]);

  const extraction = extractReocFromManual(index);
  assert.equal(extraction.contacts.length, 3);
  assert.ok(extraction.contacts.some((c) => /Safety Manager Sam Sample/.test(c.nameOrRole) && c.number === '0400 000 002'));
  assert.ok(extraction.contacts.some((c) => /Maintenance Controller Jordan Example/.test(c.nameOrRole) && c.number === '02 9000 0001'));
  assert.ok(extraction.contacts.some((c) => /Chief Remote Pilot Alex Example/.test(c.nameOrRole) && c.number === '0400 000 001'));
  assert.equal(extraction.contacts.some((c) => /Likely|Rare|August 2023|Job|Matrice/i.test(c.nameOrRole)), false);
});

test('Phase 1b.3: CASA Schedule 1 parses bare-numbered conditions with (a)/(b) sub-items across pages, ignores footers, and cleans holder', () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0555',
        'Revision Number: 2',
        'Holder means Example Rotor Services Pty Ltd, ARN 0000001.',
        'This instrument commences on 1 May 2026 and is repealed at the end of 30 April 2029.',
        'Schedule 1 — Conditions',
        '1 The operator must ensure that:',
        '(a) visual line of sight is maintained by a trained observer; and',
        'Page 1 of 2',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      method: 'embedded-text',
      text: [
        'CASA.EVLOS.0555 · Page 2 of 2',
        '(b) continuous radio communications are maintained throughout the flight.',
        '2 Operations must not exceed 120 m AGL unless approved in writing.',
        'Uncontrolled when printed',
      ].join('\n'),
    },
  ]);

  const approvals = extractCasaInstrument(index);
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].holder, 'Example Rotor Services Pty Ltd', 'must strip "means" and ARN from holder');
  assert.equal(approvals[0].arn, '0000001');
  assert.equal(approvals[0].conditions.length, 2);
  assert.match(approvals[0].conditions[0], /^1 The operator must ensure that:.*\(a\).*\(b\)/);
  assert.doesNotMatch(approvals[0].conditions[0], /Page 1 of 2|Page 2 of 2/i);
  assert.match(approvals[0].conditions[1], /^2 Operations must not exceed 120 m AGL/);
  assert.doesNotMatch(approvals[0].conditions[1], /Uncontrolled when printed/i);
});

test('Phase 1b.4: aircraft table with units in header parses Example Mini 500 120 as 500 m from pilot and 120 m height', () => {
  const index = makeIndex([
    {
      pageNumber: 12,
      method: 'embedded-text',
      text: [
        'OPERATING LIMITS',
        'Make and Model Horizontal (from Pilot) (m) Vertical (AGL) (m)',
        'Example Mini 500 120',
        'Example Heavy 1000 120',
      ].join('\n'),
    },
  ]);

  const result = extractProfileCandidatesFromManual(index);
  const vlos = result.drafts.find((d) => d.operationScope === 'VLOS');
  assert.ok(vlos);
  const mini = vlos.aircraftCandidates.find((a) => a.name === 'Example Mini');
  assert.ok(mini, 'Example Mini row must be extracted from the table');
  assert.equal(mini.distanceM, 500);
  assert.equal(mini.referenceFrame, 'from-pilot');
  assert.match(mini.distanceNote, /500 m from pilot/i);
  assert.notEqual(mini.distanceNote, 'Distance not found');
  assert.equal(vlos.limitSummaries.maxHeightM.suggestedValue, '120');
});

test('Phase 1b.5: requirements rebuild wrapped sentences, drop fragments, report total count > 120, and group by section', () => {
  const section1Lines = ['BEFORE FLIGHT'];
  for (let i = 1; i <= 50; i += 1) {
    section1Lines.push(`${i}. The remote pilot must inspect battery pack ${i} and confirm`);
    section1Lines.push(`voltage is within operator limits before launch.`);
  }
  const section2Lines = ['EVLOS OPERATIONS'];
  for (let i = 1; i <= 45; i += 1) {
    section2Lines.push(`${i}. The observer must maintain unobstructed view ${i} of the aircraft throughout the flight.`);
  }
  const section3Lines = ['EMERGENCY PROCEDURES'];
  for (let i = 1; i <= 40; i += 1) {
    section3Lines.push(`${i}. The crew must land immediately if control link ${i} is lost.`);
  }
  section3Lines.push('only when approved by the chief.');
  section3Lines.push('99. The crew must not operate unless');

  const index = makeIndex([
    { pageNumber: 1, method: 'embedded-text', text: section1Lines.join('\n') },
    { pageNumber: 2, method: 'embedded-text', text: section2Lines.join('\n') },
    { pageNumber: 3, method: 'embedded-text', text: section3Lines.join('\n') },
  ]);

  const extraction = extractReocFromManual(index);
  assert.equal(extraction.totalRequirementsFound, 135, 'must not silently stop at 120');
  assert.equal(extraction.requirements.length, 135);
  assert.equal(extraction.requirementsBySection.length, 3);
  assert.equal(extraction.requirementsBySection[0].section, 'BEFORE FLIGHT');
  assert.equal(extraction.requirementsBySection[0].count, 50);
  assert.equal(extraction.requirementsBySection[1].section, 'EVLOS OPERATIONS');
  assert.equal(extraction.requirementsBySection[1].count, 45);
  assert.equal(extraction.requirementsBySection[2].section, 'EMERGENCY PROCEDURES');
  assert.equal(extraction.requirementsBySection[2].count, 40);
  assert.ok(
    extraction.warnings.some((w) => /Found 135 requirements across 3 section/i.test(w)),
    'must report how many requirements were found across sections',
  );
  assert.equal(
    extraction.requirements.some((r) => /must not operate unless$/i.test(r.exactWording)),
    false,
    'incomplete fragment must be dropped',
  );
});

test('Phase 1b.6: partial review saves finished groups without blocking on requirements, supports Skip all in this section without Include all, and persists across restart', async () => {
  const index = makeIndex([
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'KEY PERSONNEL',
        'Chief Remote Pilot Alex Example 0000001 03/06/2025',
        'BEFORE FLIGHT',
        '1. The remote pilot must inspect the aircraft before every flight.',
        '2. The remote pilot must verify battery charge before launch.',
        'EMERGENCY PROCEDURES',
        '1. The crew must land immediately if the control link fails.',
      ].join('\n'),
    },
  ]);

  const extraction = extractReocFromManual(index);
  let decisions = emptyReocReviewDecisions();
  decisions = {
    ...decisions,
    keyPeople: { [extraction.keyPeople[0].id]: 'include' },
  };

  // Saving finished keyPeople group while requirements remain Not reviewed must succeed
  const partialRecord = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index,
    extraction,
    decisions,
  });
  assert.equal(partialRecord.keyPeople.length, 1);
  assert.equal(partialRecord.requirements.length, 0, 'Not reviewed requirements must remain unsaved');
  const progress = summarizeReocReviewProgress(extraction, decisions);
  assert.equal(progress.requirements.notReviewed, 3);

  // Skip all in BEFORE FLIGHT section only skips that section
  const beforeFlightIds = extraction.requirementsBySection
    .find((s) => s.section === 'BEFORE FLIGHT')
    .items.map((r) => r.id);
  decisions = skipAllInSection(decisions, 'requirements', beforeFlightIds);
  const afterSkip = summarizeReocReviewProgress(extraction, decisions);
  assert.equal(afterSkip.requirements.skipped, 2);
  assert.equal(afterSkip.requirements.notReviewed, 1);

  // Decisions persist across leaving screen / app restart (new store instance over same KV)
  const kv = new Map();
  const storage = {
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  };
  const draftStore1 = createReocReviewDraftStore(storage);
  await draftStore1.saveDraft(index.documentId, { reocLabel: 'Example Rotor Services', decisions });
  const draftStore2 = createReocReviewDraftStore(storage);
  const restored = await draftStore2.loadDraft(index.documentId);
  assert.ok(restored);
  assert.equal(restored.reocLabel, 'Example Rotor Services');
  assert.equal(restored.decisions.keyPeople[extraction.keyPeople[0].id], 'include');
  assert.equal(restored.decisions.requirements[beforeFlightIds[0]], 'skip');

  // UI has "Skip all in this section" and no "Include all" / "Accept all"
  const reviewUi = fs.readFileSync(path.join(root, 'components/ManualReocReview.tsx'), 'utf8');
  assert.match(reviewUi, /Skip all in this section/);
  assert.doesNotMatch(reviewUi, /Include all|Accept all/i);
});

test('Phase 1b.7: reconfirm approvals notice persists across app restart and unrelated saves until all affected approvals are dealt with', async () => {
  const kv = new Map();
  const storage = {
    async getItem(key) { return kv.has(key) ? kv.get(key) : null; },
    async setItem(key, value) { kv.set(key, value); },
  };

  const instIndex = makeIndex(
    [{
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'Instrument number CASA.EVLOS.0888',
        'Revision: 1',
        'Holder: Example Rotor Services Pty Ltd',
        'This instrument commences on 1 May 2026 and is repealed at the end of 30 April 2029.',
      ].join('\n'),
    }],
    { manualTitle: 'Legacy EVLOS Instrument', manualVersion: '1', effectiveDateNote: '1 May 2026' },
  );
  const instExt = extractReocFromManual(instIndex);
  const legacyRec = buildReocRecordFromExtraction({
    linkedReocLabel: 'Example Rotor Services',
    index: instIndex,
    extraction: instExt,
    decisions: includeAllDecisions(instExt),
  });
  legacyRec.approvals[0].confirmedByUser = true;
  legacyRec.operationStatuses['EVLOS class 1'] = 'Approval on file';
  kv.set(REOC_RECORDS_KEY, JSON.stringify({ version: 1, revision: 1, records: [legacyRec] }));

  // First load migrates v1 -> v2 and marks approval as needsReconfirmation
  const store1 = createReocStore(storage);
  await store1.ready;
  assert.equal(store1.get().reconfirmationRequired, true);
  assert.equal(store1.get().doc.records[0].approvals[0].needsReconfirmation, true);

  // App restart (brand new store instance) must KEEP reconfirmationRequired === true
  const store2 = createReocStore(storage);
  await store2.ready;
  assert.equal(store2.get().reconfirmationRequired, true, 'notice must survive app restart');

  // An unrelated save (relinking or saving another operator) must KEEP reconfirmationRequired === true
  const otherIndex = makeIndex(
    [{ pageNumber: 1, method: 'embedded-text', text: 'Chief Remote Pilot Alex Example 0000001 03/06/2025' }],
    { manualTitle: 'Other Manual', manualVersion: '1', effectiveDateNote: '1 June 2026' },
  );
  const otherExt = extractReocFromManual(otherIndex);
  await store2.saveRecord(
    buildReocRecordFromExtraction({
      linkedReocLabel: 'Other Operator',
      index: otherIndex,
      extraction: otherExt,
      decisions: includeAllDecisions(otherExt),
    }),
  );
  assert.equal(store2.get().reconfirmationRequired, true, 'notice must survive unrelated saves');

  // Dealing with the affected approval (confirming or explicitly keeping unconfirmed) clears the notice
  const targetRec = store2.get().doc.records.find((r) => r.linkedReocLabel === 'Example Rotor Services');
  await store2.confirmApproval(targetRec.id, targetRec.approvals[0].id, true);
  assert.equal(store2.get().reconfirmationRequired, false, 'notice clears once all affected approvals are dealt with');
  assert.equal(store2.get().doc.records[0].approvals[0].needsReconfirmation, false);
});

test('private PDF profile extraction skips cleanly when private fixtures are absent', (t) => {
  const privateDir = path.join(root, 'scripts/fixtures/private');
  if (!fs.existsSync(privateDir) || fs.readdirSync(privateDir).filter((f) => f.endsWith('.pdf')).length === 0) {
    t.skip('Private PDF fixtures are not present in artifacts/anc-uav/scripts/fixtures/private/');
    return;
  }
  assert.ok(true);
});
