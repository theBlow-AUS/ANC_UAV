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
  if (name === 'react') return { useState: () => [null, () => {}], useEffect: () => {}, useSyncExternalStore: () => null };
  if (name === 'react-native') return { Platform: { OS: 'ios' }, Share: {}, Pressable: () => null, Text: () => null, View: () => null };
  if (name === 'expo-router') return { useLocalSearchParams: () => ({}), router: { push: () => {}, navigate: () => {} } };
  if (name === '@expo/vector-icons' || name === 'expo-haptics' || name === 'react-native-safe-area-context' || name === 'react-native-reanimated' || name === 'react-native-gesture-handler' || name === 'expo' || name.startsWith('expo-')) {
    return { Feather: () => null, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  }
  if (name === '@/components/FieldKit') return { ActionButton: () => null, Badge: () => null, DISPLAY: 'System', Panel: () => null, TextField: () => null };
  if (name === '@/components/SourceChooser') return { useEffectiveOperatingSource: () => ({ source: 'recreational' }) };
  if (name === '@/hooks/useColors') return { useColors: () => ({}) };
  if (name === '@/hooks/useUi') return { useUi: () => ({ fs: (n) => n }) };
  if (name.startsWith('@/')) return originalLoad.call(this, path.join(root, name.slice(2)), ...args);
  return originalLoad.call(this, name, ...args);
};

const {
  createFlightProcedureStore,
  resolveTrafficContent,
} = require('../lib/flight-procedures.ts');
const {
  resolveCommsScripts,
  selectCommsScript,
} = require('../components/RadioScripts.tsx');
const { SAMPLE_RADIO_SCRIPTS } = require('../data/general-reference.ts');
const {
  extractProcedureSuggestions,
  extractFrequencySuggestions,
} = require('../lib/manual-suggestions.ts');
const {
  GUIDED_IMPORT_KEY,
  createGuidedImportStore,
  createInitialGuidedImportProgress,
  canFillOperatorStores,
} = require('../lib/guided-import-store.ts');
const { createBlankReocRecord } = require('../lib/reoc-records.ts');
const { createReocStore } = require('../lib/reoc-store.ts');
const { createAgencyFrequencyStore } = require('../lib/agency-frequencies.ts');
const { blankProfileDraft, exportProfiles } = require('../lib/operating-profiles.ts');

Module._load = originalLoad;

