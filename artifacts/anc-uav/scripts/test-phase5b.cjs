'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');

const root = path.resolve(__dirname, '..');

function compileTs(module, filename) {
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
}
require.extensions['.ts'] = compileTs;
require.extensions['.tsx'] = compileTs;

const originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === '@react-native-async-storage/async-storage') {
    return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  }
  if (name === 'expo-file-system/legacy') {
    return { documentDirectory: null, getInfoAsync: async () => ({ exists: false }), readAsStringAsync: async () => '', writeAsStringAsync: async () => {}, makeDirectoryAsync: async () => {}, deleteAsync: async () => {} };
  }
  if (name === 'react') return { useState: () => [null, () => {}], useEffect: () => {}, useSyncExternalStore: () => null };
  if (name === 'react-native') return { Platform: { OS: 'web' }, Share: {}, Pressable: () => null, Text: () => null, View: () => null, ScrollView: () => null };
  if (name === 'expo-router') return { useLocalSearchParams: () => ({}), router: { push: () => {}, navigate: () => {} } };
  if (name === '@expo/vector-icons' || name === 'expo-haptics' || name === 'react-native-safe-area-context' || name === 'react-native-reanimated' || name === 'react-native-gesture-handler' || name === 'expo' || name.startsWith('expo-')) {
    return { Feather: () => null, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  }
  if (name.startsWith('@/')) return originalLoad.call(this, path.join(root, name.slice(2)), ...args);
  return originalLoad.call(this, name, ...args);
};

const {
  extractProcedureSuggestions,
  extractFrequencySuggestions,
} = require('../lib/manual-suggestions.ts');
const {
  analyzeManualInParts,
  cleanManualTitle,
  cleanManualVersion,
  cleanSuggestedOperatorName,
  computeUnreadPageRanges,
  formatPageRanges,
  mergeExtractedPages,
  suggestNextPartRange,
} = require('../lib/manual-multipart.ts');
const {
  GUIDED_IMPORT_KEY,
  createGuidedImportStore,
  createInitialGuidedImportProgress,
  hasUnsavedReviewDecisions,
  parseGuidedImportProgress,
} = require('../lib/guided-import-store.ts');
const {
  FLIGHT_PROCEDURES_KEY,
  createFlightProcedureStore,
  resolveTrafficContent,
} = require('../lib/flight-procedures.ts');
const {
  AGENCY_FREQUENCY_TYPES,
  validateAgencyFrequencyDraft,
} = require('../lib/agency-frequencies.ts');
const {
  SETUP_PROFILE_DRAFT_KEY,
  createInitialSetupSession,
  createSetupProfileStore,
} = require('../lib/setup-profile-store.ts');

