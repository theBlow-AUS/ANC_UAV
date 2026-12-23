import { Feather } from '@expo/vector-icons';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { router } from 'expo-router';
import { Children, useEffect, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fittedInlineFontSize } from '@/lib/metric-font';

type Tone = 'warning' | 'muted' | 'good' | 'danger';
export const DISPLAY = Platform.select({
  ios: 'AvenirNextCondensed-Heavy',
  android: 'sans-serif-condensed',
  default: '"Barlow Condensed","Arial Narrow",Impact,sans-serif',
}) as string;

/** Page background coloured corner that "cuts" the top-right of a block. */
function Notch({ size = 16 }: { size?: number }) {
  const c = useColors();
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, width: 0, height: 0, borderTopWidth: size, borderLeftWidth: size, borderTopColor: c.background, borderLeftColor: 'transparent' }} />;
}

/** Shared fixed top bar with a consistent top-left Back button (>= 48x48 pt) below the safe area. */
/** Pure helper: shrink an uppercase page title so its longest word never breaks mid-word on narrow phones (e.g. 375 px at XL). */
export function fittedTitleFontSize(title: string, baseSize: number, availableWidth: number): number {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (!words.length || availableWidth <= 0) return baseSize;
  const longestChars = Math.max(...words.map((w) => w.length));
  // Uppercase display font averages ~0.68em per glyph on web/iOS; reserve margin for wide letters.
  const maxByWord = Math.floor((availableWidth * 0.9) / (longestChars * 0.68));
  return Math.max(20, Math.min(baseSize, maxByWord));
}

/** Pure helper: shrink Seg label font size so the longest option fits with horizontal padding. */
export function fittedSegFontSize(labels: readonly string[], baseSize: number, availableWidth: number): number {
  if (!labels.length || availableWidth <= 0) return baseSize;
  const segWidth = availableWidth / labels.length - 18; // >=8px padding each side + border
  if (segWidth <= 0) return baseSize;
  const longestChars = Math.max(...labels.map((l) => l.trim().length), 1);
  const maxByLabel = Math.floor(segWidth / (longestChars * 0.66));
  return Math.max(12, Math.min(baseSize, maxByLabel));
}

/** Pure helper: resolve responsive column count so Settings/form grids stay 1 column on narrow widths. */
export function responsiveGridCols(
  requestedCols: number,
  contentWidth: number,
  minContentWidth = 0,
  textScale = 1,
): number {
  if (requestedCols <= 1) return 1;
  if (minContentWidth > 0 && contentWidth < minContentWidth) return 1;
  if (textScale >= 1.3 && contentWidth < 460) return 1;
  return requestedCols;
}

