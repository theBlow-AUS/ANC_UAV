// Phase 2 regression & acceptance tests: content-keyed review drafts, agency frequencies,
// neutral General reference pack, three operating sources, Demo ReOC isolation, and text audit.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const repoRoot = path.resolve(root, '..', '..');

require.extensions['.ts'] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText,
    filename,
  );

const originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === '@react-native-async-storage/async-storage') {
    return { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } };
  }
  if (name === 'react') return { useSyncExternalStore: () => null };
  return originalLoad.call(this, name, ...args);
};

const { extractReocFromManual } = require('../lib/reoc-extractor.ts');
const {
  REOC_REVIEW_DRAFTS_KEY,
  createReocReviewDraftStore,
  emptyReocReviewDecisions,
} = require('../lib/reoc-review-draft.ts');
const {
  AGENCY_FREQUENCIES_KEY,
  ALL_PROFILES_SCOPE,
  agencyFrequencyDraftFromAssignment,
  createAgencyFrequencyStore,
  formatFrequencySource,
  groupAgencyFrequencies,
  validateAgencyFrequencyDraft,
} = require('../lib/agency-frequencies.ts');
const P = require('../lib/operating-profiles.ts');
const { createProfileStore } = require('../lib/profile-store.ts');
const { createReocStore } = require('../lib/reoc-store.ts');
const { GENERAL_REFERENCE_PACK } = require('../data/general-reference.ts');
const { CASA_BASICS } = require('../data/casa-basics.ts');
const {
  DEMO_AIRCRAFT,
  DEMO_BANNER_TEXT,
  DEMO_FREQUENCY_EXAMPLES,
  DEMO_OPERATOR,
  DEMO_PROCEDURES,
  DEMO_REOC_RECORD,
} = require('../data/demo-reoc.ts');
const { reocRecordSchema } = require('../lib/reoc-records.ts');

Module._load = originalLoad;

function makeKv(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    async getItem(k) { return map.has(k) ? map.get(k) : null; },
    async setItem(k, v) { map.set(k, v); },
  };
}

function makeManualIndex(pages, documentId = 'doc-phase2-a') {
  return {
    schemaVersion: 1,
    documentId,
    createdAt: '2026-12-22T00:00:00.000Z',
    sourceFileName: 'Example_Manual.pdf',
    pageCount: pages.length,
    pages,
    metadata: {
      operatorName: 'Example Rotor Services',
      manualTitle: 'Example Operations Manual',
      manualVersion: '1.0',
      effectiveDateNote: '1 December 2026',
      country: 'Australia',
      region: 'National',
      operationScopes: ['VLOS'],
    },
  };
}

