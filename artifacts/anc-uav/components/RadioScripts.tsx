import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Panel, TextField } from '@/components/FieldKit';
import { useEffectiveOperatingSource } from '@/components/SourceChooser';
import { SAMPLE_RADIO_SCRIPTS } from '@/data/general-reference';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  PROCEDURE_SITUATION_LABELS,
  confirmedProceduresForVersion,
  formatProcedureSource,
  inferProfileOperationType,
  useFlightProcedures,
} from '@/lib/flight-procedures';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { toolSessionStore, useToolSession } from '@/lib/tool-session-store';

export type ResolvedScriptItem = {
  id: string;
  title: string;
  when: string;
  sourceLabel: string;
  isSample: boolean;
  fields: readonly (readonly [string, string])[];
  build: (vals: Record<string, string>) => string;
};

/**
 * Resolve scripts list with stable IDs ('ctaf', 'twr', 'air', 'end').
 * A confirmed traffic_avoidance_script replaces ONLY the 'air' sample (keeping ID 'air'),
 * leaving other sample scripts intact. Confirmed other_radio_script entries are added alongside.
 */
export function resolveCommsScripts(params: {
  source: 'recreational' | 'demo' | 'reoc';
  confirmedScripts: ReturnType<typeof confirmedProceduresForVersion>;
}): ResolvedScriptItem[] {
  const confirmedTraffic =
    params.source === 'reoc'
      ? params.confirmedScripts.find((e) => e.situation === 'traffic_avoidance_script') ?? null
      : null;
  const confirmedOthers =
    params.source === 'reoc'
      ? params.confirmedScripts.filter((e) => e.situation === 'other_radio_script')
      : [];

  const baseScripts: ResolvedScriptItem[] = SAMPLE_RADIO_SCRIPTS.map((s) => {
    if (s.id === 'air' && confirmedTraffic) {
      return {
        id: 'air',
        title: 'Traffic avoidance',
        when: `${confirmedTraffic.operationType} · confirmed from manual`,
        sourceLabel: `Confirmed from manual · ${formatProcedureSource(confirmedTraffic)}`,
        isSample: false,
        fields: [],
        build: () => confirmedTraffic.exactWording,
      };
    }
    return {
      id: s.id,
      title: s.title,
      when: s.when,
      sourceLabel: 'Sample wording, not from your manual',
      isSample: true,
      fields: s.fields.map(([k, label]) => [k, s.id === 'air' && k === 'cs' ? 'Crewed aircraft callsign' : label] as const),
      build: s.build,
    };
  });

  const extraScripts: ResolvedScriptItem[] = confirmedOthers.map((entry, idx) => ({
    id: entry.id,
    title: confirmedOthers.length > 1 ? `${PROCEDURE_SITUATION_LABELS[entry.situation]} ${idx + 1}` : PROCEDURE_SITUATION_LABELS[entry.situation],
    when: `${entry.operationType} · confirmed from manual`,
    sourceLabel: `Confirmed from manual · ${formatProcedureSource(entry)}`,
    isSample: false,
    fields: [],
    build: () => entry.exactWording,
  }));

  return [...baseScripts, ...extraScripts];
}

/** Resolve a requested script ID without silently falling back to a different script when explicitly linked. */
export function selectCommsScript(
  scripts: readonly ResolvedScriptItem[],
  explicitId: string | undefined,
  sessionId: string | null,
): { selected: ResolvedScriptItem | null; missingId: string | null } {
  if (explicitId) {
    const match = scripts.find((s) => s.id === explicitId);
    if (match) return { selected: match, missingId: null };
    return { selected: null, missingId: explicitId };
  }
  const bySession = sessionId ? scripts.find((s) => s.id === sessionId) : null;
  return { selected: bySession ?? scripts[0] ?? null, missingId: null };
}

