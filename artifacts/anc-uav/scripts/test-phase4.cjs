// Phase 4 tests: Part A fixes (stack routes /library and /map, UavWeather shared GPS, PriorityRail removed,
// real route resolution for every Tools/Settings link and redirects) and Part B (Traffic screen, procedure store
// confirmation/VLOS-EVLOS isolation/readBlocked protection, area lookup gating & FL grouping, ?sc= deep link,
// Simple/Full view defaults).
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
  if (name === 'react') return { useSyncExternalStore: () => null };
  return originalLoad.call(this, name, ...args);
};

const {
  FLIGHT_PROCEDURES_KEY,
  confirmedProceduresForVersion,
  createFlightProcedureStore,
  resolveTrafficContent,
} = require('../lib/flight-procedures.ts');
const { resolveViewMode } = require('../lib/ui-store.ts');
const { CASA_BASICS } = require('../data/casa-basics.ts');
const { DEMO_BANNER_TEXT } = require('../data/demo-reoc.ts');
const { SAMPLE_RADIO_SCRIPTS } = require('../data/general-reference.ts');

Module._load = originalLoad;

function makeKv(init = {}) {
  const map = new Map(Object.entries(init));
  const kv = {
    map,
    failRead: false,
    writes: 0,
    async getItem(k) {
      if (kv.failRead) throw new Error('read error');
      return map.has(k) ? map.get(k) : null;
    },
    async setItem(k, v) {
      kv.writes += 1;
      map.set(k, v);
    },
  };
  return kv;
}

const sampleProfile = {
  profile: { id: 'p1', reoc: 'Example Air Ops', name: 'VLOS Standard', versions: [] },
  version: {
    id: 'v1',
    label: '2.0',
    operationType: 'VLOS',
    customOperation: '',
    manual: 'Ops Manual',
    limits: { maxHeightM: 120, peopleM: 30, verticalFt: 500, horizontalM: 500 },
    aircraft: [],
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
};

const proc = (overrides = {}) => ({
  id: 'proc-1',
  profileId: 'p1',
  versionId: 'v1',
  situation: 'crewed_aircraft_nearby',
  operationType: 'VLOS',
  exactWording: 'Descend immediately below 30 m AGL and land clear of crewed aircraft track.',
  document: 'Ops Manual',
  version: '2.0',
  page: '42',
  dateConfirmed: '2026-12-22',
  confirmed: true,
  createdAt: '2026-12-22T00:00:00.000Z',
  updatedAt: '2026-12-22T00:00:00.000Z',
  ...overrides,
});

// --- PART A: REAL ROUTE RESOLUTION & FIXES ---

test('Part A: /library and /map are ordinary stack routes (not hidden tabs) and every Tools, Settings, and redirect link resolves to its real screen', () => {
  const tabsLayout = fs.readFileSync(path.join(root, 'app/(tabs)/_layout.tsx'), 'utf8');
  const rootLayout = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8');

  assert.equal(fs.existsSync(path.join(root, 'app/(tabs)/library.tsx')), false, 'library.tsx must not be inside (tabs)');
  assert.equal(fs.existsSync(path.join(root, 'app/(tabs)/map.tsx')), false, 'map.tsx must not be inside (tabs)');
  assert.equal(fs.existsSync(path.join(root, 'app/library.tsx')), true, 'app/library.tsx stack route must exist');
  assert.equal(fs.existsSync(path.join(root, 'app/map.tsx')), true, 'app/map.tsx stack redirect must exist');
  assert.doesNotMatch(tabsLayout, /href:\s*null/, 'no hidden href:null tab routes should remain in (tabs)');
  assert.match(rootLayout, /name="library"/);
  assert.match(rootLayout, /name="map"/);
  assert.match(rootLayout, /name="traffic"/);
  assert.match(rootLayout, /name="weather"/);

  // Every route linked from Tools, Settings, Data and storage, and retired redirects must exist as a real file + registered screen
  const expectedStackRoutes = [
    'tool-notam', 'tool-met', 'tool-distance-bearing', 'tool-aerodrome', 'tool-wind',
    'quick-reference', 'checklists', 'library',
    'settings-how-i-fly', 'settings-profiles', 'agency-frequencies', 'settings-contacts',
    'settings-display', 'settings-data', 'privacy', 'map', 'airport-frequencies', 'traffic', 'weather',
  ];
  for (const name of expectedStackRoutes) {
    assert.equal(fs.existsSync(path.join(root, 'app', `${name}.tsx`)), true, `Missing app/${name}.tsx`);
    assert.match(rootLayout, new RegExp(`name="${name}"`), `Missing Stack.Screen registration for ${name}`);
  }

  // Verify redirect components pass through query params verbatim
  const mapSrc = fs.readFileSync(path.join(root, 'app/map.tsx'), 'utf8');
  assert.match(mapSrc, /useLocalSearchParams/);
  assert.match(mapSrc, /pathname:\s*'\/navigate',\s*params/);

  const afSrc = fs.readFileSync(path.join(root, 'app/airport-frequencies.tsx'), 'utf8');
  assert.match(afSrc, /useLocalSearchParams/);
  assert.match(afSrc, /pathname:\s*'\/comms',\s*params/);

  // Verify CommunityFrequencies & FrequencyLookup point directly to /navigate (not /map)
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'components/CommunityFrequencies.tsx'), 'utf8'), /\/map/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'components/FrequencyLookup.tsx'), 'utf8'), /\/map/);

  // Verify UavWeather uses shared requestOneTimeGpsPosition and not direct getCurrentPosition
  const weatherSrc = fs.readFileSync(path.join(root, 'components/UavWeather.tsx'), 'utf8');
  assert.match(weatherSrc, /requestOneTimeGpsPosition/);
  assert.doesNotMatch(weatherSrc, /getCurrentPositionAsync|navigator\.geolocation\.getCurrentPosition/);
});

