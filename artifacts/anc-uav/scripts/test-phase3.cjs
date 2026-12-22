// Phase 3 tests: Part A (all 6 Phase 2 fixes + CASA wording) and Part B (five tabs, redirects,
// shared position age/source, full-screen tools with session persistence, Settings rows, no duplication).
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');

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
  if (name === 'expo-location') return {};
  if (name === 'react-native') return { Platform: { OS: 'ios' } };
  if (name === 'react') return { useSyncExternalStore: () => null };
  return originalLoad.call(this, name, ...args);
};

const {
  AGENCY_FREQUENCIES_KEY,
  ALL_PROFILES_SCOPE,
  MAX_AGENCY_FREQUENCIES,
  createAgencyFrequencyStore,
  selectAviateFrequencies,
} = require('../lib/agency-frequencies.ts');
const P = require('../lib/operating-profiles.ts');
const { CASA_BASICS } = require('../data/casa-basics.ts');
const {
  POSITION_STALE_MS,
  formatPositionSummary,
  isPositionOld,
} = require('../lib/location.ts');
const { createToolSessionStore } = require('../lib/tool-session-store.ts');

Module._load = originalLoad;

function makeKv(init = {}) {
  const map = new Map(Object.entries(init));
  const kv = {
    map,
    failRead: false,
    writes: 0,
    async getItem(k) {
      if (kv.failRead) throw new Error('read failed');
      return map.has(k) ? map.get(k) : null;
    },
    async setItem(k, v) {
      kv.writes += 1;
      map.set(k, v);
    },
  };
  return kv;
}

const sampleFreq = (overrides = {}) => ({
  id: 'f1',
  name: 'North Ops FCTAF',
  type: 'fctaf',
  value: '126.7',
  areaOrScope: 'North',
  whenToUse: 'Standing',
  sourceKind: 'user',
  sourceLabel: '',
  sourcePage: '',
  dateChecked: '2026-12-22',
  operatorScope: 'Operator B',
  createdAt: '2026-12-22T00:00:00.000Z',
  updatedAt: '2026-12-22T00:00:00.000Z',
  ...overrides,
});

// --- PART A TESTS (1 to 7) ---

test('Part A.1: Aviate never shows another operator’s frequency, shows All profiles or active operator only, and counts additional frequencies', () => {
  const otherOnly = [sampleFreq({ id: 'b1', operatorScope: 'Operator B' })];
  const resOther = selectAviateFrequencies([], otherOnly, 'Operator A');
  assert.equal(resOther.topStanding, null, 'must never fall back to Operator B frequency when Operator A is active');
  assert.equal(resOther.moreCount, 0);

  const mixed = [
    sampleFreq({ id: 'b1', operatorScope: 'Operator B' }),
    sampleFreq({ id: 'a1', name: 'A Primary', operatorScope: 'Operator A' }),
    sampleFreq({ id: 'all1', name: 'All Crew', operatorScope: ALL_PROFILES_SCOPE }),
  ];
  const assigned = [
    { id: 'i1', packId: 'general', incident: 'Ridge', sector: '1', frequencyMHz: '127.8', assignedBy: 'Desk', validity: 'Today', enteredAt: '2026-12-22T00:00:00.000Z' },
    { id: 'i2', packId: 'general', incident: 'Valley', sector: '2', frequencyMHz: '128.1', assignedBy: 'Desk', validity: 'Today', enteredAt: '2026-12-22T00:00:00.000Z' },
  ];
  const resMixed = selectAviateFrequencies(assigned, mixed, 'Operator A');
  assert.equal(resMixed.topAssigned.id, 'i1');
  assert.equal(resMixed.topStanding.id, 'a1');
  assert.equal(resMixed.eligibleStandingCount, 2);
  assert.equal(resMixed.moreCount, 2, '1 extra assigned + 1 extra eligible standing = 2 more');

  const aviateSrc = fs.readFileSync(path.join(root, 'app/(tabs)/index.tsx'), 'utf8');
  assert.match(aviateSrc, /No agency frequency for this profile/);
});