function createMemKv(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    async getItem(k) { return map.has(k) ? map.get(k) : null; },
    async setItem(k, v) { map.set(k, v); },
    async removeItem(k) { map.delete(k); },
  };
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// 1. Two manuals back to back without saving: nothing from first remains, no procedure confirmed, figures unset
test('1. Two manuals back to back without saving: nothing from manual 1 leaks into manual 2', async () => {
  const kv = createMemKv();
  const store = createGuidedImportStore(kv);
  await store.ready;

  // Manual 1 review state
  const m1Procs = extractProcedureSuggestions(
    [{ pageNumber: 10, method: 'embedded-text', text: '3.1 Loss of Link\n1. Hold hover.\n2. Return to home point immediately.' }],
    'First Example Manual',
    'doc-1',
  );
  assert.equal(m1Procs.length, 1);

  const m1State = {
    ...createInitialGuidedImportProgress(),
    step: 5,
    rightsConfirmed: true,
    documentId: 'doc-1',
    fileName: 'manual-one.docx',
    operatorName: 'Example Alpha Aviation',
    manualTitle: 'First Example Manual',
    manualVersion: '1.0',
    ownership: 'own_operator',
    figureDecisions: {
      maxHeightM: { mode: 'use', value: '120' },
      peopleM: { mode: 'use', value: '30' },
      verticalFt: { mode: 'use', value: '500' },
      horizontalM: { mode: 'use', value: '1500' },
    },
    confirmedProcedures: {
      [m1Procs[0].id]: { confirmed: true, operationTypes: ['VLOS'] },
    },
  };
  await store.save(m1State);
  assert.equal(hasUnsavedReviewDecisions(m1State), true);

  // Switch to Manual 2 without saving Manual 1 -> starts fresh from createInitialGuidedImportProgress(), keeping ONLY rightsConfirmed
  const m2State = {
    ...createInitialGuidedImportProgress(),
    step: 2,
    rightsConfirmed: m1State.rightsConfirmed,
    rightsNote: m1State.rightsNote,
    documentId: 'doc-2',
    fileName: 'manual-two.docx',
  };
  await store.save(m2State);
  const loaded = store.get().progress;
  assert.equal(loaded.rightsConfirmed, true);
  assert.equal(loaded.operatorName, '');
  assert.equal(loaded.manualTitle, '');
  assert.equal(loaded.manualVersion, '');
  assert.equal(loaded.ownership, null);
  assert.equal(loaded.figureDecisions.maxHeightM, undefined);
  assert.equal(loaded.figureDecisions.peopleM, undefined);
  assert.deepEqual(loaded.confirmedProcedures, {});

  // Verify import-manual.tsx asks before clearing unsaved decisions & clears local state + operationScope change clears figures
  const importSrc = fs.readFileSync(path.join(root, 'app/import-manual.tsx'), 'utf8');
  assert.match(importSrc, /Start again with a new manual\? Your unsaved choices for/);
  assert.match(importSrc, /clearLocalComponentState\(\)/);
  assert.match(importSrc, /changeOperationScope/);
});

// 2. Same position, different wording: no decision carries over (procedures, frequencies, aircraft)
test('2. Same position, different wording: content-based IDs change so no decision carries over', () => {
  const procA = extractProcedureSuggestions(
    [{ pageNumber: 12, method: 'embedded-text', text: '4.1 Loss of Link\n1. Wait 10 seconds.\n2. Trigger Return to Home.' }],
    'Manual',
    'doc-A',
  );
  const procB = extractProcedureSuggestions(
    [{ pageNumber: 12, method: 'embedded-text', text: '4.1 Loss of Link\n1. Wait 30 seconds.\n2. Land immediately at current position.' }],
    'Manual',
    'doc-A',
  );
  assert.equal(procA.length, 1);
  assert.equal(procB.length, 1);
  assert.ok(!procA[0].id.startsWith('sug-proc-'), 'ID must not be positional');
  assert.notEqual(procA[0].id, procB[0].id, 'Different wording at same position must get a different ID');

  const freqA = extractFrequencySuggestions(
    [{ pageNumber: 8, method: 'embedded-text', text: 'Agency CTAF: 126.7 MHz for local traffic' }],
    'Manual',
    'doc-A',
  );
  const freqB = extractFrequencySuggestions(
    [{ pageNumber: 8, method: 'embedded-text', text: 'Agency CTAF: 127.85 MHz for local traffic' }],
    'Manual',
    'doc-A',
  );
  assert.equal(freqA.length, 1);
  assert.equal(freqB.length, 1);
  assert.ok(!freqA[0].id.startsWith('sug-freq-'), 'Frequency ID must not be positional');
  assert.notEqual(freqA[0].id, freqB[0].id, 'Different frequency wording at same position must get a different ID');
});

