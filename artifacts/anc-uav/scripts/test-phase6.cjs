#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(ROOT, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function loadTs(relPath, mocks = {}) {
  const full = path.join(ROOT, relPath);
  const src = fs.readFileSync(full, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: full,
  }).outputText;

  const mod = { exports: {} };
  const localRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) return mocks[spec];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const base = path.resolve(path.dirname(full), spec);
      for (const ext of ['.ts', '.tsx', '.js', '.cjs']) {
        if (fs.existsSync(base + ext)) {
          return loadTs(path.relative(ROOT, base + ext), mocks);
        }
      }
    }
    return require(spec);
  };

  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, full, path.dirname(full));
  return mod.exports;
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// =========================================================================
// A1. Consistent fixed top-left Back bar on every pushed route
// =========================================================================
test('A1: FixedBackBar and Screen put fixed Back outside scroll (>=48x48, arrow + Back)', () => {
  const fk = read('components/FieldKit.tsx');
  assert.match(fk, /export function FixedBackBar/);
  assert.match(fk, /minHeight:\s*48/);
  assert.match(fk, /minWidth:\s*48/);
  assert.match(fk, />\s*Back\s*<\/Text>/);
  // FixedBackBar is rendered BEFORE {scroll} inside Screen's KeyboardAvoidingView
  const barIdx = fk.indexOf('<FixedBackBar');
  const scrollSlotIdx = fk.indexOf('{scroll}', barIdx);
  assert.ok(barIdx > 0 && scrollSlotIdx > barIdx, 'FixedBackBar must be outside/above ScrollView');
  assert.match(fk, /footer\s*\?/);
});

test('A1: Every pushed route uses Screen with back or FixedBackBar (redirects excluded)', () => {
  const appDir = path.join(ROOT, 'app');
  const files = fs.readdirSync(appDir).filter((f) => f.endsWith('.tsx'));
  const ignored = new Set(['_layout.tsx', '+not-found.tsx']);
  for (const file of files) {
    if (ignored.has(file)) continue;
    const src = read(path.join('app', file));
    if (/<Redirect\s+href=/.test(src)) continue; // redirect stub
    const hasScreenBack = /<Screen[\s\S]*?\bback\b/.test(src);
    const hasFixedBack = /<FixedBackBar\b/.test(src);
    assert.ok(hasScreenBack || hasFixedBack, `Pushed route app/${file} is missing shared fixed Back`);
  }
});

test('A1: Traffic keeps fixed Close bar at bottom AND has fixed top-left FixedBackBar', () => {
  const traffic = read('app/traffic.tsx');
  assert.match(traffic, /<FixedBackBar\b/);
  assert.match(traffic, /testID="traffic-close"/);
});

