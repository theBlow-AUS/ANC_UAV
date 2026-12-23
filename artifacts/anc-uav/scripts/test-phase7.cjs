#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(ROOT, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readRepo(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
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

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relLuminance(hexA);
  const l2 = relLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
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
// A1. Public privacy policy & in-app privacy screen contain no draft/publisher notes
// =========================================================================
test('A1: Privacy/Privacy-Policy.md has no draft or publisher/developer notes and covers recreational flyers', () => {
  const policy = readRepo('Privacy/Privacy-Policy.md');
  const forbidden = [
    /Publication status:/i,
    /This draft is based on/i,
    /Publisher check before public release/i,
    /## 10\.\s*App-store disclosure/i,
    /app source reviewed for this draft/i,
    /in this iteration/i,
    /still need to be checked/i,
  ];
  for (const rx of forbidden) {
    assert.doesNotMatch(policy, rx, `Privacy-Policy.md still matches forbidden draft pattern: ${rx}`);
  }
  assert.match(policy, /three decimal places/i);
  assert.match(policy, /api\.open-meteo\.com/);
  assert.match(policy, /support@ignisse\.app/);
  assert.match(policy, /Office of the Australian Information Commissioner/i);
  assert.match(policy, /recreational/i);
});

test('A1: app/privacy.tsx agrees with Privacy-Policy.md and has no prototype/draft notes', () => {
  const screen = read('app/privacy.tsx');
  assert.doesNotMatch(screen, /Not an App Store compliance certification/i);
  assert.doesNotMatch(screen, /Release checklist still required/i);
  assert.doesNotMatch(screen, /in this iteration/i);
  assert.doesNotMatch(screen, /current prototype/i);
  assert.match(screen, /recreational/i);
  assert.match(screen, /support@ignisse\.app/);
});

// =========================================================================
// A2 & A3. Intro order (1->2->3->4->5 for all three choices) & landscape layout
// =========================================================================
test('A2 & A3: Intro advances 1->2->3->4->5 and goes back one card at a time for all three choices', () => {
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
      useWindowDimensions: () => ({ width: 844, height: 390 }),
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

  for (const choice of ['fun', 'work_no_reoc', 'reoc']) {
    const forward = [0];
    let s = 0;
    for (let i = 0; i < 4; i += 1) {
      s = introMod.nextIntroStep(s, choice);
      forward.push(s);
    }
    assert.deepEqual(forward, [0, 1, 2, 3, 4], `Forward order broken for choice=${choice}`);

    const backward = [4];
    s = 4;
    for (let i = 0; i < 4; i += 1) {
      s = introMod.prevIntroStep(s, choice);
      backward.push(s);
    }
    assert.deepEqual(backward, [4, 3, 2, 1, 0], `Backward order broken for choice=${choice}`);
  }

  const introSrc = read('components/FirstUseIntro.tsx');
  assert.match(introSrc, /intro-card5-landscape-actions/);
  assert.match(introSrc, /intro-scroll-hint/);
});

// =========================================================================
// A4 & B7. Support guide & TestFlight docs synced with current app
// =========================================================================
test('A4 & B7: Support guide uses verified current paths/buttons and TestFlight doc reflects real-device testing', () => {
  const guide = readRepo('Support/ANC-UAV-Support-Guide.md');
  assert.doesNotMatch(guide, /Open \*\*Map\*\*/);
  assert.doesNotMatch(guide, /Map → Offline maps/);
  assert.doesNotMatch(guide, /Map → OpenAIP/);
  assert.doesNotMatch(guide, /Settings → Profiles → Manage/);
  assert.doesNotMatch(guide, /Use GPS for weather/);
  assert.match(guide, /Refresh forecast \(non-commercial\)/);
  assert.match(guide, /Replay welcome intro/);
  assert.match(guide, /Settings → Profiles and ReOC/);

  const tf = read('TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md');
  assert.doesNotMatch(tf, /no iOS build has been uploaded/i);
  assert.doesNotMatch(tf, /not yet tested on physical iPhone\/iPad hardware/i);
});

// =========================================================================
// A5. False procedure suggestions rejected while real procedures stay likely
// =========================================================================
const suggestionsMod = loadTs('lib/manual-suggestions.ts');

test('A5: Applicant guidance, Yes/No form lines, and sentence/diagram fragments are not marked likely', () => {
  const falsePages = [
    {
      pageNumber: 1,
      text: [
        '4.1 LOSS OF CONTROL LINK',
        'The applicant should detail the procedures that will be followed if control link is lost during flight.',
        'Include automatic return-to-home behaviour and observer actions.',
      ].join('\n'),
    },
    {
      pageNumber: 2,
      text: [
        'PRE-FLIGHT AUDIT FORM',
        'Crewed aircraft nearby procedure briefed',
        'Yes / No',
        'Battery voltage checked: Yes / No',
        'Date completed: __________',
      ].join('\n'),
    },
    {
      pageNumber: 3,
      text: [
        'RADIO DIAGRAM NOTES',
        '... equipped aircraft in the vicinity via the normal',
        'VHF Ch 1',
        'Observer',
        'Pilot',
      ].join('\n'),
    },
  ];
  const badProcs = suggestionsMod.extractProcedureSuggestions(falsePages, 'Sample Guidance', 'doc-a5-bad');
  const likelyBad = badProcs.filter((p) => p.confidence !== 'possible');
  assert.equal(likelyBad.length, 0, `Expected 0 likely false suggestions, got: ${JSON.stringify(likelyBad.map((p) => p.heading))}`);
});