// 3. Four-step procedure with title-case steps, "If not responsive continue to;" lines and capitalised warnings copied whole
test('3. Four-step procedure with title-case steps, continue-to lines, and capitalised warnings is copied whole', () => {
  const pageText = [
    '3.10.5 Loss of Control Link',
    '1. Check Controller Battery and Antenna Orientation; if not responsive continue to;',
    '2. Attempt Manual Mode Override and Wait Five Seconds; if not responsive continue to;',
    '3. Move the aircraft back to VLOS and Land Immediately',
    'WARNING: DO NOT SWITCH OFF THE REMOTE CONTROLLER WHILE LINK IS RECOVERING',
    'NOTE: MAINTAIN VISUAL CONTACT WITH THE AIRCRAFT AT ALL TIMES',
    '4. Notify the Chief Remote Pilot and Record the Incident in the Flight Log.',
    '3.10.6 Battery Fire Response',
    '1. Disconnect battery if safe to do so.',
  ].join('\n');

  const procs = extractProcedureSuggestions(
    [{ pageNumber: 22, method: 'embedded-text', text: pageText }],
    'Example Operations Manual',
    'doc-3',
  );
  assert.equal(procs.length, 1);
  const p = procs[0];
  assert.equal(p.situation, 'fly_away_lost_link');
  assert.match(p.exactWording, /1\. Check Controller Battery/);
  assert.match(p.exactWording, /2\. Attempt Manual Mode Override/);
  assert.match(p.exactWording, /3\. Move the aircraft back to VLOS and Land Immediately/);
  assert.match(p.exactWording, /WARNING: DO NOT SWITCH OFF THE REMOTE CONTROLLER/);
  assert.match(p.exactWording, /NOTE: MAINTAIN VISUAL CONTACT/);
  assert.match(p.exactWording, /4\. Notify the Chief Remote Pilot/);
  assert.ok(!p.exactWording.includes('Battery Fire Response'), 'Next numbered sibling section 3.10.6 must end the procedure');
  assert.equal(p.mayBeIncomplete, false);
  // Full source text must not be truncated
  assert.ok(p.sourcePageText.includes('Battery Fire Response'));

  // Cut-off procedure ending on "continue to;" must be flagged incomplete
  const cutOff = extractProcedureSuggestions(
    [{ pageNumber: 23, method: 'embedded-text', text: '3.10.5 Loss of Link\n1. Check link status and continue to;' }],
    'Example Operations Manual',
    'doc-3',
  );
  assert.equal(cutOff.length, 1);
  assert.equal(cutOff[0].mayBeIncomplete, true);
  assert.match(cutOff[0].incompleteReason, /Check: may be incomplete/);
});

// 4. Procedure across a page break with running header and dated footer is whole and in order, without header/footer text
test('4. Procedure across page break strips repeated running headers and dated footers and stays whole', () => {
  const pages = [
    {
      pageNumber: 13,
      method: 'embedded-text',
      text: [
        'EXAMPLE AVIATION OPERATIONS MANUAL',
        '1. Introduction',
        'General overview of operations.',
        'Date: 1 Jan 26 Revision 2.0 Page 13 of 90',
      ].join('\n'),
    },
    {
      pageNumber: 14,
      method: 'embedded-text',
      text: [
        'EXAMPLE AVIATION OPERATIONS MANUAL',
        '4.2 Crewed Aircraft Nearby',
        '1. Descend immediately below 30 metres AGL.',
        '2. Move laterally away from the approaching flight path.',
        'Date: 1 Jan 26 Revision 2.0 Page 14 of 90',
      ].join('\n'),
    },
    {
      pageNumber: 15,
      method: 'embedded-text',
      text: [
        'EXAMPLE AVIATION OPERATIONS MANUAL',
        '3. Land as soon as safe and hold on the ground until clear.',
        '4. Log the sighting before resuming flight.',
        '4.3 Post-Flight Inspection',
        'Check propellers and airframe.',
        'Date: 1 Jan 26 Revision 2.0 Page 15 of 90',
      ].join('\n'),
    },
  ];

  const procs = extractProcedureSuggestions(pages, 'Example Aviation Operations Manual', 'doc-4');
  assert.equal(procs.length, 1);
  const p = procs[0];
  assert.equal(p.pageStart, 14);
  assert.equal(p.pageEnd, 15);
  assert.equal(p.pageRangeLabel, '14–15');
  assert.match(p.exactWording, /1\. Descend immediately[\s\S]*2\. Move laterally[\s\S]*3\. Land as soon as safe[\s\S]*4\. Log the sighting/);
  assert.ok(!p.exactWording.includes('EXAMPLE AVIATION OPERATIONS MANUAL'), 'Running header must be stripped');
  assert.ok(!p.exactWording.includes('Page 14 of 90'), 'Dated footer must be stripped');
  assert.ok(!p.exactWording.includes('Post-Flight Inspection'), 'Following section must end procedure');
  // Full source text spans both page 14 and page 15
  assert.match(p.sourcePageText, /--- Page 14 ---/);
  assert.match(p.sourcePageText, /--- Page 15 ---/);
});