test('A1: import-manual and setup-profile have no bottom Back buttons, wire onBack + footer + scroll-to-top', () => {
  for (const rel of ['app/import-manual.tsx', 'app/setup-profile.tsx']) {
    const src = read(rel);
    assert.doesNotMatch(src, /label="Back"/, `${rel} must not contain bottom Back buttons`);
    assert.match(src, /onBack=\{/, `${rel} must pass onBack to Screen`);
    assert.match(src, /footer=\{/, `${rel} must pass pinned footer to Screen`);
    assert.match(src, /scrollRef=\{scrollRef\}/, `${rel} must pass scrollRef to Screen`);
    assert.match(src, /scrollTo\?\.\(\{\s*y:\s*0/, `${rel} must scroll to top on step change`);
  }
});

// =========================================================================
// A2. Shared CheckRow (>=56pt row, >=32x32pt box, >=17pt label, VoiceOver)
// =========================================================================
test('A2: CheckRow enforces >=56pt row, >=32x32pt checkbox/radio, >=17pt label, VoiceOver roles', () => {
  const fk = read('components/FieldKit.tsx');
  assert.match(fk, /export function CheckRow/);
  assert.match(fk, /minHeight:\s*56/);
  assert.match(fk, /width:\s*34/);
  assert.match(fk, /height:\s*34/);
  assert.match(fk, /ui\.fs\(17\)/);
  assert.match(fk, /accessibilityRole=\{isRadio \? 'radio' : 'checkbox'\}/);
  assert.match(fk, /accessibilityState=\{\{\s*checked,\s*disabled\s*\}\}/);
});

test('A2: No small KEEP/SKIP/REQUIRED/CONFIRMED/CHECKED/DRAFT/COPY badges used as controls anywhere', () => {
  const dirs = ['app', 'components'];
  const badInteractiveBadge = /<Pressable[\s\S]{0,350}<Badge[^>]*>[^<]*(?:KEEP|SKIP|REQUIRED|CHECKED|DRAFT|COPY)[^<]*<\/Badge>/;
  for (const dir of dirs) {
    const fullDir = path.join(ROOT, dir);
    for (const file of fs.readdirSync(fullDir)) {
      if (!file.endsWith('.tsx')) continue;
      const src = read(path.join(dir, file));
      assert.doesNotMatch(src, badInteractiveBadge, `Found interactive badge-as-control in ${dir}/${file}`);
    }
  }
});

test('A2: import-manual shows group counts and pre-save ticked summary', () => {
  const src = read('app/import-manual.tsx');
  assert.match(src, /Contacts: \$\{keptContactsCount\} of \$\{totalContactsCount\} kept/);
  assert.match(src, /testID="import-pre-save-summary"/);
  assert.match(src, /Ready to save/);
  assert.match(src, /Lines removed as page headers/);
  assert.match(src, /Possible matches/);
});

// =========================================================================
// B1-B5. Manual extraction fixes on invented untidy fixtures
// =========================================================================
const suggestionsMod = loadTs('lib/manual-suggestions.ts');

test('B1: Repeated last step at foot of two pages is NEVER stripped; true running header IS stripped & recorded', () => {
  const pages = [
    {
      pageNumber: 1,
      text: [
        'ACME RPAS OPERATIONS MANUAL',
        '1. GENERAL',
        'Standard flight information for testing.',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      text: [
        'ACME RPAS OPERATIONS MANUAL',
        'G - EVLOS OPERATIONS',
        '2.1 LOSS OF CONTROL LINK',
        '1. Attempt to regain control link immediately.',
        '2. Notify the visual observer of link status.',
        '3. Monitor telemetry and return-to-home activation.',
        '4. Clear the landing area of personnel.',
        '5. Land the aircraft immediately.',
      ].join('\n'),
    },
    {
      pageNumber: 3,
      text: [
        'ACME RPAS OPERATIONS MANUAL',
        '2.2 LOSS OF RADIO COMMUNICATIONS',
        '1. Check radio volume and channel selection.',
        '2. Attempt backup communication with observer.',
        '3. Hold position clear of crewed traffic.',
        '4. Recall the aircraft to home point.',
        '5. Land the aircraft immediately.',
      ].join('\n'),
    },
    {
      pageNumber: 4,
      text: [
        'ACME RPAS OPERATIONS MANUAL',
        '3. POST FLIGHT',
        'Complete post-flight logbook entry.',
      ].join('\n'),
    },
  ];

  const procs = suggestionsMod.extractProcedureSuggestions(pages, 'ACME RPAS Manual', 'doc-b1');
  assert.equal(procs.length, 2, 'Expected both procedures extracted');
  for (const p of procs) {
    assert.ok(
      p.exactWording.includes('5. Land the aircraft immediately.'),
      `Final step was wrongly stripped from ${p.heading}`,
    );
    assert.ok(
      !p.exactWording.includes('ACME RPAS OPERATIONS MANUAL'),
      `True running header was not stripped from ${p.heading}`,
    );
    assert.ok(
      Array.isArray(p.strippedHeaderLines) && p.strippedHeaderLines.includes('ACME RPAS OPERATIONS MANUAL'),
      `Stripped running header not recorded on ${p.heading}`,
    );
  }
});

test('B2: "Issue broadcast" is NEVER stripped by isStaticFooterOrHeader; "Issue 2" and "Rev 1.4" ARE stripped', () => {
  const pages = [
    {
      pageNumber: 10,
      text: [
        '3.1 CREWED AIRCRAFT NEARBY',
        '1. Descend immediately below 30 metres AGL.',
        'Issue broadcast',
        '2. Hold clear until the crewed aircraft has departed.',
        'Issue 2',
        'Rev 1.4',
      ].join('\n'),
    },
  ];
  const procs = suggestionsMod.extractProcedureSuggestions(pages, 'Test Manual', 'doc-b2');
  assert.equal(procs.length, 1);
  assert.ok(procs[0].exactWording.includes('Issue broadcast'), '"Issue broadcast" must be kept');
  assert.ok(!procs[0].exactWording.includes('Issue 2'), '"Issue 2" must be stripped');
  assert.ok(!procs[0].exactWording.includes('Rev 1.4'), '"Rev 1.4" must be stripped');
});

test('B3: "3 NIGHT OPERATIONS" after numbered list ends the block without breaking title-case step 3', () => {
  const pages = [
    {
      pageNumber: 12,
      text: [
        '2.4 FLY AWAY PROCEDURE',
        '1. Switch flight mode to manual if responsive.',
        '2. Alert all crew and ground observers.',
        '3. Move the aircraft back to VLOS and Land Immediately.',
        '3 NIGHT OPERATIONS',
        'Night flights require anti-collision lighting visible from 3 NM.',
      ].join('\n'),
    },
  ];
  const procs = suggestionsMod.extractProcedureSuggestions(pages, 'Test Manual', 'doc-b3');
  assert.equal(procs.length, 1);
  assert.ok(procs[0].exactWording.includes('3. Move the aircraft back to VLOS and Land Immediately.'));
  assert.ok(!procs[0].exactWording.includes('3 NIGHT OPERATIONS'), '"3 NIGHT OPERATIONS" must end the block');
  assert.ok(!procs[0].exactWording.includes('anti-collision lighting'), 'Following section body must not be absorbed');
});

test('B4: Step directly after heading never replaces heading; embedded second emergency is flagged', () => {
  const pages = [
    {
      pageNumber: 15,
      text: [
        'LOSS OF LINK WHEN EVLOS',
        'If link loss occurs, immediately hold hover and confirm RTH triggers.',
        'Notify the observer to maintain sight of the RPAS.',
        'Observer loss of flight data during EVLOS requires immediate verbal relay.',
        'Land as soon as safe and log the occurrence.',
      ].join('\n'),
    },
  ];
  const procs = suggestionsMod.extractProcedureSuggestions(pages, 'Test Manual', 'doc-b4');
  assert.equal(procs.length, 1);
  assert.equal(procs[0].heading, 'LOSS OF LINK WHEN EVLOS', 'Real heading must not be replaced by first step');
  assert.ok(procs[0].exactWording.includes('If link loss occurs, immediately hold hover'));
  assert.equal(procs[0].mayContainMultipleProcedures, true, 'Embedded second emergency must be flagged');
  assert.match(procs[0].incompleteReason || '', /more than one procedure/i);
});

test('B5: Abbreviation lists, contents pages, and training syllabuses are not suggested as likely procedures', () => {
  const pages = [
    {
      pageNumber: 1,
      text: [
        'TABLE OF CONTENTS',
        '1.1 General Operations .................... 4',
        '2.1 Lost Link Procedure ................... 12',
        '2.2 Crewed Aircraft Nearby ................ 14',
        '3.1 Training Syllabus ..................... 20',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      text: [
        'ABBREVIATIONS',
        'AGL Above Ground Level',
        'CPA Conventionally Piloted Aircraft',
        'EVLOS Extended Visual Line of Sight',
        'VLOS Visual Line of Sight',
      ].join('\n'),
    },
    {
      pageNumber: 20,
      text: [
        'TRAINING SYLLABUS',
        'PRACTICAL ASSESSMENT CHECKLIST',
        'Lost link',
        'Trainee must demonstrate recovery action. Pass / Fail: [ ]',
      ].join('\n'),
    },
  ];
  const procs = suggestionsMod.extractProcedureSuggestions(pages, 'Test Manual', 'doc-b5');
  assert.equal(procs.length, 0, `Expected 0 suggestions from TOC/abbreviations/syllabus, got ${procs.length}`);
});

// =========================================================================
// B6. Local calendar dates at 07:00 in Sydney (UTC+11)
// =========================================================================
test('B6: No toISOString().slice(0, 10) remains in app/, components/, or lib/', () => {
  for (const dir of ['app', 'components', 'lib']) {
    const fullDir = path.join(ROOT, dir);
    for (const file of fs.readdirSync(fullDir)) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      if (dir === 'lib' && file === 'local-date.ts') continue;
      const src = read(path.join(dir, file));
      assert.doesNotMatch(src, /toISOString\(\)\.slice\(0,\s*10\)/, `Found UTC date slice in ${dir}/${file}`);
    }
  }
});

test('B6: Local date at 07:00 Sydney (20:00Z previous UTC day) returns Sydney date and expires correctly', () => {
  const out = execFileSync(
    process.execPath,
    [
      '-e',
      `
      const ts = require('typescript');
      const fs = require('fs');
      const path = require('path');
      function load(rel) {
        const full = path.join(${JSON.stringify(ROOT)}, rel);
        const out = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
        }).outputText;
        const m = { exports: {} };
        const req = (s) => s === './ui-store' ? { cleanDialString: () => null, isEmergencyDialString: () => false } : require(s);
        new Function('exports', 'require', 'module', out)(m.exports, req, m);
        return m.exports;
      }
      const { getLocalDateIso, getLocalDateOffsetIso } = load('lib/local-date.ts');
      const { approvalExpiryStatus } = load('lib/reoc-records.ts');
      // 2026-12-22T20:00:00Z is 2026-12-23 07:00:00 AEDT (UTC+11) in Australia/Sydney
      const sydney7am = new Date('2026-12-22T20:00:00Z');
      console.log(JSON.stringify({
        local: getLocalDateIso(sydney7am),
        yesterday: getLocalDateOffsetIso(-1, sydney7am),
        expiry: approvalExpiryStatus('22 Dec 2026', sydney7am).state,
      }));
      `,
    ],
    { env: { ...process.env, TZ: 'Australia/Sydney' }, encoding: 'utf8' },
  ).trim();
  const parsed = JSON.parse(out);
  assert.equal(parsed.local, '2026-12-23', 'At 07:00 Sydney, local date must be 2026-12-23 (not UTC 2026-12-22)');
  assert.equal(parsed.yesterday, '2026-12-22', 'Offset -1 day at 07:00 Sydney must be 2026-12-22');
  assert.equal(parsed.expiry, 'expired', '22 Dec 2026 must be expired at 07:00 Sydney on 23 Dec 2026');
});

// =========================================================================
// C. First-use intro: <=5 cards, shown once, preserves existing user, blocked storage
// =========================================================================
test('C: FirstUseIntro has <=5 cards, <=35 words per card, plain disclaimer, shown once & skips on blocked storage', () => {
  const introSrc = read('components/FirstUseIntro.tsx');
  assert.match(introSrc, /Reference only\. Not a clearance to fly\./);
  assert.match(introSrc, /accessibilityViewIsModal/);
  assert.match(introSrc, /isReduceMotionEnabled/);
  assert.match(introSrc, /testID="intro-skip"/);

  // Extract INTRO_CARDS and shouldShowFirstUseIntro directly by executing pure helpers
  const introMod = loadTs('components/FirstUseIntro.tsx', {
    'expo-router': { router: { navigate() {}, push() {} } },
    'react': { useEffect() {}, useState: (v) => [v, () => {}] },
    'react-native': {
      AccessibilityInfo: {},
      Image: () => null,
      Modal: () => null,
      Pressable: () => null,
      ScrollView: () => null,
      Text: () => null,
      View: () => null,
      useWindowDimensions: () => ({ width: 390, height: 844 }),
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
    '@/components/FieldKit': { ActionButton: () => null, CheckRow: () => null, DISPLAY: 'Inter' },
    '@/hooks/useColors': { useColors: () => ({}) },
    '@/hooks/useUi': { useUi: () => ({}) },
    '@/lib/agency-frequencies': { useAgencyFrequencies: () => ({ readBlocked: false }) },
    '@/lib/flight-procedures': { useFlightProcedures: () => ({ readBlocked: false }) },
    '@/lib/profile-store': { useProfiles: () => ({ doc: null, readBlocked: false }) },
    '@/lib/reoc-store': { useReocRecords: () => ({ readBlocked: false }) },
    '@/lib/ui-store': { setUi() {} },
  });

  assert.ok(introMod.INTRO_CARD_COUNT <= 5, `Expected <=5 cards, got ${introMod.INTRO_CARD_COUNT}`);
  for (const card of introMod.INTRO_CARDS) {
    const words = card.body.trim().split(/\s+/).length;
    assert.ok(words <= 35, `Card "${card.title}" has ${words} words (limit 35)`);
  }

  // Shown once on new or existing install before seen
  assert.equal(introMod.shouldShowFirstUseIntro({ uiHydrated: false, introSeen: false, storageBlocked: false }), false);
  assert.equal(introMod.shouldShowFirstUseIntro({ uiHydrated: true, introSeen: false, storageBlocked: false }), true);
  assert.equal(introMod.shouldShowFirstUseIntro({ uiHydrated: true, introSeen: true, storageBlocked: false }), false);
  // Never shown over storage read errors
  assert.equal(introMod.shouldShowFirstUseIntro({ uiHydrated: true, introSeen: false, storageBlocked: true }), false);

  // Replay available in Settings and Privacy
  assert.match(read('app/(tabs)/settings.tsx'), /introSeen:\s*false/);
  assert.match(read('app/privacy.tsx'), /introSeen:\s*false/);
});

test('C: ui-store defaults introSeen=false without changing existing operatingSource', () => {
  const uiStoreSrc = read('lib/ui-store.ts');
  assert.match(uiStoreSrc, /introSeen:\s*boolean/);
  assert.match(uiStoreSrc, /introSeen:\s*false/);
  assert.match(uiStoreSrc, /typeof r\.introSeen === 'boolean'/);
});

// =========================================================================
// D. Beta readiness (app.json, package.json, docs)
// =========================================================================
test('D: app.json has CFBundleDisplayName="ANC UAV", ITSAppUsesNonExemptEncryption=false, intact bundleId & full name', () => {
  const appJson = JSON.parse(read('app.json'));
  assert.equal(appJson.expo.name, 'Aviate.Navigate.Communicate (ANC UAV)');
  assert.equal(appJson.expo.ios.bundleIdentifier, 'au.replit.ancuav');
  assert.equal(appJson.expo.ios.infoPlist.CFBundleDisplayName, 'ANC UAV');
  assert.equal(appJson.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption, false);
  assert.match(appJson.expo.ios.infoPlist.NSLocationWhenInUseUsageDescription, /Open-Meteo/);
  assert.match(appJson.expo.ios.infoPlist.NSFaceIDUsageDescription, /Keychain/i);
});

test('D: Unused native packages removed; expo-router peer deps retained', () => {
  const pkg = JSON.parse(read('package.json'));
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const removed of ['expo-image-picker', 'expo-blur', 'expo-web-browser', 'expo-linear-gradient']) {
    assert.equal(allDeps[removed], undefined, `${removed} should be removed`);
  }
  assert.ok(allDeps['expo-glass-effect'], 'expo-glass-effect must be kept (required by expo-router)');
  assert.ok(allDeps['expo-symbols'], 'expo-symbols must be kept (required by expo-router)');
});

test('D: Privacy Policy, Support Guide, privacy.tsx, and TestFlight doc are synced with current app', () => {
  const docs = [
    fs.readFileSync(path.join(REPO_ROOT, 'Privacy/Privacy-Policy.md'), 'utf8'),
    fs.readFileSync(path.join(REPO_ROOT, 'Support/ANC-UAV-Support-Guide.md'), 'utf8'),
    read('app/privacy.tsx'),
    read('TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md'),
  ];
  for (const doc of docs) {
    assert.match(doc, /200 pages/i);
    assert.match(doc, /agency frequencies/i);
    assert.match(doc, /Demo ReOC/i);
    assert.match(doc, /five\b/i);
  }
});

console.log(`\nPhase 6 suite finished: ${passed} passed.`);