export function FixedBackBar({
  title,
  showTitle = false,
  onBack,
  showDismissKeyboard = false,
}: {
  title?: string;
  showTitle?: boolean;
  onBack?: () => void;
  showDismissKeyboard?: boolean;
}) {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const handleBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.navigate('/')));
  return (
    <View
      testID="fixed-back-bar"
      style={{
        backgroundColor: c.background,
        borderBottomWidth: 2,
        borderBottomColor: c.border,
        paddingTop: Platform.OS === 'web' ? Math.max(8, insets.top) : Math.max(insets.top, 6),
        paddingBottom: 8,
        paddingHorizontal: ui.tablet ? 28 : 14,
        alignItems: 'center',
      }}
    >
      <View style={{ width: '100%', maxWidth: 1100, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID="back-button"
          onPress={handleBack}
          style={({ pressed }) => ({
            minWidth: 48,
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderWidth: 3,
            borderColor: c.ink,
            backgroundColor: c.card,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Feather name="arrow-left" size={20} color={c.foreground} />
          <Text
            style={{
              color: c.foreground,
              fontFamily: DISPLAY,
              fontWeight: '800',
              fontSize: ui.fs(18),
              textTransform: 'uppercase',
            }}
          >
            Back
          </Text>
        </Pressable>
        {showTitle && title ? (
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: c.foreground,
              fontFamily: DISPLAY,
              fontWeight: '800',
              fontSize: ui.fs(18),
              textTransform: 'uppercase',
            }}
          >
            {title}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {showDismissKeyboard ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hide keyboard"
            testID="dismiss-keyboard-button"
            onPress={() => Keyboard.dismiss()}
            style={({ pressed }) => ({
              minHeight: 48,
              minWidth: 48,
              paddingHorizontal: 12,
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 2,
              borderColor: c.ink,
              backgroundColor: c.card,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
              Done
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Screen({
  title,
  subtitle,
  eyebrow,
  back = false,
  onBack,
  footer,
  scrollRef,
  narrow = false,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  back?: boolean;
  onBack?: () => void;
  footer?: ReactNode;
  scrollRef?: RefObject<any>;
  narrow?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [showCompactTitle, setShowCompactTitle] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const past = e.nativeEvent.contentOffset.y > 56;
    setShowCompactTitle((prev) => (prev === past ? prev : past));
  };

  const contentMaxWidth = narrow ? 760 : 1100;
  const horizontalPad = ui.tablet ? 28 : 14;
  const railOffset = ui.rail ? 108 : 0;
  const availableTitleWidth = Math.min(contentMaxWidth, Math.max(220, ui.width - railOffset - horizontalPad * 2));
  const titleFontSize = fittedTitleFontSize(title, ui.fs(ui.tablet ? 48 : 38), availableTitleWidth);
  const scrollBody = (
    <View style={{ width: '100%', maxWidth: contentMaxWidth }}>
      <View style={s.headingRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Image
              source={require('../assets/images/icon.png')}
              accessibilityLabel="Aviate.Navigate.Communicate logo"
              style={{ width: 28, height: 28 }}
              resizeMode="contain"
            />
            <Text style={[s.eyebrow, { color: c.mutedForeground, fontSize: ui.fs(14) }]}>
              {eyebrow ?? 'ANC UAV'}
            </Text>
          </View>
          <Text
            accessibilityRole="header"
            style={[s.title, { color: c.foreground, fontSize: titleFontSize, lineHeight: Math.ceil(titleFontSize * 1.15) }]}
          >
            {title}
          </Text>
          {subtitle ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(15), fontWeight: '700' }}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );

  const scrollContentStyle = {
    paddingTop: back ? 14 : Platform.OS === 'web' ? Math.max(18, insets.top + 12) : insets.top + 12,
    paddingBottom: footer ? 20 : Platform.OS === 'web' ? 28 : Math.max(24, insets.bottom + 12),
    paddingHorizontal: ui.tablet ? 28 : 14,
    alignItems: 'center' as const,
  };

  // B5: Avoid double keyboard shifting on iOS: when footer is present, KeyboardAvoidingView owns keyboard avoidance
  // and wraps a plain ScrollView; when no footer is present, KeyboardAwareScrollViewCompat handles it alone.
  const scroll = footer ? (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={scrollContentStyle}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScroll={back ? handleScroll : undefined}
      scrollEventThrottle={16}
    >
      {scrollBody}
    </ScrollView>
  ) : (
    <KeyboardAwareScrollViewCompat
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={scrollContentStyle}
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScroll={back ? handleScroll : undefined}
      scrollEventThrottle={16}
    >
      {scrollBody}
    </KeyboardAwareScrollViewCompat>
  );

  if (!back && !footer) return scroll;

  if (!footer) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        {back ? <FixedBackBar title={title} showTitle={showCompactTitle} onBack={onBack} showDismissKeyboard={keyboardVisible} /> : null}
        {scroll}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {back ? <FixedBackBar title={title} showTitle={showCompactTitle} onBack={onBack} showDismissKeyboard={keyboardVisible} /> : null}
      {scroll}
      <View
        testID="fixed-bottom-bar"
        style={{
          backgroundColor: c.background,
          borderTopWidth: 3,
          borderTopColor: c.ink,
          paddingTop: 10,
          paddingBottom: Platform.OS === 'web' ? 12 : Math.max(10, insets.bottom),
          paddingHorizontal: ui.tablet ? 28 : 14,
          alignItems: 'center',
        }}
      >
        <View style={{ width: '100%', maxWidth: contentMaxWidth }}>{footer}</View>
      </View>
    </KeyboardAvoidingView>
  );
}

/**
 * Large, obvious checkbox or radio row (>= 56 pt tall, >= 32x32 pt control,
 * >= 17 pt label, whole row tappable, non-colour state differentiation, VoiceOver role).
 */
export function CheckRow({
  checked,
  onPress,
  label,
  detail,
  variant = 'checkbox',
  highlighted = false,
  disabled = false,
  testID,
  onLayout,
}: {
  checked: boolean;
  onPress: () => void;
  label: string;
  detail?: string;
  variant?: 'checkbox' | 'radio';
  highlighted?: boolean;
  disabled?: boolean;
  testID?: string;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const c = useColors();
  const ui = useUi();
  const isRadio = variant === 'radio';
  const borderColor = highlighted ? c.destructive : checked ? c.ink : c.border;
  const borderWidth = highlighted || checked ? 3 : 2;
  const backgroundColor = checked || highlighted ? c.card : c.background;

  return (
    <Pressable
      onLayout={onLayout}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole={isRadio ? 'radio' : 'checkbox'}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 8,
        borderWidth,
        borderColor,
        backgroundColor,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: isRadio ? 17 : 0,
          borderWidth: 3,
          borderColor: highlighted ? c.destructive : c.ink,
          backgroundColor: !isRadio && checked ? c.signal : c.background,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {isRadio ? (
          checked ? (
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: c.signal,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            />
          ) : null
        ) : checked ? (
          <Feather name="check" size={22} color={c.onSignal} />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{
            color: c.foreground,
            fontSize: ui.fs(17),
            lineHeight: Math.ceil(ui.fs(17) * 1.3),
            fontWeight: '800',
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
        {detail ? (
          <Text
            style={{
              color: highlighted ? c.destructive : c.mutedForeground,
              fontSize: ui.fs(14),
              lineHeight: Math.ceil(ui.fs(14) * 1.35),
              fontWeight: '600',
              flexShrink: 1,
            }}
          >
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: object }) {
  const c = useColors();
  return (
    <View style={[s.panel, { backgroundColor: c.card, borderLeftColor: c.ink }, style]}>
      <Notch />
      {children}
    </View>
  );
}

/** Responsive grid: `cols` equal columns with gutters; equal-height rows and automatic 1-col collapse on narrow widths. */
export function Grid({
  cols,
  gap = 10,
  minContentWidth = 0,
  children,
}: {
  cols: number;
  gap?: number;
  minContentWidth?: number;
  children: ReactNode;
}) {
  const ui = useUi();
  const contentWidth = ui.rail ? ui.width - 108 : ui.width;
  const effectiveCols = responsiveGridCols(cols, contentWidth, minContentWidth, ui.text);
  const items = Children.toArray(children);
  if (effectiveCols <= 1) {
    return <View style={{ marginBottom: 6 }}>{items}</View>;
  }
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += effectiveCols) {
    rows.push(items.slice(i, i + effectiveCols));
  }
  return (
    <View style={{ marginBottom: 6 }}>
      {rows.map((row, rIdx) => (
        <View
          key={rIdx}
          style={{ flexDirection: 'row', alignItems: 'stretch', marginHorizontal: -gap / 2 }}
        >
          {row.map((ch, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: `${100 / effectiveCols}%` as `${number}%`,
                paddingHorizontal: gap / 2,
                alignItems: 'stretch',
              }}
            >
              {ch}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Big-number tile. */
export function Tile({ label, value, unit, note, hot = false }: { label: string; value: string; unit?: string; note?: string; hot?: boolean }) {
  const c = useColors();
  const ui = useUi();
  const [tileWidth, setTileWidth] = useState(0);
  const baseFontSize = ui.fs(58);
  const baseUnitFontSize = ui.fs(24);
  const valueFontSize = fittedInlineFontSize(value, unit, baseFontSize, tileWidth - 34, baseUnitFontSize);
  const unitFontSize = Math.max(ui.fs(14), Math.round(valueFontSize * baseUnitFontSize / baseFontSize));
  return (
    <View
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        setTileWidth((current) => current === nextWidth ? current : nextWidth);
      }}
      style={[s.panel, { backgroundColor: c.card, borderLeftColor: hot ? c.signal : c.ink }]}
    >
      <Notch />
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(15), fontWeight: '700' }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: valueFontSize, lineHeight: Math.ceil(valueFontSize * 1.3), paddingTop: 2, paddingRight: 6, minWidth: 0, flexShrink: 1, textTransform: 'uppercase' }}>
        {value}{unit ? <Text style={{ fontSize: unitFontSize }}> {unit}</Text> : null}
      </Text>
      {note ? <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>{note}</Text> : null}
    </View>
  );
}

/** Stop / caution / go result. Always glyph + word, never colour alone. */
export function Verdict({ tone, glyph, title, text, children }: { tone: 'info' | 'go' | 'warn' | 'stop'; glyph: string; title: string; text: string; children?: ReactNode }) {
  const c = useColors();
  const ui = useUi();
  const [bg, fg] = tone === 'stop' ? [c.destructive, c.destructiveForeground] : tone === 'warn' ? [c.signal, c.onSignal] : tone === 'go' ? [c.go, c.goForeground] : [c.card, c.foreground];
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: bg, borderWidth: tone === 'info' ? 3 : 0, borderColor: c.ink, padding: 14, gap: 6, marginBottom: 12 }}>
      <Text style={{ color: fg, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(38), lineHeight: Math.ceil(ui.fs(38) * 1.2), textTransform: 'uppercase' }}>{glyph} {title}</Text>
      <Text style={{ color: fg, fontSize: ui.fs(16), fontWeight: '700' }}>{text}</Text>
      {children}
    </View>
  );
}

/** Hazard-striped critical panel. */
export function Hazard({ title, children }: { title: string; children: string }) {
  const c = useColors();
  const ui = useUi();
  return (
    <View style={{ marginBottom: 12, backgroundColor: c.card, borderWidth: 3, borderColor: c.ink }}>
      <View style={{ flexDirection: 'row', height: 12, overflow: 'hidden' }}>
        {Array.from({ length: 40 }).map((_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? c.hazardDark : c.signal, transform: [{ skewX: '-40deg' }] }} />
        ))}
      </View>
      <View style={{ padding: 12, gap: 4 }}>
        <Text style={{ color: c.destructive, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(30), textTransform: 'uppercase' }}>▲ {title}</Text>
        <Text style={{ color: c.foreground, fontSize: ui.fs(17), fontWeight: '700' }}>{children}</Text>
      </View>
    </View>
  );
}

/** Segmented control, 48 px tall for gloved hands. */
export function Seg<T extends string | number>({ options, value, onChange, label }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label?: string }) {
  const c = useColors();
  const ui = useUi();
  const horizontalPad = ui.tablet ? 28 : 14;
  const railOffset = ui.rail ? 108 : 0;
  const availableWidth = Math.min(1100, Math.max(220, ui.width - railOffset - horizontalPad * 2));
  const segFontSize = fittedSegFontSize(options.map(([, text]) => text), ui.fs(19), availableWidth);
  return (
    <View style={{ marginBottom: 12, gap: 4 }}>
      {label ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', borderWidth: 3, borderColor: c.ink }}>
        {options.map(([k, text]) => {
          const on = k === value;
          return (
            <Pressable key={String(k)} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(k)}
              style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : 'transparent', paddingHorizontal: 8, paddingVertical: 6 }}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
                style={{ color: on ? c.background : c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: segFontSize, textTransform: 'uppercase' }}
              >
                {text}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SectionHeading({ title, detail }: { title: string; detail?: string }) {
  const c = useColors();
  const ui = useUi();
  return (
    <View style={{ marginTop: 12, marginBottom: 8, gap: 2 }}>
      <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(30), textTransform: 'uppercase' }}>{title}</Text>
      {detail ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>{detail}</Text> : null}
    </View>
  );
}

export function Badge({ children, tone = 'muted' }: { children: string; tone?: Tone }) {
  const c = useColors();
  const ui = useUi();
  const [bg, fg] = {
    warning: [c.card, c.mutedForeground],
    muted: [c.secondary, c.secondaryForeground],
    good: [c.go, c.goForeground],
    danger: [c.destructive, c.destructiveForeground],
  }[tone];
  const accent = tone === 'warning' ? c.signal : tone === 'danger' ? c.destructive : 'transparent';
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 1, backgroundColor: bg, borderLeftWidth: tone === 'muted' || tone === 'good' ? 0 : 2, borderLeftColor: accent, paddingHorizontal: 6, paddingVertical: 2 }}>
      <Text style={{ color: fg, flexShrink: 1, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(12), lineHeight: ui.fs(15), textTransform: 'uppercase' }}>{children}</Text>
    </View>
  );
}

export function Callout({ title, children, tone = 'warning' }: { title: string; children: ReactNode; tone?: Tone }) {
  const c = useColors();
  const ui = useUi();
  const edge = tone === 'danger' ? c.destructive : tone === 'good' ? c.go : c.signal;
  return (
    <View style={{ backgroundColor: c.card, borderLeftWidth: 3, borderLeftColor: edge, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 8, gap: 3 }}>
      <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(16), lineHeight: ui.fs(19), textTransform: 'uppercase' }}>{title}</Text>
      {typeof children === 'string'
        ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), lineHeight: ui.fs(18), fontWeight: '600' }}>{children}</Text>
        : <View style={{ gap: 4 }}>{children}</View>}
    </View>
  );
}

export function ActionButton({ label, onPress, icon, secondary = false, disabled = false, testID }: {
  label: string; onPress: () => void; icon?: ComponentProps<typeof Feather>['name']; secondary?: boolean; disabled?: boolean; testID?: string;
}) {
  const c = useColors();
  const ui = useUi();
  const bg = secondary ? c.secondary : c.signal;
  const fg = secondary ? c.secondaryForeground : c.onSignal;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} testID={testID} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 56, maxWidth: '100%', backgroundColor: bg, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 })}>
      {icon ? <Feather name={icon} size={20} color={fg} /> : null}
      <Text style={{ color: fg, flexShrink: 1, textAlign: 'center', fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(22), textTransform: 'uppercase' }}>{label}</Text>
    </Pressable>
  );
}

export function TextField({ label, hint, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  const c = useColors();
  const ui = useUi();
  return (
    <View style={{ gap: 4, marginBottom: 12 }}>
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.mutedForeground} selectionColor={c.signal}
        style={[{ minHeight: 54, borderWidth: 3, borderColor: c.input, color: c.foreground, backgroundColor: c.background, paddingHorizontal: 12, fontSize: ui.fs(20), fontWeight: '800' }, style]} {...props} />
      {hint ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '600' }}>{hint}</Text> : null}
    </View>
  );
}

export function Divider() {
  const c = useColors();
  return <View style={{ height: 2, backgroundColor: c.border, marginVertical: 6 }} />;
}

export function Body({ children, style }: { children: string; style?: object }) {
  const c = useColors();
  const ui = useUi();
  return <Text style={[{ color: c.foreground, fontSize: ui.fs(16), lineHeight: ui.fs(23), fontWeight: '600' }, style]}>{children}</Text>;
}

const s = StyleSheet.create({
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 14 },
  eyebrow: { fontWeight: '700' },
  title: { fontFamily: DISPLAY, fontWeight: '800', textTransform: 'uppercase' },
  panel: { borderLeftWidth: 4, padding: 12, marginBottom: 10, gap: 6 },
});