test('Part A.2: saved profiles with no active version never silently fall back to Recreational', () => {
  const docWithInactiveUserProfile = P.starterDoc();
  docWithInactiveUserProfile.profiles[0].reoc = 'Example Air Ops';
  docWithInactiveUserProfile.activeVersionId = null;

  const res = P.resolveOperatingSource({
    profilesDoc: docWithInactiveUserProfile,
    savedSource: 'recreational',
    savedExplicit: false,
    hideDemo: false,
    starterNoticeDismissed: false,
  });
  assert.equal(res.source, 'reoc', 'must stay on My ReOC so Aviate shows "No profile in use. Choose one."');
  assert.equal(res.showStarterNotice, false);

  // Brand-new install (0 profiles) still defaults to Recreational
  const fresh = P.resolveOperatingSource({
    profilesDoc: P.emptyProfilesDoc(),
    savedSource: 'recreational',
    savedExplicit: false,
    hideDemo: false,
    starterNoticeDismissed: false,
  });
  assert.equal(fresh.source, 'recreational');
});

test('Part A.3: confirming Use version switches operating source to My ReOC and says so', () => {
  const mgr = fs.readFileSync(path.join(root, 'components/ProfileManager.tsx'), 'utf8');
  assert.match(mgr, /Switched to My ReOC profile\./);
  assert.match(mgr, /setUi\(\{\s*operatingSource:\s*'reoc',\s*operatingSourceExplicit:\s*true\s*\}\)/);
});

test('Part A.4: no screen reads ui.operatingSource directly outside SourceChooser', () => {
  const dirs = ['app', 'components'];
  const hits = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const rel = path.relative(root, full);
        if (rel === 'components/SourceChooser.tsx') continue;
        const src = fs.readFileSync(full, 'utf8');
        if (/\.operatingSource\b/.test(src)) hits.push(rel);
      }
    }
  }
  for (const d of dirs) walk(path.join(root, d));
  assert.deepEqual(hits, [], `Direct ui.operatingSource reads found in: ${hits.join(', ')}`);
});

test('Part A.5: agency frequencies block writes on failed read or invalid saved entry, preserve raw storage, and recover on reload', async () => {
  // Case 1: storage read throws
  const kvErr = makeKv({ [AGENCY_FREQUENCIES_KEY]: '{"version":1,"entries":[]}' });
  kvErr.failRead = true;
  const sErr = createAgencyFrequencyStore(kvErr);
  await sErr.ready;
  assert.equal(sErr.get().readBlocked, true);
  const addBlocked = await sErr.add({
    name: 'Test', type: 'fctaf', value: '126.7', areaOrScope: '', whenToUse: '',
    sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '', operatorScope: ALL_PROFILES_SCOPE,
  });
  assert.equal(addBlocked.ok, false);
  assert.equal(kvErr.writes, 0, 'blocked store must never overwrite storage');

  kvErr.failRead = false;
  await sErr.reload();
  assert.equal(sErr.get().readBlocked, false);

  // Case 2: one invalid entry in saved list blocks writes and preserves original JSON
  const rawCorrupt = JSON.stringify({
    version: 1,
    entries: [
      sampleFreq({ id: 'good-1' }),
      { id: 'bad-1', name: 'Broken', type: 'fctaf', value: '999.999' },
    ],
  });
  const kvBad = makeKv({ [AGENCY_FREQUENCIES_KEY]: rawCorrupt });
  const sBad = createAgencyFrequencyStore(kvBad);
  await sBad.ready;
  assert.equal(sBad.get().readBlocked, true);
  assert.equal((await sBad.remove('good-1')).ok, false);
  assert.equal(kvBad.map.get(AGENCY_FREQUENCIES_KEY), rawCorrupt);
  assert.equal(kvBad.writes, 0);
});

test('Part A.6: adding, duplicating, or importing the 101st frequency is refused with a clear message', async () => {
  const full = Array.from({ length: MAX_AGENCY_FREQUENCIES }, (_, i) =>
    sampleFreq({ id: `f-${i}`, name: `Channel ${i}`, type: 'agency_radio', value: `Ch ${i}` }),
  );
  const kv = makeKv({ [AGENCY_FREQUENCIES_KEY]: JSON.stringify({ version: 1, entries: full }) });
  const store = createAgencyFrequencyStore(kv);
  await store.ready;
  assert.equal(store.get().entries.length, MAX_AGENCY_FREQUENCIES);

  const add101 = await store.add({
    name: '101st', type: 'agency_radio', value: 'Ch 101', areaOrScope: '', whenToUse: '',
    sourceKind: 'user', sourceLabel: '', sourcePage: '', dateChecked: '', operatorScope: ALL_PROFILES_SCOPE,
  });
  assert.equal(add101.ok, false);
  assert.match(add101.error, /100/);

  const dup101 = await store.duplicate('f-0');
  assert.equal(dup101.ok, false);
  assert.match(dup101.error, /100/);

  const imp101 = await store.importEntries([sampleFreq({ id: 'new-101', name: 'Imported 101', type: 'agency_radio', value: 'Imp 101' })]);
  assert.equal(imp101.ok, false);
  assert.match(imp101.error, /100/);
  assert.equal(store.get().entries.length, MAX_AGENCY_FREQUENCIES);
});

