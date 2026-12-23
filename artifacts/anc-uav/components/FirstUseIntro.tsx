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

  if (!visible) return null;

  const isExistingUser = ui.operatingSourceExplicit || (profileDoc?.profiles.length ?? 0) > 0;
  const isRecreationalChoice = flyChoice === 'fun' || flyChoice === 'work_no_reoc';
  const card = INTRO_CARDS[step];
  const cardMaxWidth = Math.min(540, width - 24);
  const cardMaxHeight = Math.max(320, height - insets.top - insets.bottom - 32);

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
    if (!isExistingUser) {
      setUi({ introSeen: true, operatingSource: 'demo', operatingSourceExplicit: true });
    } else {
      setUi({ introSeen: true, operatingSource: 'demo', operatingSourceExplicit: true });
    }
    router.navigate('/');
  }

  function handleNext() {
    if (step === 0 && flyChoice === 'reoc') {
      // Lead directly toward card 4 or step through — advancing to card 2 keeps all 5 cards reachable,
      // and on card 1 "Under a ReOC" also lets Next step naturally; jump to card 4 if user taps Next on card 1?
      // Spec: "The first two choose Recreational. The third does not activate anything; it leads to card 4."
      setStep(3);
      return;
    }
    if (step < INTRO_CARD_COUNT - 1) {
      setStep((s) => s + 1);
    } else {
      finishToAviate();
    }
  }

  function handleBack() {
    if (step === 3 && flyChoice === 'reoc') {
      setStep(0);
      return;
    }
    if (step > 0) setStep((s) => s - 1);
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
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
          paddingHorizontal: 12,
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
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderBottomWidth: 2,
              borderBottomColor: c.border,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image
                source={require('../assets/images/icon.png')}
                style={{ width: 32, height: 32, borderRadius: 6 }}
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
            contentContainerStyle={{ padding: 18, gap: 14 }}
            showsVerticalScrollIndicator
          >
            <Text
              accessibilityRole="header"
              testID={`intro-card-title-${step + 1}`}
              style={{
                color: c.foreground,
                fontFamily: DISPLAY,
                fontWeight: '800',
                fontSize: ui.fs(26),
                lineHeight: ui.fs(30),
                textTransform: 'uppercase',
              }}
            >
              {card.title}
            </Text>

            <Text style={{ color: c.foreground, fontSize: ui.fs(17), lineHeight: ui.fs(24) }}>
              {card.body}
            </Text>

            {step === 0 ? (
              <View style={{ gap: 8 }}>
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

            {step === 4 ? (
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

          {/* Fixed bottom Back / Next bar outside the ScrollView */}
          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              padding: 14,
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
        </View>
      </View>
    </Modal>
  );
}
