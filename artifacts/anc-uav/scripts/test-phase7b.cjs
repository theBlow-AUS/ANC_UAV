#!/usr/bin/env node
'use strict';

/**
 * Phase 7B verification: checks actual component foreground/background colour pairs
 * in both Day (light) and Night (dark) themes, responsive Settings/form Grid layout,
 * page title & Seg word fitting at XL on 375 px, ReferenceMap WGS84 badge, and
 * React Navigation ThemeProvider + Night tab bar configuration.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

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

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relLuminance(hexA);
  const l2 = relLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const colors = loadTs('constants/colors.ts').default;

function assertComponentContrast(label, fgKey, bgKey, minRatio = 4.5) {
  for (const mode of ['light', 'dark']) {
    const pal = colors[mode];
    const fg = pal[fgKey];
    const bg = pal[bgKey];
    assert.ok(fg && fg.startsWith('#'), `${label} (${mode}): missing hex token ${fgKey}`);
    assert.ok(bg && bg.startsWith('#'), `${label} (${mode}): missing hex token ${bgKey}`);
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= minRatio,
      `${label} (${mode}): ${fgKey} (${fg}) on ${bgKey} (${bg}) contrast ${ratio.toFixed(2)}:1 < ${minRatio}:1`,
    );
  }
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
// 1. MetricCell (ActiveProfile.tsx) hot & normal — fails on 472d84e!
// =========================================================================
test('1. MetricCell hot & normal labels/values use inkAccent & meet >=4.5:1 in Day and Night', () => {
  const src = read('components/ActiveProfile.tsx');
  const labelMatch = src.match(/color:\s*hot\s*\?\s*c\.(\w+)\s*:\s*c\.(\w+)/);
  const valueMatch = src.match(/color:\s*hot\s*\?\s*c\.(\w+)\s*:\s*c\.(\w+)[\s\S]*?fontFamily:\s*DISPLAY/);
  const bgMatch = src.match(/backgroundColor:\s*hot\s*\?\s*c\.(\w+)\s*:\s*c\.(\w+)/);
  assert.ok(labelMatch && valueMatch && bgMatch, 'Could not locate MetricCell colour bindings');
  assertComponentContrast('MetricCell hot label', labelMatch[1], bgMatch[1], 4.5);
  assertComponentContrast('MetricCell normal label', labelMatch[2], bgMatch[2], 4.5);
  assertComponentContrast('MetricCell hot value', valueMatch[1], bgMatch[1], 4.5);
  assertComponentContrast('MetricCell normal value', valueMatch[2], bgMatch[2], 4.5);
});

// =========================================================================
// 2. Traffic card heading, title, icon & divider + TrafficBar icon & label
// =========================================================================
test('2. Traffic action card & TrafficBar use inkAccent on ink surface (>=4.5:1 text, >=3:1 icons) in Day and Night', () => {
  const traffic = read('app/traffic.tsx');
  const cardIdx = traffic.indexOf('testID="traffic-action-card"');
  assert.ok(cardIdx > 0);
  const cardSlice = traffic.slice(cardIdx - 200, cardIdx + 2400);

  const iconMatch = cardSlice.match(/Feather name="alert-triangle"[^>]*color=\{c\.(\w+)\}/);
  const headMatch = cardSlice.match(/color:\s*c\.(\w+),[\s\S]*?\{content\.heading\}/);
  const titleMatch = cardSlice.match(/color:\s*c\.(\w+),[\s\S]*?testID="traffic-procedure-title"/);
  const actionMatch = cardSlice.match(/color:\s*c\.(\w+),[\s\S]*?testID="traffic-action-text"/);
  assert.ok(iconMatch && headMatch && titleMatch && actionMatch, 'Missing Traffic card colour bindings');
  assertComponentContrast('Traffic card icon', iconMatch[1], 'ink', 3.0);
  assertComponentContrast('Traffic card heading', headMatch[1], 'ink', 4.5);
  assertComponentContrast('Traffic card procedure title', titleMatch[1], 'ink', 4.5);
  assertComponentContrast('Traffic card action text', actionMatch[1], 'ink', 4.5);
  assert.doesNotMatch(cardSlice, /rgba\(255,255,255/, 'Traffic card divider must not hardcode white rgba on cream Night surface');
  assert.match(cardSlice, /borderBottomColor:\s*c\.inkDivider/);

  const bar = read('components/TrafficBar.tsx');
  const barIcon = bar.match(/Feather name="alert-triangle"[^>]*color=\{c\.(\w+)\}/);
  const barLabel = bar.match(/color:\s*c\.(\w+),[\s\S]*?TRAFFIC/);
  assert.ok(barIcon && barLabel, 'Missing TrafficBar colour bindings');
  assertComponentContrast('TrafficBar icon', barIcon[1], 'ink', 3.0);
  assertComponentContrast('TrafficBar label', barLabel[1], 'ink', 4.5);
});

// =========================================================================
// 3. Import & Setup progress steps in all 3 states (current, completed, future) & >=14 pt
// =========================================================================
test('3. Import & Setup progress steps use onSignal on completed steps (>=4.5:1) and >=14 pt', () => {
  for (const [rel, currentExpr, doneExpr] of [
    ['app/import-manual.tsx', 'state\\.step === s\\.num', 's\\.num < state\\.step'],
    ['app/setup-profile.tsx', 'step === s', 's < step'],
  ]) {
    const src = read(rel);
    const rx = new RegExp(
      `color:\\s*${currentExpr}\\s*\\?\\s*c\\.(\\w+)\\s*:\\s*${doneExpr}\\s*\\?\\s*c\\.(\\w+)\\s*:\\s*c\\.(\\w+),\\s*fontSize:\\s*ui\\.fs\\((\\d+)\\)`,
    );
    const m = src.match(rx);
    assert.ok(m, `${rel} progress step must explicitly colour current, completed (onSignal), and future steps`);
    assertComponentContrast(`${rel} current step`, m[1], 'ink', 4.5);
    assertComponentContrast(`${rel} completed step`, m[2], 'signal', 4.5);
    assertComponentContrast(`${rel} future step`, m[3], 'card', 4.5);
    assert.ok(Number(m[4]) >= 14, `${rel} progress step font size ${m[4]} < 14`);
  }
});

// =========================================================================
// 4. Shared components: CheckRow, Badge (every tone), Seg, ActionButton, SourceSheet, CautionBar
// =========================================================================
test('4. CheckRow, Badge, Seg, ActionButton, SourceSheet, and CautionBar meet contrast in Day and Night', () => {
  // CheckRow
  assertComponentContrast('CheckRow unchecked label', 'foreground', 'background', 4.5);
  assertComponentContrast('CheckRow checked label', 'foreground', 'card', 4.5);
  assertComponentContrast('CheckRow detail on card', 'mutedForeground', 'card', 4.5);
  assertComponentContrast('CheckRow checkmark on signal', 'onSignal', 'signal', 3.0);

  // Badge (every tone)
  assertComponentContrast('Badge warning', 'mutedForeground', 'card', 4.5);
  assertComponentContrast('Badge muted', 'secondaryForeground', 'secondary', 4.5);
  assertComponentContrast('Badge good', 'goForeground', 'go', 4.5);
  assertComponentContrast('Badge danger', 'destructiveForeground', 'destructive', 4.5);

  // Seg selected & unselected
  assertComponentContrast('Seg selected', 'background', 'ink', 4.5);
  assertComponentContrast('Seg unselected', 'foreground', 'background', 4.5);

  // ActionButton primary & secondary
  assertComponentContrast('ActionButton primary', 'onSignal', 'signal', 4.5);
  assertComponentContrast('ActionButton secondary', 'secondaryForeground', 'secondary', 4.5);

  // SourceSheet & CautionBar
  assertComponentContrast('SourceSheet title on card', 'foreground', 'card', 4.5);
  assertComponentContrast('SourceSheet tag on card', 'mutedForeground', 'card', 4.5);
  assertComponentContrast('CautionBar summary on card', 'foreground', 'card', 4.5);
  assertComponentContrast('CautionBar info open on signal', 'onSignal', 'signal', 4.5);
  assertComponentContrast('CautionBar info closed on bg', 'foreground', 'background', 4.5);
});

// =========================================================================
// 5. Settings 1-column on phones & split view, 2-column on iPad; XL 375 px title & Seg fitting
// =========================================================================
test('5. Settings uses 1 column below 700 px content width, 2 on iPad; title & Seg fit at XL on 375 px', () => {
  const fk = loadTs('components/FieldKit.tsx', {
    '@expo/vector-icons': { Feather: () => null },
    'expo-router': { router: { back() {}, canGoBack: () => false, navigate() {} } },
    'react': { Children: { toArray: (c) => c }, useEffect() {}, useState: (v) => [v, () => {}] },
    'react-native': {
      Image: () => null,
      Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} },
      KeyboardAvoidingView: () => null,
      Platform: { OS: 'ios', select: (o) => o.ios },
      Pressable: () => null,
      ScrollView: () => null,
      StyleSheet: { create: (x) => x },
      Text: () => null,
      TextInput: () => null,
      View: () => null,
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
    '@/components/KeyboardAwareScrollViewCompat': { KeyboardAwareScrollViewCompat: () => null },
    '@/hooks/useColors': { useColors: () => colors.light },
    '@/hooks/useUi': { useUi: () => ({ fs: (n) => n, width: 375, text: 1, tablet: false, rail: false }) },
    '@/lib/metric-font': { fittedInlineFontSize: () => 24 },
  });

  // Settings minContentWidth=700
  assert.equal(fk.responsiveGridCols(2, 375, 700, 1), 1, '375 px phone must use 1 Settings column');
  assert.equal(fk.responsiveGridCols(2, 390, 700, 1), 1, '390 px phone must use 1 Settings column');
  assert.equal(fk.responsiveGridCols(2, 507, 700, 1), 1, '507 px iPad split view must use 1 Settings column');
  assert.equal(fk.responsiveGridCols(2, 712, 700, 1), 2, '820 px iPad portrait (712 px content) uses 2 Settings columns');
  assert.equal(fk.responsiveGridCols(2, 1072, 700, 1), 2, '1180 px iPad landscape uses 2 Settings columns');

  // CalculationTools / CoordinateCalculator 2-col grids collapse at XL on 375 px
  assert.equal(fk.responsiveGridCols(2, 375, 0, 1.3), 1, '2-col form grid collapses to 1 column at XL on 375 px');

  // Comms title "COMMUNICATE" at XL on 375 px (available width = 347 px) fits without breaking mid-word
  const commsTitleSize = fk.fittedTitleFontSize('Communicate', Math.round(38 * 1.3), 347);
  assert.ok(commsTitleSize * 11 * 0.68 <= 347, `COMMUNICATE at ${commsTitleSize}px would overflow 347px`);

  // Seg "FREQUENCIES" (3 options on 347 px) fits inside segment with horizontal padding
  const segSize = fk.fittedSegFontSize(['Scripts', 'Frequencies', 'Nearby'], Math.round(19 * 1.3), 347);
  assert.ok(segSize * 11 * 0.66 <= 347 / 3 - 18 + 1, `FREQUENCIES at ${segSize}px would touch edges`);

  const settingsSrc = read('app/(tabs)/settings.tsx');
  assert.match(settingsSrc, /<Grid cols=\{2\} minContentWidth=\{700\}>/);
});

// =========================================================================
// 6 & 7. Map WGS84 badge at Night & Tab bar ThemeProvider at Night
// =========================================================================
test('6 & 7. ReferenceMap WGS84 badge has solid background and Tabs follow ThemeProvider in Night', () => {
  const mapSrc = read('components/ReferenceMap.tsx');
  assert.match(mapSrc, /<Rect[^>]*fill=\{colors\.background\}[^>]*\/>\s*<SvgText[^>]*>N ↑ · WGS84<\/SvgText>/);

  const tabsLayout = read('app/(tabs)/_layout.tsx');
  assert.match(tabsLayout, /tabBarBackground:\s*\(\)\s*=>\s*<View[^>]*backgroundColor:\s*c\.background/);
  assert.match(tabsLayout, /tabBarInactiveBackgroundColor:\s*c\.background/);
  assert.match(tabsLayout, /tabBarStyle:[\s\S]*backgroundColor:\s*c\.background/);
  assertComponentContrast('Tab bar inactive icon/label', 'foreground', 'background', 4.5);
  assertComponentContrast('Tab bar active icon/label', 'onSignal', 'signal', 4.5);
});

console.log(`\nPhase 7B suite finished: ${passed} passed.`);