// 5. Stray "VLOS, EVLOS, or BVLOS" line many pages earlier does not set a type; chapter header does and expires
test('5. Stray multi-type line does not set operationType; chapter header sets it with reason and expires', () => {
  const pages = [
    {
      pageNumber: 27,
      method: 'embedded-text',
      text: [
        '2.1 Flight Planning Checklist',
        '8. Whether the operation is VLOS, EVLOS, or BVLOS.',
        'Confirm weather and airspace.',
      ].join('\n'),
    },
    {
      pageNumber: 34,
      method: 'embedded-text',
      text: [
        '4.1 Crewed Aircraft Nearby',
        '1. Return the aircraft to VLOS and descend clear of traffic.',
        '2. Land immediately.',
      ].join('\n'),
    },
    {
      pageNumber: 40,
      method: 'embedded-text',
      text: [
        'G - EVLOS OPERATIONS',
        '7.1 Loss of Communications',
        '1. Observer calls pilot on backup handheld radio.',
        '2. Return aircraft to home point.',
      ].join('\n'),
    },
    {
      pageNumber: 45,
      method: 'embedded-text',
      text: [
        'H - GENERAL EMERGENCIES',
        '8.1 Loss of Link',
        '1. Monitor automatic return to home.',
        '2. Clear landing zone.',
      ].join('\n'),
    },
  ];

  const procs = extractProcedureSuggestions(pages, 'Example Manual', 'doc-5');
  assert.equal(procs.length, 3);

  // p. 34: must NOT inherit BVLOS from p. 27, and must NOT infer VLOS from body text "Return the aircraft to VLOS"
  const p34 = procs.find((p) => p.pageStart === 34);
  assert.equal(p34.operationType, null);

  // p. 40: inherits EVLOS from chapter banner G - EVLOS OPERATIONS with explicit reason
  const p40 = procs.find((p) => p.pageStart === 40);
  assert.equal(p40.operationType, 'EVLOS');
  assert.match(p40.operationTypeReason, /G - EVLOS OPERATIONS/);

  // p. 45: chapter banner H - GENERAL EMERGENCIES expired EVLOS -> must be null
  const p45 = procs.find((p) => p.pageStart === 45);
  assert.equal(p45.operationType, null);
});