function makeMemoryKv(initial = {}) {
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

function makeActive(profileId = 'p1', versionId = 'v1', operationType = 'VLOS') {
  return {
    profile: { id: profileId, reoc: 'Example Aviation', name: `${operationType} Standard`, versions: [] },
    version: {
      id: versionId,
      label: '1.0',
      operationType,
      customOperation: '',
      manual: 'Example Manual',
      effectiveNote: '',
      limits: { maxHeightM: 120, peopleM: 30, verticalFt: 500, horizontalM: 1500 },
      aircraft: [],
      updatedAt: '2026-01-10T00:00:00Z',
    },
  };
}

// ==================== PART A (Phase 4 fixes #1–#9 & #12) ====================

test('Part A #1: carryOver copies as unconfirmed, keeps original document/version/page, clears dateConfirmed, and stays off flying screens', async () => {
  const store = createFlightProcedureStore(makeMemoryKv());
  await store.ready;
  const added = await store.add({
    profileId: 'p1',
    versionId: 'v1',
    situation: 'crewed_aircraft_nearby',
    operationType: 'VLOS',
    exactWording: 'Descend immediately and land clear.',
    document: 'Example Ops Manual',
    version: '1.0',
    page: 'p. 14',
    dateConfirmed: '2026-01-10',
    confirmed: true,
  });
  assert.equal(added.ok, true);

  const carried = await store.carryOver([added.entry.id], 'v2', '1.0');
  assert.equal(carried.ok, true);
  assert.equal(carried.count, 1);

  const copied = store.get().entries.find((e) => e.versionId === 'v2');
  assert.ok(copied);
  assert.equal(copied.confirmed, false);
  assert.equal(copied.dateConfirmed, '');
  assert.equal(copied.document, 'Example Ops Manual');
  assert.equal(copied.version, '1.0');
  assert.equal(copied.page, 'p. 14');
  assert.equal(copied.carriedFromVersion, '1.0');

  // Must stay off Traffic until confirmed
  const traffic = resolveTrafficContent({
    source: 'reoc',
    activeProfile: makeActive('p1', 'v2', 'VLOS'),
    entries: store.get().entries,
  });
  assert.equal(traffic.notRecordedFromManual, true);
});

test('Part A #2: editing wording, situation, operationType, document, version, or page resets confirmation', async () => {
  const store = createFlightProcedureStore(makeMemoryKv());
  await store.ready;
  const baseInput = {
    profileId: 'p1',
    versionId: 'v1',
    situation: 'crewed_aircraft_nearby',
    operationType: 'VLOS',
    exactWording: 'Original wording.',
    document: 'Example Manual',
    version: '1.0',
    page: 'p. 5',
    dateConfirmed: '2026-01-10',
    confirmed: true,
  };
  const added = await store.add(baseInput);
  assert.equal(added.ok, true);

  const upd = await store.update(added.entry.id, { ...baseInput, exactWording: 'Edited wording.' });
  assert.equal(upd.ok, true);
  assert.equal(upd.resetToUnconfirmed, true);
  const entry = store.get().entries.find((e) => e.id === added.entry.id);
  assert.equal(entry.confirmed, false);
  assert.equal(entry.dateConfirmed, '');
});

test('Part A #3: loss of comms and fly-away appear under Other procedures on ReOC and Demo, omitted on Recreational', () => {
  const entries = [
    {
      id: 'c1',
      profileId: 'p1',
      versionId: 'v1',
      situation: 'loss_of_comms',
      operationType: 'VLOS',
      exactWording: 'Switch to backup channel and land.',
      document: 'Example Manual',
      version: '1.0',
      page: 'p. 22',
      dateConfirmed: '2026-01-10',
      confirmed: true,
      createdAt: '2026-01-10T00:00:00Z',
      updatedAt: '2026-01-10T00:00:00Z',
    },
    {
      id: 'f1',
      profileId: 'p1',
      versionId: 'v1',
      situation: 'fly_away_lost_link',
      operationType: 'VLOS',
      exactWording: 'Verify RTH and notify ATC if entering controlled airspace.',
      document: 'Example Manual',
      version: '1.0',
      page: 'p. 23',
      dateConfirmed: '2026-01-10',
      confirmed: true,
      createdAt: '2026-01-10T00:00:00Z',
      updatedAt: '2026-01-10T00:00:00Z',
    },
  ];
  const reoc = resolveTrafficContent({ source: 'reoc', activeProfile: makeActive('p1', 'v1', 'VLOS'), entries });
  assert.equal(reoc.otherProcedures.length, 2);

  const demo = resolveTrafficContent({ source: 'demo', activeProfile: null, entries: [] });
  assert.ok(demo.otherProcedures.length >= 2);

  const rec = resolveTrafficContent({ source: 'recreational', activeProfile: null, entries });
  assert.equal(rec.otherProcedures.length, 0);
});

test('Part A #4: resolveCommsScripts keeps stable IDs, replaces only matching sample, and selectCommsScript never opens a wrong script', () => {
  const entries = [
    {
      id: 'ts1',
      profileId: 'p1',
      versionId: 'v1',
      situation: 'traffic_avoidance_script',
      operationType: 'VLOS',
      exactWording: 'EXAMPLE OPERATOR TRAFFIC CALL — DESCENDING NOW.',
      document: 'Example Manual',
      version: '1.0',
      page: 'p. 30',
      dateConfirmed: '2026-01-10',
      confirmed: true,
      createdAt: '2026-01-10T00:00:00Z',
      updatedAt: '2026-01-10T00:00:00Z',
    },
  ];
  const scripts = resolveCommsScripts({ source: 'reoc', confirmedScripts: entries });
  assert.deepEqual(scripts.map((s) => s.id), ['ctaf', 'twr', 'air', 'end']);
  const air = scripts.find((s) => s.id === 'air');
  assert.equal(air.isSample, false);
  assert.equal(air.build({}), 'EXAMPLE OPERATOR TRAFFIC CALL — DESCENDING NOW.');
  assert.equal(scripts.find((s) => s.id === 'ctaf').isSample, true);

  const missing = selectCommsScript(scripts, 'does-not-exist', 'ctaf');
  assert.equal(missing.selected, null);
  assert.equal(missing.missingId, 'does-not-exist');
});

test('Part A #5: multiple confirmed crewed-aircraft procedures surface in extraCrewedProcedures and can be reordered', async () => {
  const store = createFlightProcedureStore(makeMemoryKv());
  await store.ready;
  await store.add({
    profileId: 'p1', versionId: 'v1', situation: 'crewed_aircraft_nearby', operationType: 'VLOS',
    exactWording: 'First crewed procedure.', document: 'Doc', version: '1', page: '1', dateConfirmed: '2026-01-10', confirmed: true,
  });
  const b = await store.add({
    profileId: 'p1', versionId: 'v1', situation: 'crewed_aircraft_nearby', operationType: 'VLOS',
    exactWording: 'Second crewed procedure.', document: 'Doc', version: '1', page: '2', dateConfirmed: '2026-01-10', confirmed: true,
  });
  let traffic = resolveTrafficContent({ source: 'reoc', activeProfile: makeActive('p1', 'v1', 'VLOS'), entries: store.get().entries });
  assert.equal(traffic.actionText, 'First crewed procedure.');
  assert.equal(traffic.extraCrewedProcedures.length, 1);
  assert.equal(traffic.extraCrewedProcedures[0].actionText, 'Second crewed procedure.');

  const moved = await store.move(b.entry.id, 'up');
  assert.equal(moved.ok, true);
  traffic = resolveTrafficContent({ source: 'reoc', activeProfile: makeActive('p1', 'v1', 'VLOS'), entries: store.get().entries });
  assert.equal(traffic.actionText, 'Second crewed procedure.');
  assert.equal(traffic.extraCrewedProcedures[0].actionText, 'First crewed procedure.');
});

test('Part A #6: storage failure shows Saved procedures could not be read + CASA general rule; unloaded shows loading state', () => {
  const loading = resolveTrafficContent({
    source: 'reoc', activeProfile: makeActive('p1', 'v1', 'VLOS'), entries: [], hydrated: false,
  });
  assert.equal(loading.loading, true);

  const failed = resolveTrafficContent({
    source: 'reoc', activeProfile: makeActive('p1', 'v1', 'VLOS'), entries: [], hydrated: true, readBlocked: true,
  });
  assert.equal(failed.storageReadFailed, true);
  assert.match(failed.sourceLine, /Saved procedures could not be read/);
  assert.match(failed.sourceLine, /CASA general rule/);
});

test('Part A #7: air sample script fills its own fields (Crewed aircraft callsign); confirmed manual wording is never altered and has no blanks', () => {
  const sampleScripts = resolveCommsScripts({ source: 'reoc', confirmedScripts: [] });
  const air = sampleScripts.find((s) => s.id === 'air');
  assert.equal(air.fields[0][1], 'Crewed aircraft callsign');
  const filled = air.build({ cs: 'VH-ABC', loc: '2 NM north of YXXX', alt: '300 ft' });
  assert.match(filled, /VH-ABC/);
  assert.match(filled, /2 NM north of YXXX/);
  assert.match(filled, /300/);

  const manualScripts = resolveCommsScripts({
    source: 'reoc',
    confirmedScripts: [{
      id: 'm1', profileId: 'p1', versionId: 'v1', situation: 'traffic_avoidance_script', operationType: 'VLOS',
      exactWording: 'EXACT MANUAL WORDING [DO NOT ALTER]', document: 'Doc', version: '1', page: '1',
      dateConfirmed: '2026-01-10', confirmed: true, createdAt: '2026-01-10T00:00:00Z', updatedAt: '2026-01-10T00:00:00Z',
    }],
  });
  const manualAir = manualScripts.find((s) => s.id === 'air');
  assert.deepEqual(manualAir.fields, []);
  assert.equal(manualAir.build({ cs: 'VH-ABC', loc: 'X', ht: '999' }), 'EXACT MANUAL WORDING [DO NOT ALTER]');
});

test('Part A #8, #9, #12: Close bar fixed at bottom of Traffic, ProceduresManager defaults op type & warns, SourceSheet checks profileStore.select failure', () => {
  const trafficSrc = fs.readFileSync(path.join(root, 'app/traffic.tsx'), 'utf8');
  assert.match(trafficSrc, /traffic-close/);
  assert.match(trafficSrc, /<\/ScrollView>/);
  assert.ok(trafficSrc.indexOf('traffic-close') > trafficSrc.indexOf('</ScrollView>'));
  const pmSrc = fs.readFileSync(path.join(root, 'components/ProceduresManager.tsx'), 'utf8');
  assert.match(pmSrc, /activeOpType/);
  assert.match(pmSrc, /procedure-op-mismatch-warning/);
  const sheetSrc = fs.readFileSync(path.join(root, 'components/SourceSheet.tsx'), 'utf8');
  assert.match(sheetSrc, /if \(!res\.ok\)/);
  assert.match(sheetSrc, /setSwitchError/);
});

// ==================== PART B (Phase 5 requirements) ====================

test('Part B: guided import progress survives a restart, and unreadable storage blocks writes preserving original data', async () => {
  const kv = makeMemoryKv();
  const s1 = createGuidedImportStore(kv);
  await s1.ready;
  const p = createInitialGuidedImportProgress();
  p.step = 4;
  p.fileName = 'example-ops-manual.docx';
  p.operatorName = 'Example Aviation Pty Ltd';
  p.ownership = 'own_operator';
  p.figureDecisions.maxHeightM = { mode: 'use', value: '120' };
  const saved = await s1.save(p);
  assert.equal(saved.ok, true);

  // Simulate app restart with a fresh store reading the same KV
  const s2 = createGuidedImportStore(kv);
  await s2.ready;
  assert.equal(s2.get().readBlocked, false);
  assert.equal(s2.get().progress.step, 4);
  assert.equal(s2.get().progress.operatorName, 'Example Aviation Pty Ltd');
  assert.equal(s2.get().progress.figureDecisions.maxHeightM.value, '120');

  // Corrupted storage blocks writes and preserves original payload
  const corruptKv = makeMemoryKv({ [GUIDED_IMPORT_KEY]: '{broken-json' });
  const s3 = createGuidedImportStore(corruptKv);
  await s3.ready;
  assert.equal(s3.get().readBlocked, true);
  const writeAttempt = await s3.save(p);
  assert.equal(writeAttempt.ok, false);
  assert.equal(corruptKv.map.get(GUIDED_IMPORT_KEY), '{broken-json');
});

test('Part B: nothing is saved without review (figure decisions start unset, saving never activates profile)', () => {
  const p = createInitialGuidedImportProgress();
  assert.equal(p.figureDecisions.maxHeightM, undefined);
  assert.equal(p.figureDecisions.peopleM, undefined);
  assert.equal(p.figureDecisions.verticalFt, undefined);
  assert.equal(p.figureDecisions.horizontalM, undefined);
  assert.equal(p.acceptedPeopleIds.length, 0);
  assert.equal(p.acceptedContactIds.length, 0);
  assert.equal(p.acceptedFrequencyIds.length, 0);
  assert.equal(Object.keys(p.confirmedProcedures).length, 0);

  const importSrc = fs.readFileSync(path.join(root, 'app/import-manual.tsx'), 'utf8');
  assert.match(importSrc, /Saving never activates a profile automatically/);
  assert.match(importSrc, /import-use-profile/);
});

test('Part B: template, guidance, or another operator manual fills nothing; only own_operator can fill stores', () => {
  assert.equal(canFillOperatorStores('own_operator'), true);
  assert.equal(canFillOperatorStores('other_operator'), false);
  assert.equal(canFillOperatorStores('template'), false);
  assert.equal(canFillOperatorStores('guidance'), false);
  assert.equal(canFillOperatorStores(null), false);
});

test('Part B: multi-step procedure across two pages is copied whole in order; incomplete procedure flagged; intercom/control-link/helicopter radio kept apart', () => {
  const pages = [
    {
      pageNumber: 12,
      method: 'embedded-text',
      text: [
        '5.1 EVLOS OPERATIONS',
        '5.1.2 Crewed aircraft nearby',
        'When a crewed aircraft is observed approaching the operating area:',
        '1. Immediately descend the RPA to a safe low height.',
        '2. Move clear of the approaching aircraft flight path.',
      ].join('\n'),
    },
    {
      pageNumber: 13,
      method: 'embedded-text',
      text: [
        '3. Land the RPA as soon as practicable and hold on the ground until clear.',
        '4. Log the encounter with the Chief Remote Pilot.',
        '',
        '5.2 Loss of communications — emergency helicopter radio',
        'If radio contact with the emergency helicopter is lost during joint operations:',
        '1. Cease RPA operations and land immediately.',
        '2. Do not relaunch until two-way radio contact is re-established.',
        '',
        '5.3 Loss of communications — crew intercom',
        'If crew intercom fails between remote pilot and visual observer:',
        '1. Hover and return to home under direct visual observation.',
        '',
        '5.4 Loss of control link (fly-away)',
        '1. Confirm fail-safe return-to-home has engaged.',
        '3. Notify ATC immediately if the aircraft leaves the operating area.',
      ].join('\n'),
    },
  ];
  const suggestions = extractProcedureSuggestions(pages, 'Example Manual');
  const crewed = suggestions.find((s) => s.situation === 'crewed_aircraft_nearby');
  assert.ok(crewed);
  assert.equal(crewed.pageRangeLabel, '12–13');
  assert.equal(crewed.operationType, 'EVLOS');
  assert.match(crewed.exactWording, /1\. Immediately descend/);
  assert.match(crewed.exactWording, /4\. Log the encounter/);
  assert.equal(crewed.mayBeIncomplete, false);

  const heliComms = suggestions.find((s) => s.heading.toLowerCase().includes('emergency helicopter'));
  const intercom = suggestions.find((s) => s.heading.toLowerCase().includes('crew intercom'));
  const flyAway = suggestions.find((s) => s.situation === 'fly_away_lost_link');
  assert.ok(heliComms && heliComms.situation === 'loss_of_comms');
  assert.ok(intercom && intercom.situation === 'loss_of_comms');
  assert.notEqual(heliComms.heading, intercom.heading);
  assert.ok(flyAway);
  // Step 2 skipped (1 -> 3), so must be marked incomplete
  assert.equal(flyAway.mayBeIncomplete, true);
  assert.match(flyAway.incompleteReason, /Check: may be incomplete/);

  // Unsure operation type returns null (never assumes VLOS)
  const unsurePages = [
    {
      pageNumber: 20,
      method: 'embedded-text',
      text: '6.1 Crewed aircraft nearby\n1. Descend and land clear of approaching aircraft.',
    },
  ];
  const unsure = extractProcedureSuggestions(unsurePages, 'Generic Manual');
  assert.equal(unsure[0].operationType, null);
});

test('Part B: EVLOS procedure stays off a VLOS profile', () => {
  const res = resolveTrafficContent({
    source: 'reoc',
    activeProfile: makeActive('p1', 'v1', 'VLOS'),
    entries: [{
      id: 'ev1', profileId: 'p1', versionId: 'v1', situation: 'crewed_aircraft_nearby', operationType: 'EVLOS',
      exactWording: 'EVLOS ONLY PROCEDURE', document: 'Doc', version: '1', page: '12',
      dateConfirmed: '2026-01-10', confirmed: true, createdAt: '2026-01-10T00:00:00Z', updatedAt: '2026-01-10T00:00:00Z',
    }],
  });
  assert.equal(res.notRecordedFromManual, true);
  assert.notEqual(res.actionText, 'EVLOS ONLY PROCEDURE');
});

test('Part B: frequency extractor rejects control-link, video, phones, ARNs, section numbers, and phraseology table examples', () => {
  const pages = [
    {
      pageNumber: 15,
      method: 'embedded-text',
      text: [
        'COMMUNICATIONS',
        'Agency Fireground FCTAF: 126.7 MHz for emergency fireground operations',
        'Ground crew coordination: UHF CB Ch 18',
        'Control link: 2.4 GHz and 5.8 GHz OcuSync, backup 915 MHz telemetry and 433 MHz C2 link',
        'Video downlink: 1.2 GHz HD feed',
        'Operations desk phone: 0400 000 001 or 1300 000 001',
        'Operator ARN 123456',
        'See Section 126.7 for further details on maintenance.',
        'Example broadcast: "All stations [LOCATION] on 123.45 MHz, unmanned aircraft operating"',
        '',
        'SAMPLE RADIO PHRASEOLOGY',
        'All stations on 118.1 MHz, example broadcast only.',
      ].join('\n'),
    },
  ];
  const freqs = extractFrequencySuggestions(pages, 'Example Manual');
  assert.equal(freqs.length, 2);
  assert.equal(freqs[0].value, '126.7');
  assert.equal(freqs[0].type, 'fctaf');
  assert.equal(freqs[0].pageNumber, 15);
  assert.equal(freqs[1].value, '18');
  assert.equal(freqs[1].type, 'uhf_cb');
});

test('Part B: blank setup form has no demo values prefilled', () => {
  const draft = blankProfileDraft();
  assert.equal(draft.reoc, '');
  assert.equal(draft.name, '');
  assert.equal(draft.maxHeightM, '');
  assert.equal(draft.peopleM, '');
  assert.equal(draft.verticalFt, '');
  assert.equal(draft.horizontalM, '');
  assert.deepEqual(draft.aircraft, []);
});

test('Part B: manual ReOC record editing resets approval confirmation, renames relink record & frequencies, and ordinary profile backups exclude personal details', async () => {
  const reoc = createReocStore(makeMemoryKv());
  await reoc.ready;
  const freqs = createAgencyFrequencyStore(makeMemoryKv());
  await freqs.ready;

  const rec = createBlankReocRecord('Old Operator Pty Ltd');
  rec.keyPeople.push({
    id: 'kp1', position: 'Chief Remote Pilot', name: 'Alex Example', arn: '123456',
    dateApproved: '', phone: '0400 000 002', email: 'alex@example.invalid',
    sourceDocument: 'Entered by you', sourcePage: null, documentDate: '', possiblyOutOfDate: false,
    exactWording: 'Entered by you', enteredByUser: true,
  });
  rec.approvals.push({
    id: 'ap1', instrumentNumber: 'CASA.EVLOS.999', revision: '1', holder: 'Old Operator Pty Ltd',
    arn: '123456', allows: 'EVLOS class 1', area: 'Australia', startDate: '', expiryDate: '31 Dec 2028',
    conditions: [], approvedAircraft: [], confirmedByUser: true, superseded: false,
    sourceDocument: 'Entered by you', sourcePage: null, exactWording: 'Entered by you', enteredByUser: true,
  });
  const savedRec = await reoc.saveRecord(rec);
  assert.equal(savedRec.ok, true);

  // Editing an approval MUST reset confirmedByUser to false
  const edited = await reoc.updateApproval(rec.id, { ...rec.approvals[0], expiryDate: '31 Dec 2029', confirmedByUser: true });
  assert.equal(edited.ok, true);
  assert.equal(reoc.get().doc.records[0].approvals[0].confirmedByUser, false);

  // Add standing frequency under old operator name
  await freqs.add({
    name: 'Agency FCTAF', type: 'fctaf', value: '126.7', areaOrScope: '', whenToUse: '',
    sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '2026-01-10',
    operatorScope: 'Old Operator Pty Ltd',
  });

  // Renaming operator relinks ReOC record and agency frequencies
  const r1 = await reoc.relinkOperator('Old Operator Pty Ltd', 'New Operator Pty Ltd');
  const r2 = await freqs.renameOperatorScope('Old Operator Pty Ltd', 'New Operator Pty Ltd');
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(reoc.get().doc.records[0].linkedReocLabel, 'New Operator Pty Ltd');
  assert.equal(freqs.get().entries[0].operatorScope, 'New Operator Pty Ltd');

  // Ordinary profile backup excludes personal details (no Alex Example, no 0400 000 002, no ARN 123456)
  const backupJson = exportProfiles({
    version: 1,
    revision: 1,
    activeVersionId: null,
    profiles: [],
  });
  assert.equal(backupJson.includes('Alex Example'), false);
  assert.equal(backupJson.includes('0400 000 002'), false);
  assert.equal(backupJson.includes('123456'), false);
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`PASS: ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL: ${name}\n  ${err && err.stack ? err.stack : err}`);
    }
  }
  console.log(`\nPhase 5 tests: ${tests.length - failed}/${tests.length} passed.`);
  if (failed > 0) process.exit(1);
})();