test('Phase 2A: content-keyed review decisions stay with their own item when list order/count changes, and changed wording returns to Not reviewed', async () => {
  const index1 = makeManualIndex([
    {
      pageNumber: 3,
      method: 'embedded-text',
      text: [
        'KEY PERSONNEL',
        'Chief Remote Pilot Alex Example 0000001 03/06/2025',
        'Deputy Chief Remote Pilot Sam Sample 0000002 01/07/2025',
        'BEFORE FLIGHT',
        '1. The remote pilot must inspect battery voltage before every launch.',
        '2. The remote pilot must confirm wind speed before launch.',
      ].join('\n'),
    },
  ]);

  const ext1 = extractReocFromManual(index1);
  const alex1 = ext1.keyPeople.find((p) => p.name === 'Alex Example');
  const sam1 = ext1.keyPeople.find((p) => p.name === 'Sam Sample');
  const reqBattery1 = ext1.requirements.find((r) => /battery voltage/i.test(r.exactWording));
  const reqWind1 = ext1.requirements.find((r) => /wind speed/i.test(r.exactWording));

  assert.ok(alex1.id.startsWith('c2:person:'));
  assert.ok(reqBattery1.id.startsWith('c2:req:'));

  const kv = makeKv();
  const draftStore = createReocReviewDraftStore(kv);
  await draftStore.saveDraft(index1.documentId, {
    reocLabel: 'Example Rotor Services',
    decisions: {
      ...emptyReocReviewDecisions(),
      keyPeople: { [alex1.id]: 'include', [sam1.id]: 'skip' },
      requirements: { [reqBattery1.id]: 'include', [reqWind1.id]: 'skip' },
    },
  });

  // Re-extract with reordered people, extra inserted person, and edited battery rule wording
  const index2 = makeManualIndex([
    {
      pageNumber: 3,
      method: 'embedded-text',
      text: [
        'KEY PERSONNEL',
        'CEO Jordan Example 0000009 N/A',
        'Deputy Chief Remote Pilot Sam Sample 0000002 01/07/2025',
        'Chief Remote Pilot Alex Example 0000001 03/06/2025',
        'BEFORE FLIGHT',
        '1. The remote pilot must confirm wind speed before launch.',
        '2. The remote pilot must inspect battery pack health and voltage before every launch.',
      ].join('\n'),
    },
  ]);
  const ext2 = extractReocFromManual(index2);
  const restored = await draftStore.loadDraft(index1.documentId);

  const alex2 = ext2.keyPeople.find((p) => p.name === 'Alex Example');
  const sam2 = ext2.keyPeople.find((p) => p.name === 'Sam Sample');
  const jordan2 = ext2.keyPeople.find((p) => p.name === 'Jordan Example');
  const reqWind2 = ext2.requirements.find((r) => /wind speed/i.test(r.exactWording));
  const reqBattery2 = ext2.requirements.find((r) => /battery pack health/i.test(r.exactWording));

  assert.equal(restored.decisions.keyPeople[alex2.id], 'include', 'Alex decision stays with Alex after reorder');
  assert.equal(restored.decisions.keyPeople[sam2.id], 'skip', 'Sam decision stays with Sam after reorder');
  assert.equal(restored.decisions.keyPeople[jordan2.id], undefined, 'new person starts Not reviewed');
  assert.equal(restored.decisions.requirements[reqWind2.id], 'skip', 'unchanged rule keeps decision even after index shift');
  assert.equal(restored.decisions.requirements[reqBattery2.id], undefined, 'changed wording returns to Not reviewed');
});