// 6. Procedure assigned to VLOS and EVLOS appears on both and not on BVLOS; heading kept separate on Traffic
test('6. Multi-operation procedure (VLOS + EVLOS) appears on both, not BVLOS, with separate heading on Traffic', async () => {
  const kv = createMemKv();
  const store = createFlightProcedureStore(kv);
  await store.ready;

  const added = await store.add({
    profileId: 'p1',
    versionId: 'v1',
    situation: 'crewed_aircraft_nearby',
    operationType: 'VLOS',
    operationTypes: ['VLOS', 'EVLOS'],
    heading: '4.2 Helicopter Entering Operational Area',
    exactWording: '1. Descend below 30 m AGL.\n2. Land immediately.',
    document: 'Example Manual',
    version: '2.0',
    page: 'section: 4.2 Helicopter Entering Operational Area',
    dateConfirmed: '2026-06-01',
    confirmed: true,
  });
  assert.equal(added.ok, true);

  const activeVlos = { profile: { id: 'p1', reoc: 'Example Ops', name: 'Ops' }, version: { id: 'v1', label: '2.0', operationType: 'VLOS' } };
  const activeEvlos = { profile: { id: 'p1', reoc: 'Example Ops', name: 'Ops' }, version: { id: 'v1', label: '2.0', operationType: 'EVLOS' } };
  const activeBvlos = { profile: { id: 'p1', reoc: 'Example Ops', name: 'Ops' }, version: { id: 'v1', label: '2.0', operationType: 'BVLOS' } };

  const resVlos = resolveTrafficContent({ source: 'reoc', activeProfile: activeVlos, entries: store.get().entries });
  const resEvlos = resolveTrafficContent({ source: 'reoc', activeProfile: activeEvlos, entries: store.get().entries });
  const resBvlos = resolveTrafficContent({ source: 'reoc', activeProfile: activeBvlos, entries: store.get().entries });

  assert.equal(resVlos.notRecordedFromManual, false);
  assert.equal(resVlos.procedureTitle, '4.2 Helicopter Entering Operational Area');
  assert.equal(resVlos.actionText, '1. Descend below 30 m AGL.\n2. Land immediately.');
  assert.ok(!resVlos.sourceLine.includes('p. Text'), 'Word/text section label must not show p. Text');
  assert.match(resVlos.sourceLine, /section: 4\.2 Helicopter Entering Operational Area/);

  assert.equal(resEvlos.notRecordedFromManual, false);
  assert.equal(resEvlos.procedureTitle, '4.2 Helicopter Entering Operational Area');

  assert.equal(resBvlos.notRecordedFromManual, true);
});

// 7. 443-page document in three parts: pages 5, 250, 440 found with real page numbers; 200-201 procedure whole; unread range reported
test('7. 443-page document in three parts merges real page numbers, keeps 200-201 procedure whole, reports unread range', () => {
  const part1 = Array.from({ length: 200 }, (_, i) => {
    const p = i + 1;
    if (p === 5) {
      return { pageNumber: p, method: 'embedded-text', text: 'Operations Limits\nMaximum operating height is 120 m AGL.\nAgency FCTAF: 126.7 MHz' };
    }
    if (p === 200) {
      return { pageNumber: p, method: 'embedded-text', text: '9.1 Loss of Control Link\n1. Maintain controller power and verify telemetry.\n2. Wait 10 seconds for auto RTH.' };
    }
    return { pageNumber: p, method: 'embedded-text', text: `Page ${p} routine operational text.` };
  });

  // Check unread range after part 1 only
  const unreadAfterPart1 = computeUnreadPageRanges(443, part1);
  assert.deepEqual(unreadAfterPart1, [{ startPage: 201, endPage: 443 }]);
  assert.equal(formatPageRanges(unreadAfterPart1), '201–443');
  assert.deepEqual(suggestNextPartRange(443, part1, 200), { startPage: 201, endPage: 400 });

  const part2 = Array.from({ length: 200 }, (_, i) => {
    const p = 201 + i;
    if (p === 201) {
      return { pageNumber: p, method: 'embedded-text', text: '3. Clear the landing pad and monitor descent.\n4. Log the link loss event.\n9.2 Normal Shutdown\nPower down aircraft.' };
    }
    if (p === 250) {
      return { pageNumber: p, method: 'embedded-text', text: 'Communications\nAir to Air: 123.45 MHz for coordination' };
    }
    return { pageNumber: p, method: 'embedded-text', text: `Page ${p} routine operational text.` };
  });

  const part3 = Array.from({ length: 43 }, (_, i) => {
    const p = 401 + i;
    if (p === 440) {
      return { pageNumber: p, method: 'embedded-text', text: 'Appendix Comms\nCompany frequency: 129.15 MHz for dispatch' };
    }
    return { pageNumber: p, method: 'embedded-text', text: `Page ${p} appendix text.` };
  });

  // Merge with overlapping page 200 to verify deduplication & sorting
  const merged = mergeExtractedPages(mergeExtractedPages(part1, [part1[199], ...part2]), part3);
  assert.equal(merged.length, 443);
  assert.equal(merged[0].pageNumber, 1);
  assert.equal(merged[442].pageNumber, 443);
  assert.deepEqual(computeUnreadPageRanges(443, merged), []);

  const result = analyzeManualInParts({
    documentId: 'doc-443',
    fileName: 'big-manual.pdf',
    mimeType: 'application/pdf',
    extractionMethod: 'pdf',
    metadata: {
      operatorName: 'Example Big Aviation',
      reocLabel: '',
      sourceIssuer: 'Example Big Aviation',
      manualTitle: 'Big Manual',
      manualVersion: '1.0',
      country: 'Australia',
      region: 'National',
      effectiveDateNote: '',
      rightsConfirmed: true,
      rightsNote: 'Test copy',
    },
    pages: merged,
    totalPdfPages: 443,
  });

  assert.equal(result.partCount, 3);
  // Frequencies from p. 5, p. 250, and p. 440 all found with REAL page numbers
  const freqPages = new Set(result.freqSuggestions.map((f) => f.pageNumber));
  assert.ok(freqPages.has(5), 'Expected frequency from page 5');
  assert.ok(freqPages.has(250), 'Expected frequency from page 250');
  assert.ok(freqPages.has(440), 'Expected frequency from page 440');

  // Procedure crossing page 200–201 stays whole!
  const crossProc = result.procSuggestions.find((p) => p.pageStart === 200 && p.pageEnd === 201);
  assert.ok(crossProc, 'Procedure crossing pages 200-201 must stay whole');
  assert.match(crossProc.exactWording, /1\. Maintain controller power[\s\S]*4\. Log the link loss event/);
});