test('Part A.7: CASA non-controlled airport and HLS rule matches exact verified wording', () => {
  const expected =
    'Non-controlled airports (within 5.5 km) and helicopter landing sites (within 1.4 km): you can fly there, but if you become aware of a crewed aircraft, do not launch, move clear of its path and land as soon as you safely can.';
  assert.equal(CASA_BASICS.rules[CASA_BASICS.rules.length - 1], expected);
});

// --- PART B TESTS ---

test('Part B: /map redirects to /navigate and /airport-frequencies redirects to /comms while preserving params', () => {
  const mapRedirect = fs.readFileSync(path.join(root, 'app/(tabs)/map.tsx'), 'utf8');
  assert.match(mapRedirect, /useLocalSearchParams/);
  assert.match(mapRedirect, /<Redirect\s+href=\{\{\s*pathname:\s*'\/navigate',\s*params\s*\}\}\s*\/>/);

  const afRedirect = fs.readFileSync(path.join(root, 'app/airport-frequencies.tsx'), 'utf8');
  assert.match(afRedirect, /useLocalSearchParams/);
  assert.match(afRedirect, /<Redirect\s+href=\{\{\s*pathname:\s*'\/comms',\s*params\s*\}\}\s*\/>/);
});

test('Part B: shared position marks entries old after 10 minutes and never relabels an old position as current', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const freshPos = { latitude: -33.8688, longitude: 151.2093, source: 'gps', accuracyM: 8, capturedAt: new Date(now - 4 * 60_000).toISOString() };
  const exactTenMin = { ...freshPos, capturedAt: new Date(now - POSITION_STALE_MS).toISOString() };
  const oldMapPos = { latitude: -34.0, longitude: 150.5, source: 'map', accuracyM: null, capturedAt: new Date(now - 25 * 60_000).toISOString() };

  assert.equal(isPositionOld(freshPos, now), false);
  assert.equal(isPositionOld(exactTenMin, now), true);
  assert.equal(isPositionOld(oldMapPos, now), true);

  const sFresh = formatPositionSummary(freshPos, now);
  assert.equal(sFresh.sourceLabel, 'GPS');
  assert.equal(sFresh.accuracyLabel, '±8 m');
  assert.equal(sFresh.old, false);

  const sOld = formatPositionSummary(oldMapPos, now);
  assert.equal(sOld.sourceLabel, 'Map');
  assert.equal(sOld.old, true);
  assert.match(sOld.ageLabel, /^Old/);
});

test('Part B: tool session store keeps entries across screen navigation and clears NOTAM/MET text', () => {
  const session = createToolSessionStore();
  session.patch({ notamInput: 'A1234/26 NOTAMN', metInput: 'TAF YSSY 220000Z', windLimit: '12', windCurrent: '9', distanceInput: '10', distanceUnit: 'nm' });
  // Simulate leaving and returning to another screen reading the same store
  const snapshot = session.get();
  assert.equal(snapshot.notamInput, 'A1234/26 NOTAMN');
  assert.equal(snapshot.metInput, 'TAF YSSY 220000Z');
  assert.equal(snapshot.windLimit, '12');
  assert.equal(snapshot.distanceUnit, 'nm');
  // Clearing NOTAM leaves other tools intact
  session.patch({ notamInput: '' });
  assert.equal(session.get().notamInput, '');
  assert.equal(session.get().metInput, 'TAF YSSY 220000Z');
});

test('Part B: PriorityRail removed from tabs, Crew setting lives only in Settings → Display, Quick Reference has no duplicate scripts', () => {
  for (const tab of ['index.tsx', 'navigate.tsx', 'comms.tsx', 'tools.tsx', 'settings.tsx']) {
    const src = fs.readFileSync(path.join(root, 'app/(tabs)', tab), 'utf8');
    assert.doesNotMatch(src, /PriorityRail/, `${tab} must not render PriorityRail`);
  }
  assert.match(fs.readFileSync(path.join(root, 'app/settings-display.tsx'), 'utf8'), /Crew priority order/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app/(tabs)/settings.tsx'), 'utf8'), /Crew priority order/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app/quick-reference.tsx'), 'utf8'), /SAMPLE_RADIO_SCRIPTS/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app/(tabs)/navigate.tsx'), 'utf8'), /FrequencyLookup/);
});
