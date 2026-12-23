import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, CheckRow, DISPLAY } from '@/components/FieldKit';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { useAgencyFrequencies } from '@/lib/agency-frequencies';
import { useFlightProcedures } from '@/lib/flight-procedures';
import { useProfiles } from '@/lib/profile-store';
import { useReocRecords } from '@/lib/reoc-store';
import { setUi } from '@/lib/ui-store';

export type FlyChoice = 'fun' | 'work_no_reoc' | 'reoc';

export const INTRO_CARDS = [
  {
    index: 0,
    title: 'Welcome',
    body: 'How do you fly? Reference only. Not a clearance to fly.',
  },
  {
    index: 1,
    title: 'Your limits up front',
    body: 'Aviate shows your height and distance limits. TRAFFIC is always one tap away. Reference only. Not a clearance to fly.',
  },
  {
    index: 2,
    title: 'Find it fast',
    body: 'Navigate for position and map, Comms for frequencies and scripts, Tools for NOTAM, MET and wind.',
  },
  {
    index: 3,
    title: 'Import your operations manual',
    body: 'Choose a PDF or Word file. It is read on this device. Check each item, then use the profile.',
  },
  {
    index: 4,
    title: 'No manual handy?',
    body: 'Set up your own ReOC profile with agency frequencies, look at the demo, or start using the app.',
  },
] as const;

export const INTRO_CARD_COUNT = INTRO_CARDS.length;

export function shouldShowFirstUseIntro(input: {
  uiHydrated: boolean;
  introSeen: boolean;
  storageBlocked: boolean;
}): boolean {
  if (!input.uiHydrated) return false;
  if (input.storageBlocked) return false;
  return !input.introSeen;
}

/** A2: Pure step transition helpers — Next always advances 1→2→3→4→5 and Back always goes one card back for every choice. */
export function nextIntroStep(step: number, _choice: FlyChoice | null): number {
  return step < INTRO_CARD_COUNT - 1 ? step + 1 : step;
}

export function prevIntroStep(step: number, _choice: FlyChoice | null): number {
  return step > 0 ? step - 1 : 0;
}