// --- PART B: TRAFFIC SCREEN, PROCEDURES, AREA GATING, ?sc= LINK, SIMPLE/FULL ---

test('Part B: Traffic screen under Recreational, Demo, and My ReOC profile (with and without recorded procedures)', () => {
  // Recreational: CASA wording, NO script, link to Comms
  const rec = resolveTrafficContent({ source: 'recreational', activeProfile: null, entries: [] });
  assert.equal(rec.actionText, CASA_BASICS.crewedAircraftNearby);
  assert.equal(rec.script, null, 'Recreational must not show a radio script');
  assert.equal(rec.linkToCommsInstead, true);
  assert.equal(rec.notRecordedFromManual, false);

  // Demo: DEMO banner + demo procedure + demo script
  const demo = resolveTrafficContent({ source: 'demo', activeProfile: null, entries: [] });
  assert.equal(demo.demoBanner, DEMO_BANNER_TEXT);
  assert.ok(demo.script && demo.script.isSample);
  assert.equal(demo.linkToCommsInstead, false);

  // ReOC WITHOUT recorded procedures: explicit "Not recorded from your manual" + CASA general rule (never silent fallback)
  const reocNone = resolveTrafficContent({ source: 'reoc', activeProfile: sampleProfile, entries: [] });
  assert.equal(reocNone.notRecordedFromManual, true);
  assert.match(reocNone.sourceLine, /Not recorded from your manual/);
  assert.equal(reocNone.secondaryLabel, 'CASA general rule');
  assert.equal(reocNone.actionText, CASA_BASICS.crewedAircraftNearby);
  assert.ok(reocNone.script && reocNone.script.isSample);

  // ReOC WITH confirmed procedures: exact manual wording and confirmed script
  const confirmedList = [
    proc(),
    proc({ id: 'proc-2', situation: 'traffic_avoidance_script', exactWording: 'ALL STATIONS [LOCATION], [CALLSIGN] LANDING NOW.' }),
  ];
  const reocWith = resolveTrafficContent({ source: 'reoc', activeProfile: sampleProfile, entries: confirmedList });
  assert.equal(reocWith.notRecordedFromManual, false);
  assert.equal(reocWith.actionText, confirmedList[0].exactWording);
  assert.equal(reocWith.script.isSample, false);
  assert.equal(reocWith.script.template, confirmedList[1].exactWording);
});

test('Part B: unconfirmed wording never reaches a flying screen', () => {
  const unconfirmed = [
    proc({ id: 'draft-1', confirmed: false, exactWording: 'UNCONFIRMED DRAFT WORDING' }),
    proc({ id: 'draft-2', situation: 'traffic_avoidance_script', confirmed: false, exactWording: 'UNCONFIRMED SCRIPT' }),
  ];
  assert.equal(confirmedProceduresForVersion(unconfirmed, 'p1', 'v1', 'VLOS').length, 0);
  const res = resolveTrafficContent({ source: 'reoc', activeProfile: sampleProfile, entries: unconfirmed });
  assert.equal(res.notRecordedFromManual, true);
  assert.notEqual(res.actionText, 'UNCONFIRMED DRAFT WORDING');
  assert.equal(res.script.isSample, true);
});