/** Compact single-script picker with ?sc= deep link support. */
export function RadioScripts({ forcedScriptId }: { forcedScriptId?: string }) {
  const c = useColors();
  const ui = useUi();
  const { sc } = useLocalSearchParams<{ sc?: string }>();
  const { source } = useEffectiveOperatingSource();
  const { doc } = useProfiles();
  const { entries } = useFlightProcedures();
  const session = useToolSession();
  const activeProfile = findVersion(doc, doc?.activeVersionId ?? null);
  const opType = activeProfile ? inferProfileOperationType(activeProfile.profile, activeProfile.version) : 'VLOS';
  const confirmedScripts = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType).filter(
        (e) => e.situation === 'traffic_avoidance_script' || e.situation === 'other_radio_script',
      )
    : [];

  const scripts = resolveCommsScripts({ source, confirmedScripts });
  const explicitId = forcedScriptId ?? (typeof sc === 'string' && sc.trim() ? sc.trim() : undefined);
  const { selected, missingId } = selectCommsScript(scripts, explicitId, session.commsScriptId);

  useEffect(() => {
    if (explicitId && selected && session.commsScriptId !== explicitId) {
      toolSessionStore.patch({ commsScriptId: explicitId });
    }
  }, [explicitId, selected, session.commsScriptId]);

  const [vals, setVals] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [showFields, setShowFields] = useState(false);

  const renderedText = selected
    ? selected.build(
        Object.fromEntries(selected.fields.map(([k, label]) => [k, vals[selected.id + k]?.trim() || `[${label}]`])),
      )
    : '';

  return (
    <View testID="radio-scripts-picker" style={{ paddingBottom: 16 }}>
      {/* Compact 2-column grid picker so the active script stays completely visible above the Traffic bar on 390x844 */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginBottom: 8 }}>
        {scripts.map((s) => {
          const active = selected?.id === s.id;
          return (
            <View key={s.id} style={{ width: '50%', padding: 3 }}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                testID={`script-pill-${s.id}`}
                onPress={() => {
                  if (sc) router.setParams({ sc: undefined });
                  toolSessionStore.patch({ commsScriptId: s.id });
                  setCopied(false);
                  setCopyError(false);
                }}
                style={{
                  minHeight: 48,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  justifyContent: 'center',
                  borderWidth: 2,
                  borderColor: c.ink,
                  backgroundColor: active ? c.ink : c.card,
                }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    color: active ? c.background : c.foreground,
                    fontFamily: DISPLAY,
                    fontWeight: '800',
                    fontSize: ui.fs(14),
                    textTransform: 'uppercase',
                  }}
                >
                  {s.title}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {missingId ? (
        <Callout title="Linked script not found" tone="warning">
          <Text testID="missing-script-notice" style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
            {`The linked script ("${missingId}") does not exist for this source. Choose one of the available scripts above.`}
          </Text>
        </Callout>
      ) : null}

      {/* Active script card — visible without scrolling */}
      {selected ? (
        <Panel style={{ borderLeftColor: c.signal, borderLeftWidth: 8 }}>
          <Badge tone="warning">{selected.isSample ? 'SAMPLE WORDING, NOT FROM YOUR MANUAL' : 'CONFIRMED FROM MANUAL · UNVERIFIED'}</Badge>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(24), textTransform: 'uppercase' }} testID="active-script-title">
            {selected.title}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
            {selected.when} · {selected.sourceLabel}
          </Text>
          <Text selectable style={{ color: c.foreground, fontSize: ui.fs(19), lineHeight: ui.fs(25), fontWeight: '700', marginVertical: 4 }} testID="active-script-body">
            {renderedText}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 140 }}>
              <ActionButton
                secondary
                icon="copy"
                label={copied ? 'Copied' : 'Copy script'}
                onPress={async () => {
                  setCopyError(false);
                  try {
                    await Clipboard.setStringAsync(renderedText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                  } catch {
                    setCopyError(true);
                  }
                }}
              />
            </View>
            {selected.fields.length > 0 ? (
              <View style={{ flex: 1, minWidth: 140 }}>
                <ActionButton
                  secondary
                  icon="edit-3"
                  label={showFields ? 'Hide blanks' : 'Fill blanks'}
                  onPress={() => setShowFields((v) => !v)}
                  testID="script-fill-toggle"
                />
              </View>
            ) : null}
          </View>
          {copyError ? (
            <Text accessibilityRole="alert" style={{ color: c.destructive, fontSize: ui.fs(14) }}>
              Could not copy. Select the script text to copy it manually.
            </Text>
          ) : null}
          {showFields && selected.fields.length > 0 ? (
            <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
              {selected.fields.map(([k, label]) => (
                <TextField
                  key={k}
                  label={label}
                  value={vals[selected.id + k] ?? ''}
                  onChangeText={(t) => setVals((p) => ({ ...p, [selected.id + k]: t }))}
                />
              ))}
            </View>
          ) : null}
        </Panel>
      ) : null}
    </View>
  );
}