export function FirstUseIntro() {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const { doc: profileDoc, readBlocked: profilesBlocked } = useProfiles();
  const { readBlocked: reocBlocked } = useReocRecords();
  const { readBlocked: procsBlocked } = useFlightProcedures();
  const { readBlocked: freqsBlocked } = useAgencyFrequencies();

  const storageBlocked =
    Boolean(ui.storageError) || profilesBlocked || reocBlocked || procsBlocked || freqsBlocked;
  const visible = shouldShowFirstUseIntro({
    uiHydrated: ui.hydrated,
    introSeen: ui.introSeen,
    storageBlocked,
  });

  const [step, setStep] = useState(0);
  const [flyChoice, setFlyChoice] = useState<FlyChoice | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [bodyViewportH, setBodyViewportH] = useState(0);
  const [bodyContentH, setBodyContentH] = useState(0);
  const [bodyScrollY, setBodyScrollY] = useState(0);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (visible) {
      setStep(0);
      setFlyChoice(null);
    }
  }, [visible]);

  useEffect(() => {
    setBodyScrollY(0);
    setBodyContentH(0);
  }, [step]);

  if (!visible) return null;

  const isExistingUser = ui.operatingSourceExplicit || (profileDoc?.profiles.length ?? 0) > 0;
  const isRecreationalChoice = flyChoice === 'fun' || flyChoice === 'work_no_reoc';
  const card = INTRO_CARDS[step];
  // A3: Compact landscape layout for phones held sideways (e.g. 844x390 and 667x375)
  const isCompactLandscape = width > height && height <= 450;
  const cardMaxWidth = isCompactLandscape ? Math.min(760, width - 20) : Math.min(540, width - 24);
  const cardMaxHeight = Math.max(280, height - insets.top - insets.bottom - (isCompactLandscape ? 16 : 32));
  const hasMoreBelow = bodyContentH > bodyViewportH + 8 && bodyScrollY + bodyViewportH < bodyContentH - 8;

  function selectFlyChoice(choice: FlyChoice) {
    setFlyChoice(choice);
    // Preserve existing users' source, profile and data; only set Recreational on a fresh install
    if (!isExistingUser && (choice === 'fun' || choice === 'work_no_reoc')) {
      setUi({ operatingSource: 'recreational', operatingSourceExplicit: true });
    }
  }

  function finishToAviate() {
    setUi({ introSeen: true });
    router.navigate('/');
  }

  function openImportManual() {
    setUi({ introSeen: true });
    router.push('/import-manual');
  }

  function openSetupProfile() {
    setUi({ introSeen: true });
    router.push('/setup-profile');
  }

  function openDemo() {
    setUi({ introSeen: true, operatingSource: 'demo', operatingSourceExplicit: true });
    router.navigate('/');
  }

  function handleNext() {
    if (step < INTRO_CARD_COUNT - 1) {
      setStep((s) => nextIntroStep(s, flyChoice));
    } else {
      finishToAviate();
    }
  }

  function handleBack() {
    if (step > 0) setStep((s) => prevIntroStep(s, flyChoice));
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={finishToAviate}
      statusBarTranslucent
    >
      <View
        accessibilityViewIsModal
        testID="first-use-intro-overlay"
        style={{
          flex: 1,
          backgroundColor: 'rgba(11, 14, 17, 0.78)',
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: Math.max(insets.top, isCompactLandscape ? 8 : 16),
          paddingBottom: Math.max(insets.bottom, isCompactLandscape ? 8 : 16),
          paddingHorizontal: 10,
        }}
      >
        <View
          style={{
            width: cardMaxWidth,
            maxHeight: cardMaxHeight,
            backgroundColor: c.card,
            borderWidth: 3,
            borderColor: c.ink,
          }}
        >
          {/* Fixed top header inside card: logo, progress dots, Skip */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: isCompactLandscape ? 12 : 16,
              paddingVertical: isCompactLandscape ? 6 : 12,
              borderBottomWidth: 2,
              borderBottomColor: c.border,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image
                source={require('../assets/images/icon.png')}
                style={{ width: isCompactLandscape ? 26 : 32, height: isCompactLandscape ? 26 : 32, borderRadius: 6 }}
                accessibilityLabel="Aviate.Navigate.Communicate logo"
              />
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                accessibilityLabel={`Card ${step + 1} of ${INTRO_CARD_COUNT}`}
                testID="intro-progress-dots"
              >
                {INTRO_CARDS.map((item) => (
                  <View
                    key={item.index}
                    style={{
                      width: item.index === step ? 20 : 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: item.index === step ? c.signal : c.border,
                      borderWidth: 1,
                      borderColor: c.ink,
                    }}
                  />
                ))}
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip intro and go to Aviate"
              testID="intro-skip"
              onPress={finishToAviate}
              style={{
                minHeight: 48,
                minWidth: 64,
                paddingHorizontal: 12,
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: 2,
                borderColor: c.ink,
                backgroundColor: c.background,
              }}
            >
              <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
                Skip
              </Text>
            </Pressable>
          </View>

          {/* Scrollable card body so very large text never pushes buttons off screen */}
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{
              paddingHorizontal: isCompactLandscape ? 14 : 18,
              paddingVertical: isCompactLandscape ? 10 : 16,
              gap: isCompactLandscape ? 8 : 14,
            }}
            showsVerticalScrollIndicator
            onLayout={(e) => setBodyViewportH(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => setBodyContentH(h)}
            onScroll={(e) => setBodyScrollY(e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={32}
          >
            <Text
              accessibilityRole="header"
              testID={`intro-card-title-${step + 1}`}
              style={{
                color: c.foreground,
                fontFamily: DISPLAY,
                fontWeight: '800',
                fontSize: ui.fs(isCompactLandscape ? 22 : 26),
                lineHeight: ui.fs(isCompactLandscape ? 26 : 30),
                textTransform: 'uppercase',
              }}
            >
              {card.title}
            </Text>

            <Text style={{ color: c.foreground, fontSize: ui.fs(isCompactLandscape ? 15 : 17), lineHeight: ui.fs(isCompactLandscape ? 21 : 24) }}>
              {card.body}
            </Text>

            {step === 0 ? (
              <View style={{ gap: isCompactLandscape ? 4 : 8 }}>
                <CheckRow
                  variant="radio"
                  checked={flyChoice === 'fun'}
                  onPress={() => selectFlyChoice('fun')}
                  testID="intro-fly-fun"
                  label="For fun"
                  detail="Uses CASA basic recreational rules."
                />
                <CheckRow
                  variant="radio"
                  checked={flyChoice === 'work_no_reoc'}
                  onPress={() => selectFlyChoice('work_no_reoc')}
                  testID="intro-fly-work-no-reoc"
                  label="For work, no ReOC"
                  detail="Uses CASA basic excluded-category rules."
                />
                <CheckRow
                  variant="radio"
                  checked={flyChoice === 'reoc'}
                  onPress={() => selectFlyChoice('reoc')}
                  testID="intro-fly-reoc"
                  label="Under a ReOC"
                  detail="Leads to importing or setting up your manual."
                />
              </View>
            ) : null}

            {step === 3 ? (
              <View style={{ gap: 10 }}>
                {isRecreationalChoice ? (
                  <Text style={{ color: c.mutedForeground, fontSize: ui.fs(15), lineHeight: ui.fs(21) }}>
                    Flying under a ReOC later? Import your manual here.
                  </Text>
                ) : null}
                <ActionButton
                  secondary={isRecreationalChoice}
                  icon="upload"
                  label="Import a manual"
                  onPress={openImportManual}
                  testID="intro-import-manual"
                />
              </View>
            ) : null}

            {/* Portrait card 5 choices in body; landscape card 5 puts all 3 choices + Back side-by-side in the fixed footer */}
            {step === 4 && !isCompactLandscape ? (
              <View style={{ gap: 10 }}>
                <ActionButton
                  icon="sliders"
                  label="Set up my own ReOC profile"
                  onPress={openSetupProfile}
                  testID="intro-setup-profile"
                />
                <ActionButton
                  secondary
                  icon="eye"
                  label="Look at the demo"
                  onPress={openDemo}
                  testID="intro-look-demo"
                />
                <ActionButton
                  secondary
                  icon="check"
                  label="Start using the app"
                  onPress={finishToAviate}
                  testID="intro-start-app"
                />
              </View>
            ) : null}
          </ScrollView>

          {hasMoreBelow ? (
            <View
              style={{
                paddingVertical: 4,
                paddingHorizontal: 14,
                borderTopWidth: 1,
                borderTopColor: c.border,
                backgroundColor: c.background,
              }}
            >
              <Text
                testID="intro-scroll-hint"
                style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800', textAlign: 'center' }}
              >
                Scroll for more ↓
              </Text>
            </View>
          ) : null}

          {/* Fixed bottom bar outside ScrollView — on landscape card 5, all three choices + Back sit side by side */}
          {step === 4 && isCompactLandscape ? (
            <View
              testID="intro-card5-landscape-actions"
              style={{
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderTopWidth: 2,
                borderTopColor: c.ink,
                backgroundColor: c.card,
              }}
            >
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    icon="sliders"
                    label="Set up ReOC"
                    onPress={openSetupProfile}
                    testID="intro-setup-profile"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    icon="eye"
                    label="Look at demo"
                    onPress={openDemo}
                    testID="intro-look-demo"
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    icon="arrow-left"
                    label="Back"
                    onPress={handleBack}
                    testID="intro-back"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    icon="check"
                    label="Start app"
                    onPress={finishToAviate}
                    testID="intro-start-app"
                  />
                </View>
              </View>
            </View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                gap: 10,
                padding: isCompactLandscape ? 10 : 14,
                borderTopWidth: 2,
                borderTopColor: c.ink,
                backgroundColor: c.card,
              }}
            >
              {step > 0 ? (
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    icon="arrow-left"
                    label="Back"
                    onPress={handleBack}
                    testID="intro-back"
                  />
                </View>
              ) : null}
              {step < INTRO_CARD_COUNT - 1 ? (
                <View style={{ flex: 1 }}>
                  <ActionButton
                    icon="arrow-right"
                    label="Next"
                    onPress={handleNext}
                    testID="intro-next"
                  />
                </View>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