test('Part B: EVLOS procedure never shows on a VLOS profile', () => {
  const evlosOnly = [proc({ id: 'evlos-1', operationType: 'EVLOS', exactWording: 'EVLOS ONLY ACTION' })];
  assert.equal(confirmedProceduresForVersion(evlosOnly, 'p1', 'v1', 'VLOS').length, 0);
  assert.equal(confirmedProceduresForVersion(evlosOnly, 'p1', 'v1', 'EVLOS').length, 1);

  const res = resolveTrafficContent({ source: 'reoc', activeProfile: sampleProfile, entries: evlosOnly });
  assert.equal(res.notRecordedFromManual, true, 'VLOS profile must not display EVLOS procedure');
  assert.notEqual(res.actionText, 'EVLOS ONLY ACTION');
});

test('Part B: FrequencyLookup shows no area records without a position or search, and groups FL records separately', () => {
  const lookupSrc = fs.readFileSync(path.join(root, 'components/FrequencyLookup.tsx'), 'utf8');
  assert.match(lookupSrc, /if \(!params\.hasPosition && !q\)/);
  assert.match(lookupSrc, /area-lookup-gated/);
  assert.match(lookupSrc, /Flight-level records \(starting at FL\)/);
  assert.match(lookupSrc, /area-lookup-show-more/);
  assert.match(lookupSrc, /freq-details-/);
});

test('Part B: ?sc= link opens Comms on Scripts tab with the requested script visible', () => {
  const commsSrc = fs.readFileSync(path.join(root, 'app/(tabs)/comms.tsx'), 'utf8');
  assert.match(commsSrc, /const activeTab: CommsTabMode = sc \? 'scripts' : session\.commsTab;/);
  assert.match(commsSrc, /<RadioScripts forcedScriptId=\{sc\} \/>/);
  const scriptsSrc = fs.readFileSync(path.join(root, 'components/RadioScripts.tsx'), 'utf8');
  assert.match(scriptsSrc, /forcedScriptId \?\? \(/);
  assert.ok(SAMPLE_RADIO_SCRIPTS.some((s) => s.id === 'air'));
});

test('Part B: old installs start in Full view, new Recreational installs start in Simple, and explicit user choice persists', () => {
  // Brand-new install on Recreational => Simple
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: false, operatingSource: 'recreational', existingInstall: false, hasSavedProfiles: false }),
    'simple',
  );
  // New install on Demo or ReOC => Full
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: false, operatingSource: 'demo', existingInstall: false, hasSavedProfiles: false }),
    'full',
  );
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: false, operatingSource: 'reoc', existingInstall: false, hasSavedProfiles: false }),
    'full',
  );
  // Old/existing install => Full
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: false, operatingSource: 'recreational', existingInstall: true, hasSavedProfiles: false }),
    'full',
  );
  // Existing install with saved profiles => Full
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: false, operatingSource: 'recreational', existingInstall: false, hasSavedProfiles: true }),
    'full',
  );
  // Explicit user choice stays kept
  assert.equal(
    resolveViewMode({ savedViewMode: 'simple', savedViewModeExplicit: true, operatingSource: 'reoc', existingInstall: true, hasSavedProfiles: true }),
    'simple',
  );
});

test('Part B: unreadable procedure store blocks writes, preserves original raw storage, and recovers on reload', async () => {
  const rawCorrupt = '{"version":1,"entries":[{"id":"bad","situation":"invalid"}]}';
  const kv = makeKv({ [FLIGHT_PROCEDURES_KEY]: rawCorrupt });
  const store = createFlightProcedureStore(kv);
  await store.ready;
  assert.equal(store.get().readBlocked, true);

  const addRes = await store.add({
    profileId: 'p1', versionId: 'v1', situation: 'crewed_aircraft_nearby', operationType: 'VLOS',
    exactWording: 'Land now', document: 'Manual', version: '1', page: '1', dateConfirmed: '2026-12-22', confirmed: true,
  });
  assert.equal(addRes.ok, false);
  assert.equal(kv.writes, 0, 'blocked procedure store must never overwrite storage');
  assert.equal(kv.map.get(FLIGHT_PROCEDURES_KEY), rawCorrupt);

  // Also test read exception + recovery on reload
  const kvErr = makeKv({ [FLIGHT_PROCEDURES_KEY]: JSON.stringify({ version: 1, entries: [proc()] }) });
  kvErr.failRead = true;
  const sErr = createFlightProcedureStore(kvErr);
  await sErr.ready;
  assert.equal(sErr.get().readBlocked, true);
  kvErr.failRead = false;
  await sErr.reload();
  assert.equal(sErr.get().readBlocked, false);
  assert.equal(sErr.get().entries.length, 1);
});