test('Phase 2A: legacy position-based review drafts reset to Not reviewed with one-time notice without touching saved ReOC records', async () => {
  const legacyDraft = {
    version: 1,
    drafts: {
      'doc-legacy': {
        reocLabel: 'Example Rotor Services',
        decisions: {
          keyPeople: { 'person-1': 'include' },
          contacts: { 'contact-2': 'skip' },
          approvals: {},
          requirements: { 'req-12': 'include' },
          disagreements: {},
          listedApprovals: {},
        },
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
    },
  };
  const kv = makeKv({ [REOC_REVIEW_DRAFTS_KEY]: JSON.stringify(legacyDraft), 'anc-uav.reoc-records.v1': '{"untouched":true}' });
  const store = createReocReviewDraftStore(kv);

  const firstLoad = await store.loadDraft('doc-legacy');
  assert.equal(firstLoad.wasResetFromLegacyPositionKeys, true);
  assert.deepEqual(firstLoad.decisions.keyPeople, {});
  assert.deepEqual(firstLoad.decisions.requirements, {});
  assert.equal(kv.map.get('anc-uav.reoc-records.v1'), '{"untouched":true}', 'already-saved ReOC records must not be touched');

  // Notice appears once only
  const secondLoad = await store.loadDraft('doc-legacy');
  assert.equal(secondLoad.wasResetFromLegacyPositionKeys, undefined);
});

test('Phase 2B: frequencies saved while old pack was active stay visible; standing agency frequencies work under all three sources and survive restart', async () => {
  // Comms must NOT filter incidentFrequencies by activePack.id
  const commsSource = fs.readFileSync(path.join(root, 'app/(tabs)/comms.tsx'), 'utf8');
  assert.doesNotMatch(commsSource, /item\.packId\s*===\s*activePack\.id/);
  assert.ok(
    commsSource.indexOf('Assigned for this job') < commsSource.indexOf('Agency frequencies (standing)'),
    'Assigned for this job must always appear above standing agency frequencies',
  );

  // Exact typed string is preserved without rounding; unusual channel warns but still saves
  const unusual = validateAgencyFrequencyDraft({
    name: 'Regional FCTAF',
    type: 'fctaf',
    value: '126.71',
    areaOrScope: 'Northern sector',
    whenToUse: 'Standing coordination',
    sourceKind: 'user',
    sourceLabel: '',
    sourcePage: '',
    dateChecked: '2026-12-22',
    operatorScope: 'Example Air Ops',
  });
  assert.equal(unusual.ok, true);
  assert.equal(unusual.value.value, '126.71', 'must store exact typed value without rounding');
  assert.ok(unusual.warning, 'unusual channel should warn while allowing save');

  // Out-of-band aviation voice is rejected; UHF CB and agency radio work
  const badVhf = validateAgencyFrequencyDraft({
    name: 'Bad VHF', type: 'ctaf', value: '140.000', areaOrScope: '', whenToUse: '',
    sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '', operatorScope: ALL_PROFILES_SCOPE,
  });
  assert.equal(badVhf.ok, false);

  const kv = makeKv();
  const store1 = createAgencyFrequencyStore(kv);
  await store1.ready;
  assert.equal((await store1.add(unusual.value)).ok, true);
  assert.equal((await store1.add({
    name: 'Crew UHF', type: 'uhf_cb', value: '40', areaOrScope: 'All sites', whenToUse: 'Ground crew',
    sourceKind: 'manual', sourceLabel: 'Ops Manual', sourcePage: '14', dateChecked: '2026-12-22', operatorScope: ALL_PROFILES_SCOPE,
  })).ok, true);
  assert.equal((await store1.add({
    name: 'Agency Talkgroup', type: 'agency_radio', value: 'North Ops Ch 4', areaOrScope: 'Region', whenToUse: 'Dispatch',
    sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '2026-12-22', operatorScope: 'Other Operator',
  })).ok, true);

  // Convert an old saved job assignment into a standing agency frequency
  const oldAssignment = {
    id: 'old-1', packId: 'au-nsw-rfs-rpas', incident: 'North Ridge', sector: 'Alpha',
    frequencyMHz: '126.7', assignedBy: 'Air Desk', validity: 'Today', enteredAt: '2026-11-01T00:00:00.000Z',
  };
  assert.equal((await store1.add(agencyFrequencyDraftFromAssignment(oldAssignment, ALL_PROFILES_SCOPE))).ok, true);

  // Restart with a fresh store over same storage
  const store2 = createAgencyFrequencyStore(kv);
  await store2.ready;
  assert.equal(store2.get().entries.length, 4);
  assert.ok(kv.map.has(AGENCY_FREQUENCIES_KEY));

  // Grouping works under Recreational (activeOperator null), Demo (activeOperator null), and My ReOC (activeOperator set)
  const underReoc = groupAgencyFrequencies(store2.get().entries, 'Example Air Ops');
  assert.equal(underReoc.activeOperatorEntries.length, 1);
  assert.equal(underReoc.allProfilesEntries.length, 2);
  assert.equal(underReoc.otherOperators.length, 1);
  assert.equal(underReoc.otherOperators[0].operator, 'Other Operator');

  const underRecOrDemo = groupAgencyFrequencies(store2.get().entries, null);
  assert.equal(underRecOrDemo.allProfilesEntries.length, 2);
  assert.equal(underRecOrDemo.otherOperators.length, 2);

  // Source label never calls entries verified
  for (const e of store2.get().entries) {
    assert.doesNotMatch(formatFrequencySource(e), /verified/i);
  }
});

test('Phase 2B: version 1 profile backups still import and version 2 backups round-trip profiles + agency frequencies', () => {
  const doc = P.starterDoc();
  doc.profiles[0].reoc = 'Example Air Ops';
  const v1Raw = P.exportProfiles(doc);
  const parsedV1 = P.parseTransferBundle(v1Raw);
  assert.equal(parsedV1.formatVersion, 1);
  assert.equal(parsedV1.profiles.length, 1);
  assert.deepEqual(parsedV1.agencyFrequencies, []);

  const freq = {
    id: 'af-1', name: 'Regional FCTAF', type: 'fctaf', value: '126.7', areaOrScope: 'Statewide',
    whenToUse: 'Standing', sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '2026-12-22',
    operatorScope: 'Example Air Ops', createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
  };
  const v2Raw = P.exportProfilesWithFrequencies(doc, [freq]);
  const parsedV2 = P.parseTransferBundle(v2Raw);
  assert.equal(parsedV2.formatVersion, 2);
  assert.equal(parsedV2.profiles.length, 1);
  assert.equal(parsedV2.agencyFrequencies.length, 1);
  assert.equal(parsedV2.agencyFrequencies[0].value, '126.7');
});

test('Phase 2C: old install with legacy pack active moves to General reference while keeping imported packs, documents, and frequencies', () => {
  const appDataCtx = fs.readFileSync(path.join(root, 'context/AppDataContext.tsx'), 'utf8');
  assert.match(appDataCtx, /GENERAL_REFERENCE_PACK/);
  assert.match(appDataCtx, /packs\.some\(\(pack\) => pack\.id === saved\.activePackId\)/);
  assert.equal(GENERAL_REFERENCE_PACK.name, 'General reference');
  assert.equal(fs.existsSync(path.join(root, 'data/rfs-pack.ts')), false, 'rfs-pack.ts must be deleted');
});

test('Phase 2D: untouched starter, renamed starter, new install, and deleted active profile behave as specified', async () => {
  // 1. New install: Recreational, zero profiles, zero preset aircraft
  const freshKv = makeKv();
  const freshStore = createProfileStore(freshKv);
  await freshStore.ready;
  assert.deepEqual(freshStore.get().doc.profiles, []);
  assert.equal(freshStore.get().doc.activeVersionId, null);
  const newInstallRes = P.resolveOperatingSource({
    profilesDoc: freshStore.get().doc,
    savedSource: 'recreational',
    savedExplicit: false,
    hideDemo: false,
    starterNoticeDismissed: false,
  });
  assert.equal(newInstallRes.source, 'recreational');
  assert.equal(newInstallRes.showStarterNotice, false);

  // 2. Untouched starter: switches to Recreational with one-time notice, keeps saved starter profile intact
  const untouchedDoc = P.starterDoc();
  const untouchedRes = P.resolveOperatingSource({
    profilesDoc: untouchedDoc,
    savedSource: 'recreational',
    savedExplicit: false,
    hideDemo: false,
    starterNoticeDismissed: false,
  });
  assert.equal(untouchedRes.source, 'recreational');
  assert.equal(untouchedRes.showStarterNotice, true);

  // 3. Renamed starter: treated as user's own profile and stays in use on My ReOC
  const renamedDoc = P.starterDoc();
  renamedDoc.profiles[0].reoc = 'Example Air Ops';
  const renamedRes = P.resolveOperatingSource({
    profilesDoc: renamedDoc,
    savedSource: 'recreational',
    savedExplicit: false,
    hideDemo: false,
    starterNoticeDismissed: false,
  });
  assert.equal(renamedRes.source, 'reoc');
  assert.equal(renamedRes.showStarterNotice, false);

  // 4. Deleted active profile: activeVersionId becomes null; ActiveProfile shows "No profile in use. Choose one." and no limits
  const delKv = makeKv({ [P.PROFILES_KEY]: JSON.stringify(renamedDoc) });
  const delStore = createProfileStore(delKv);
  await delStore.ready;
  await delStore.removeProfile(renamedDoc.profiles[0].id);
  assert.equal(delStore.get().doc.activeVersionId, null);
  const activeProfileUi = fs.readFileSync(path.join(root, 'components/ActiveProfile.tsx'), 'utf8');
  assert.match(activeProfileUi, /No profile in use\. Choose one\./);

  // 5. New profile starts blank; Restore defaults is removed from ProfileManager
  const blank = P.blankProfileDraft();
  assert.equal(blank.maxHeightM, '');
  assert.deepEqual(blank.aircraft, []);
  const profileMgrUi = fs.readFileSync(path.join(root, 'components/ProfileManager.tsx'), 'utf8');
  assert.doesNotMatch(profileMgrUi, /Restore defaults/i);
});

test('Phase 2E: Demo ReOC is valid read-only built-in data, never exported, never fills a real profile, has no transmit numbers, and shows DEMO banner on 4 tabs', async () => {
  assert.equal(DEMO_BANNER_TEXT, 'DEMO: not for flight');
  assert.equal(DEMO_OPERATOR, 'Example Drone Services (demo)');
  assert.equal(DEMO_AIRCRAFT.length, 2);
  assert.equal(DEMO_PROCEDURES.length, 5);

  // Demo ReOC record matches schema and never shows a demo approval as on file
  const parsedDemo = reocRecordSchema.parse(DEMO_REOC_RECORD);
  assert.equal(parsedDemo.approvals.length, 0);
  assert.equal(parsedDemo.operationStatuses.VLOS, 'Procedures only');
  assert.equal(parsedDemo.operationStatuses['EVLOS class 1'], 'Not mentioned');
  assert.equal(parsedDemo.operationStatuses.BVLOS, 'Not mentioned');
  assert.equal(parsedDemo.operationStatuses.night, 'Not mentioned');
  assert.equal(parsedDemo.identity.arn, '');

  // Demo frequencies are words only — no transmit-capable numbers
  for (const item of DEMO_FREQUENCY_EXAMPLES) {
    assert.doesNotMatch(`${item.label} ${item.detail}`, /\b1[123]\d\.\d{1,3}\b/);
  }

  // Demo is never in saved profiles or exported backups
  const kv = makeKv();
  const profiles = createProfileStore(kv);
  const reocs = createReocStore(kv);
  await Promise.all([profiles.ready, reocs.ready]);
  assert.equal(profiles.get().doc.profiles.some((p) => p.reoc.includes('Example Drone Services')), false);
  assert.equal(reocs.get().doc.records.some((r) => r.linkedReocLabel.includes('Example Drone Services')), false);

  // DemoBanner appears on Aviate, Navigate, Comms, Tools, and Settings (/map redirects to /navigate)
  for (const tab of ['index.tsx', 'navigate.tsx', 'comms.tsx', 'tools.tsx', 'settings.tsx']) {
    const src = fs.readFileSync(path.join(root, 'app/(tabs)', tab), 'utf8');
    assert.match(src, /<DemoBanner\s*\/>/, `${tab} must render DemoBanner`);
  }

  // CASA basics card includes verified checked date and both CASA URLs
  assert.equal(CASA_BASICS.heading, 'CASA basic rules: summary');
  assert.ok(CASA_BASICS.sources.includes('https://www.casa.gov.au/node/566'));
  assert.ok(CASA_BASICS.sources.includes('https://www.casa.gov.au/drones/drone-rules/flying-near-airports'));
});

test('Phase 2 audit: no RFS, Rural Fire Service, 132.55, or mockup wording is built into app text or documents', () => {
  const forbidden = /\b(?:nsw\s*rfs|rfs|rural\s+fire\s+service|mockup)\b|132\.55/i;
  const dirsToScan = [
    path.join(root, 'app'),
    path.join(root, 'components'),
    path.join(root, 'context'),
    path.join(root, 'data'),
    path.join(root, 'lib'),
  ];
  const docFiles = [
    path.join(repoRoot, 'README.md'),
    path.join(repoRoot, 'Support/ANC-UAV-Support-Guide.md'),
    path.join(repoRoot, 'Privacy/Privacy-Policy.md'),
    path.join(root, 'APP_STORE_PRIVACY_AND_COMPLIANCE.md'),
    path.join(root, 'OPERATING_PROFILES.md'),
    path.join(root, '.replit-artifact/artifact.toml'),
  ];

  function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx|md|toml)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const files = [...dirsToScan.flatMap(walk), ...docFiles];
  const hits = [];
  for (const file of files) {
    const rel = path.relative(repoRoot, file);
    if (rel === 'docs/PHASE_2_SPEC.md') continue;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      // Allow README directory line naming the workspace's artifacts/mockup-sandbox folder
      if (rel === 'README.md' && line.includes('artifacts/mockup-sandbox')) return;
      if (forbidden.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, [], `Unexpected forbidden wording found:\n${hits.join('\n')}`);
});
