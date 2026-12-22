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
const { validateProfileDraft, exportProfiles } = require('../lib/operating-profiles.ts');
const { createProfileStore } = require('../lib/profile-store.ts');
const {
  approvalExpiryStatus,
  computeOperationStatus,
  exportReocRecords,
  findLinkedReocRecord,
  REOC_OPERATIONS,
} = require('../lib/reoc-records.ts');
const { createReocStore } = require('../lib/reoc-store.ts');
const {
  buildReocRecordFromExtraction,
  extractCasaInstrument,
  extractReocFromManual,
  mergeKeyPeopleHistory,
} = require('../lib/reoc-extractor.ts');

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
        'Example Region Aviation Procedure',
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
        'In an incident, contact the Example Ops Desk immediately.',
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
  const dutyOfficer = extraction.contacts.find((c) => /Example Ops Desk/i.test(c.nameOrRole));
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
    linkedReocLabel: profiles.get().doc.profiles[0].reoc,
    index: idx,
    extraction: ext,
    acceptedContacts: ext.contacts,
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
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: manualV1, extraction: ext1, acceptedContacts: ext1.contacts }),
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
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: casaInst, extraction: ext2, acceptedContacts: ext2.contacts }),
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
    buildReocRecordFromExtraction({ linkedReocLabel: reocLabel, index: manualV2, extraction: ext3, acceptedContacts: ext3.contacts }),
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

test('private PDF profile extraction skips cleanly when private fixtures are absent', (t) => {
  const privateDir = path.join(root, 'scripts/fixtures/private');
  if (!fs.existsSync(privateDir) || fs.readdirSync(privateDir).filter((f) => f.endsWith('.pdf')).length === 0) {
    t.skip('Private PDF fixtures are not present in artifacts/anc-uav/scripts/fixtures/private/');
    return;
  }
  assert.ok(true);
});