// 8. Invalid frequency rejected at entry; every type available; setup persistence & failed saves named
test('8. Invalid frequency rejected immediately; all 8 types available; setup draft persists & clears', async () => {
  const bad = validateAgencyFrequencyDraft({
    name: 'Test Freq',
    type: 'fctaf',
    value: 'banana',
    areaOrScope: '',
    whenToUse: '',
    sourceKind: 'user',
    sourceLabel: '',
    sourcePage: '',
    dateChecked: '2026-06-01',
    operatorScope: 'Example Ops',
  });
  assert.equal(bad.ok, false);

  assert.equal(AGENCY_FREQUENCY_TYPES.length, 8);
  const setupSrc = fs.readFileSync(path.join(root, 'app/setup-profile.tsx'), 'utf8');
  assert.match(setupSrc, /useState<AgencyFrequencyType \| null>\(null\)/, 'FCTAF must not be preselected');
  assert.match(setupSrc, /AGENCY_FREQUENCY_TYPES\.map/, 'All 8 agency frequency types must be rendered');
  assert.match(setupSrc, /validateAgencyFrequencyDraft/, 'Setup must validate frequencies immediately');
  assert.match(setupSrc, /Items that failed to save/, 'Setup must report failed saves by name and reason');

  // Persistence survives restart & clears
  const kv = createMemKv();
  const s1 = createSetupProfileStore(kv);
  await s1.ready;
  await s1.save({
    ...createInitialSetupSession(),
    step: 4,
    draft: { ...createInitialSetupSession().draft, reoc: 'Example Persist Ops', maxHeightM: '100' },
  });

  const s2 = createSetupProfileStore(kv);
  await s2.ready;
  assert.equal(s2.get().session.step, 4);
  assert.equal(s2.get().session.draft.reoc, 'Example Persist Ops');
  await s2.clear();
  assert.equal(s2.get().session, null);
});