test('A5: Real numbered, unnumbered, and multi-page procedures remain likely', () => {
  const realPages = [
    {
      pageNumber: 10,
      text: [
        'Helicopter entering operational area',
        '1. Immediately descend below 30 metres AGL and move clear of the flight path.',
        '2. Broadcast position and intention on the local CTAF.',
      ].join('\n'),
    },
    {
      pageNumber: 11,
      text: [
        '3. Hold clear on the ground until the helicopter has departed the area.',
        '4. Resume operations only when the area is confirmed clear.',
      ].join('\n'),
    },
  ];
  const realProcs = suggestionsMod.extractProcedureSuggestions(realPages, 'Sample Ops Manual', 'doc-a5-real');
  assert.equal(realProcs.length, 1);
  assert.equal(realProcs[0].confidence, 'likely');
  assert.ok(realProcs[0].exactWording.includes('1. Immediately descend'));
  assert.ok(realProcs[0].exactWording.includes('4. Resume operations'));
});

// =========================================================================
// B1. No fixed operational fontSize below 14 (map attribution 12 allowed)
// =========================================================================
test('B1: No fixed operational fontSize below 14 in app/ or components/', () => {
  const violations = [];
  for (const dir of ['app', 'components']) {
    const fullDir = path.join(ROOT, dir);
    for (const file of fs.readdirSync(fullDir)) {
      if (!file.endsWith('.tsx')) continue;
      const lines = read(path.join(dir, file)).split('\n');
      lines.forEach((line, idx) => {
        const m = line.match(/fontSize:\s*(\d+)/);
        if (!m) return;
        const size = Number(m[1]);
        if (size < 14 && !/attribution|ReferenceMap|OfflineMap/i.test(file + ' ' + line)) {
          violations.push(`${dir}/${file}:${idx + 1} has fixed fontSize: ${size}`);
        }
      });
    }
  }
  assert.deepEqual(violations, [], `Found fixed operational fontSize < 14:\n${violations.join('\n')}`);
});

// =========================================================================
// B2. Colour contrast of Day and Night theme pairs in constants/colors.ts
// =========================================================================
test('B2: Day & Night theme pairs meet >=4.5:1 normal text and >=3.0:1 border contrast', () => {
  const colors = loadTs('constants/colors.ts').default;
  const textPairs = [
    ['light text on bg', colors.light.foreground, colors.light.background, 4.5],
    ['light muted on card', colors.light.mutedForeground, colors.light.card, 4.5],
    ['light destructive on bg', colors.light.destructive, colors.light.background, 4.5],
    ['light go on bg', colors.light.go, colors.light.background, 4.5],
    ['light onSignal on signal', colors.light.onSignal, colors.light.signal, 4.5],
    ['dark text on bg', colors.dark.foreground, colors.dark.background, 4.5],
    ['dark text on card', colors.dark.foreground, colors.dark.card, 4.5],
    ['dark muted on card', colors.dark.mutedForeground, colors.dark.card, 4.5],
    ['dark destructive on card', colors.dark.destructive, colors.dark.card, 4.5],
    ['dark go on card', colors.dark.go, colors.dark.card, 4.5],
    ['dark primary on card', colors.dark.primary, colors.dark.card, 4.5],
    ['dark border on card', colors.dark.border, colors.dark.card, 3.0],
    ['dark border on bg', colors.dark.border, colors.dark.background, 3.0],
    ['light border on card', colors.light.border, colors.light.card, 3.0],
  ];
  for (const [label, fg, bg, minRatio] of textPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= minRatio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)} < ${minRatio}`);
  }
});

// =========================================================================
// B4 & B5. aria-checked on CheckRow and no double keyboard shift in Screen
// =========================================================================
test('B4 & B5: CheckRow emits aria-checked and Screen avoids double keyboard shifting + supports dismiss', () => {
  const fk = read('components/FieldKit.tsx');
  assert.match(fk, /aria-checked=\{checked\}/);
  assert.match(fk, /keyboardDismissMode="on-drag"/);
  assert.match(fk, /testID="dismiss-keyboard-button"/);
  assert.match(fk, /Keyboard\.dismiss\(\)/);
  // Screen uses plain ScrollView when footer is present so KeyboardAvoidingView never double-shifts KeyboardAwareScrollViewCompat
  assert.match(fk, /const scroll = footer \? \(\s*<ScrollView/);
});

// =========================================================================
// B6. Legacy saved data & redirects remain intact after cleanup
// =========================================================================
test('B6: Legacy stores and redirect routes remain intact', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'lib/aircraft-store.ts')));
  assert.ok(fs.existsSync(path.join(ROOT, 'lib/secure-vault.ts')));
  assert.ok(fs.existsSync(path.join(ROOT, 'app/map.tsx')));
  assert.ok(fs.existsSync(path.join(ROOT, 'app/airport-frequencies.tsx')));
});

console.log(`\nPhase 7 suite finished: ${passed} passed.`);
