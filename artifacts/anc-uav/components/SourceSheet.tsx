import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, Badge, CheckRow, DISPLAY, Panel } from '@/components/FieldKit';
import { useEffectiveOperatingSource } from '@/components/SourceChooser';
import { DEMO_BANNER_TEXT, DEMO_OPERATOR, DEMO_PROFILE_NAME } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { findVersion, type OperatingProfile, type ProfileVersion } from '@/lib/operating-profiles';
import { profileStore, useProfiles } from '@/lib/profile-store';
import { setUi, type OperatingSource } from '@/lib/ui-store';

function groupProfilesByReoc(profiles: OperatingProfile[]): Map<string, OperatingProfile[]> {
  const map = new Map<string, OperatingProfile[]>();
  for (const p of profiles) {
    const list = map.get(p.reoc) ?? [];
    list.push(p);
    map.set(p.reoc, list);
  }
  return map;
}

type PendingSwitch =
  | { kind: 'source'; source: OperatingSource; summary: string }
  | { kind: 'profile'; profile: OperatingProfile; version: ProfileVersion; summary: string };

export function SourceBar({ initialOpen = false }: { initialOpen?: boolean }) {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { source } = useEffectiveOperatingSource();
  const { doc, readBlocked } = useProfiles();
  const [open, setOpen] = useState(initialOpen);
  const [pending, setPending] = useState<PendingSwitch | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const active = findVersion(doc, doc?.activeVersionId ?? null);
  const grouped = groupProfilesByReoc(doc?.profiles ?? []);
  const reocs = [...grouped.keys()];

  const barTitle =
    source === 'recreational'
      ? 'Recreational · CASA basic rules'
      : source === 'demo'
        ? `${DEMO_OPERATOR} · ${DEMO_PROFILE_NAME}`
        : active
          ? `${active.profile.reoc} · ${active.profile.name} v${active.version.label}`
          : 'My ReOC · No profile in use';

  const barTag =
    source === 'demo' ? 'DEMO' : source === 'recreational' ? 'CASA' : 'REOC';

  async function confirmPending() {
    if (!pending || busy) return;
    setBusy(true);
    setSwitchError(null);
    try {
      if (pending.kind === 'source') {
        setUi({ operatingSource: pending.source, operatingSourceExplicit: true });
      } else {
        const res = await profileStore.select(pending.version.id);
        if (!res.ok) {
          setSwitchError(res.error);
          return;
        }
        setUi({ operatingSource: 'reoc', operatingSourceExplicit: true });
      }
      setPending(null);
      setOpen(false);
    } catch {
      setSwitchError('Could not switch profile on this device. Your operating source was not changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Operating source: ${barTitle}. Tap to change source or profile.`}
        testID="aviate-source-bar"
        onPress={() => {
          setPending(null);
          setSwitchError(null);
          setOpen(true);
        }}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: c.card,
          borderWidth: 2,
          borderColor: c.ink,
          borderLeftWidth: 8,
          borderLeftColor: source === 'demo' ? c.signal : c.ink,
          paddingHorizontal: 12,
          paddingVertical: 8,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>
            SOURCE · {barTag}
          </Text>
          <Text
            numberOfLines={1}
            style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}
          >
            {barTitle}
          </Text>
        </View>
        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
          Change
        </Text>
        <Feather name="chevron-down" size={20} color={c.foreground} />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.background, paddingTop: Math.max(insets.top, 12) }} testID="source-sheet">
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingBottom: 10,
              borderBottomWidth: 3,
              borderBottomColor: c.ink,
            }}
          >
            <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(26), textTransform: 'uppercase' }}>
              Operating source
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close source sheet"
              testID="source-sheet-close"
              onPress={() => setOpen(false)}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.ink }}
            >
              <Feather name="x" size={22} color={c.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24), gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' }}>
            {switchError ? (
              <Panel style={{ borderLeftColor: c.destructive, borderLeftWidth: 8 }}>
                <Text accessibilityRole="alert" testID="source-switch-error" style={{ color: c.destructive, fontSize: ui.fs(15), fontWeight: '800' }}>
                  {switchError}
                </Text>
              </Panel>
            ) : null}
            {pending ? (
              <Panel style={{ borderLeftColor: c.signal, borderLeftWidth: 8 }}>
                <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(20), textTransform: 'uppercase' }}>
                  What will change
                </Text>
                <Text style={{ color: c.foreground, fontSize: ui.fs(15), lineHeight: ui.fs(21) }} testID="source-switch-preview">
                  {pending.summary}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton secondary label="Cancel" onPress={() => { setPending(null); setSwitchError(null); }} testID="source-cancel-switch" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label={busy ? 'Switching…' : 'Confirm switch'} icon="check" disabled={busy} onPress={confirmPending} testID="source-confirm-switch" />
                  </View>
                </View>
              </Panel>
            ) : null}

            <Panel>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>CHOOSE SOURCE</Text>
              <CheckRow
                variant="radio"
                checked={source === 'recreational'}
                label="Recreational (CASA basic rules)"
                detail="Standard CASA excluded/recreational limits."
                testID="sheet-source-recreational"
                onPress={() =>
                  setPending({
                    kind: 'source',
                    source: 'recreational',
                    summary:
                      'Aviate and Traffic will show the CASA basic rules summary. No operator manual limits, aircraft distances, or radio scripts will be shown on Traffic.',
                  })
                }
              />
              {!ui.hideDemo ? (
                <CheckRow
                  variant="radio"
                  checked={source === 'demo'}
                  label="Demo ReOC (not for flight)"
                  detail="Read-only invented example profile."
                  testID="sheet-source-demo"
                  onPress={() =>
                    setPending({
                      kind: 'source',
                      source: 'demo',
                      summary: `Aviate, Comms, and Traffic will show invented example figures marked "${DEMO_BANNER_TEXT}". Never use Demo figures for flight.`,
                    })
                  }
                />
              ) : null}
              <CheckRow
                variant="radio"
                checked={source === 'reoc'}
                label="My ReOC profile"
                detail={active ? `${active.profile.reoc} · ${active.profile.name} v${active.version.label}` : 'Select a saved profile below.'}
                testID="sheet-source-reoc"
                onPress={() =>
                  setPending({
                    kind: 'source',
                    source: 'reoc',
                    summary: active
                      ? `Aviate, Comms, and Traffic will use ${active.profile.reoc} · ${active.profile.name} v${active.version.label}, its standing agency frequencies, and its confirmed manual procedures.`
                      : 'Aviate will show "No profile in use. Choose one." until you select or create a saved profile version.',
                  })
                }
              />
            </Panel>

            <Panel>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>SAVED PROFILES BY OPERATOR</Text>
              {readBlocked ? (
                <Text style={{ color: c.destructive, fontSize: ui.fs(14) }}>
                  Saved profiles could not be read. Open Profiles and ReOC in Settings to reload.
                </Text>
              ) : reocs.length === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                  No saved ReOC profiles yet.
                </Text>
              ) : (
                reocs.map((reoc) => (
                  <View key={reoc} style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8, gap: 6 }}>
                    <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{reoc}</Text>
                    {(grouped.get(reoc) ?? []).map((profile) => {
                      const latest = profile.versions[profile.versions.length - 1];
                      if (!latest) return null;
                      const isCurrent = source === 'reoc' && active?.version.id === latest.id;
                      return (
                        <View key={profile.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '700' }}>
                              {profile.name} · v{latest.label}
                            </Text>
                            {isCurrent ? <Badge tone="warning">IN USE</Badge> : null}
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Use ${profile.name} version ${latest.label}`}
                            testID={`sheet-use-${profile.id}`}
                            onPress={() =>
                              setPending({
                                kind: 'profile',
                                profile,
                                version: latest,
                                summary: `Switch to My ReOC profile: ${profile.reoc} · ${profile.name} v${latest.label}. Aviate limits, aircraft distances, operator frequencies, and confirmed procedures will update to this version.`,
                              })
                            }
                            style={{
                              minHeight: 48,
                              paddingHorizontal: 16,
                              justifyContent: 'center',
                              backgroundColor: isCurrent ? c.card : c.signal,
                              borderWidth: 2,
                              borderColor: c.ink,
                            }}
                          >
                            <Text style={{ color: isCurrent ? c.foreground : c.onSignal, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(16), textTransform: 'uppercase' }}>
                              Use
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))
              )}
            </Panel>

            <Panel>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>LINKS</Text>
              <ActionButton
                icon="upload"
                label="Import operations manual"
                testID="sheet-link-import-manual"
                onPress={() => {
                  setOpen(false);
                  router.push('/import-manual');
                }}
              />
              <ActionButton
                secondary
                icon="plus"
                label="Set up my own"
                testID="sheet-link-setup"
                onPress={() => {
                  setOpen(false);
                  router.push('/setup-profile');
                }}
              />
              <ActionButton
                secondary
                icon="file-text"
                label="ReOC details"
                testID="sheet-link-reoc"
                onPress={() => {
                  setOpen(false);
                  router.push(
                    source === 'demo'
                      ? { pathname: '/reoc-details', params: { demo: '1' } }
                      : active
                        ? { pathname: '/reoc-details', params: { reoc: active.profile.reoc } }
                        : '/reoc-details',
                  );
                }}
              />
              <ActionButton
                secondary
                icon="folder"
                label="Documents and manuals"
                testID="sheet-link-library"
                onPress={() => {
                  setOpen(false);
                  router.push('/library');
                }}
              />
            </Panel>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