// 9. "Loss of link" found; crewed-aircraft headings found; helicopter comms loss NOT classed as link loss
test('9. Loss of link / C2 / data link found; helicopter comms loss kept separate from link loss', () => {
  const pages = [
    {
      pageNumber: 1,
      method: 'embedded-text',
      text: [
        'LOSS OF LINK',
        '1. Hold controller steady and monitor auto return to home.',
        'LINK LOSS',
        '1. Verify telemetry and clear the landing zone.',
        'LOSS OF DATA LINK',
        '1. Wait five seconds before initiating failsafe landing.',
        'LOSS OF CONTROL LINK',
        '1. Check antenna orientation and trigger RTH.',
        'LOSS OF C2',
        '1. Activate contingency landing site procedure.',
        'Loss of comms with helicopter',
        '1. Cease operations near the helicopter sector until voice contact resumes.',
        'Helicopter entering operational area',
        '1. Descend immediately below tree height and land.',
        'Deconfliction with crewed aircraft',
        '1. Give way immediately and remain clear of flight path.',
      ].join('\n'),
    },
  ];

  const procs = extractProcedureSuggestions(pages, 'Example Manual', 'doc-9');
  const byHeading = new Map(procs.map((p) => [p.heading, p.situation]));
  assert.equal(byHeading.get('LOSS OF LINK'), 'fly_away_lost_link');
  assert.equal(byHeading.get('LINK LOSS'), 'fly_away_lost_link');
  assert.equal(byHeading.get('LOSS OF DATA LINK'), 'fly_away_lost_link');
  assert.equal(byHeading.get('LOSS OF CONTROL LINK'), 'fly_away_lost_link');
  assert.equal(byHeading.get('LOSS OF C2'), 'fly_away_lost_link');
  assert.equal(byHeading.get('Loss of comms with helicopter'), 'loss_of_comms');
  assert.equal(byHeading.get('Helicopter entering operational area'), 'crewed_aircraft_nearby');
  assert.equal(byHeading.get('Deconfliction with crewed aircraft'), 'crewed_aircraft_nearby');
});

// 10. Old saved data and old import progress load safely (positional IDs dropped; title/version/operator cleaned)
test('10. Old saved procedure data and old import progress with positional IDs load safely', async () => {
  // Old saved flight procedure (no operationTypes, no heading)
  const legacyProcJson = JSON.stringify({
    version: 1,
    entries: [{
      id: 'legacy-1',
      profileId: 'p1',
      versionId: 'v1',
      situation: 'crewed_aircraft_nearby',
      operationType: 'VLOS',
      exactWording: 'Descend and land immediately.',
      document: 'Legacy Manual',
      version: '1.0',
      page: '12',
      dateConfirmed: '2026-01-01',
      confirmed: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }],
  });
  const procStore = createFlightProcedureStore(createMemKv({ [FLIGHT_PROCEDURES_KEY]: legacyProcJson }));
  await procStore.ready;
  assert.equal(procStore.get().readBlocked, false);
  assert.equal(procStore.get().entries.length, 1);

  // Old guided import progress with legacy positional IDs sug-proc-1 & sug-freq-1 -> must drop them
  const legacyImportJson = JSON.stringify({
    version: 1,
    step: 5,
    documentId: 'old-doc',
    fileName: 'old.docx',
    acceptedFrequencyIds: ['sug-freq-1', 'freq-abc-123'],
    confirmedProcedures: {
      'sug-proc-1': { confirmed: true, operationType: 'VLOS' },
      'proc-xyz-789': { confirmed: true, operationType: 'EVLOS' },
    },
  });
  const parsed = parseGuidedImportProgress(legacyImportJson);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.progress.acceptedFrequencyIds, ['freq-abc-123']);
  assert.deepEqual(Object.keys(parsed.progress.confirmedProcedures), ['proc-xyz-789']);

  // B9 & B10 cleaners
  assert.equal(cleanManualTitle('## RPAS Operations Manual'), 'RPAS Operations Manual');
  assert.equal(cleanManualVersion('Version 1.0'), '1.0');
  assert.equal(cleanManualVersion('Rev. 2.3'), '2.3');
  assert.equal(cleanManualVersion('v4.1'), '4.1');
  assert.equal(cleanSuggestedOperatorName('Operator'), '');
  assert.equal(cleanSuggestedOperatorName('Operator not yet confirmed'), '');
  assert.equal(cleanSuggestedOperatorName('Example Aviation Pty Ltd'), 'Example Aviation Pty Ltd');
});

(async () => {
  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`PASS: ${t.name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${t.name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log(`\nPhase 5B tests: ${passed}/${tests.length} passed.`);
})();
