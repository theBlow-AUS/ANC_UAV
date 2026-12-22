import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, DISPLAY, Panel, TextField } from '@/components/FieldKit';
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

/** Resolve scripts list: confirmed manual scripts replace samples for active ReOC profile. */
export function resolveCommsScripts(params: {
  source: 'recreational' | 'demo' | 'reoc';
  confirmedScripts: ReturnType<typeof confirmedProceduresForVersion>;
}): ResolvedScriptItem[] {
  if (params.source === 'reoc' && params.confirmedScripts.length > 0) {
    return params.confirmedScripts.map((entry) => ({
      id: entry.situation === 'traffic_avoidance_script' ? 'traffic-alert' : entry.id,
      title: PROCEDURE_SITUATION_LABELS[entry.situation],
      when: `${entry.operationType} · confirmed from manual`,
      sourceLabel: `Confirmed from manual · ${formatProcedureSource(entry)}`,
      isSample: false,
      fields: [],
      build: () => entry.exactWording,
    }));
  }
  return SAMPLE_RADIO_SCRIPTS.map((s) => ({
    id: s.id,
    title: s.title,
    when: s.when,
    sourceLabel: 'Sample wording, not from your manual',
    isSample: true,
    fields: s.fields,
    build: s.build,
  }));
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
  const requestedId = forcedScriptId ?? sc ?? session.commsScriptId ?? scripts[0]?.id ?? 'ctaf';
  const selected = scripts.find((s) => s.id === requestedId) ?? scripts[0];

  useEffect(() => {
    if (sc && session.commsScriptId !== sc) {
      toolSessionStore.patch({ commsScriptId: sc });
    }
  }, [sc, session.commsScriptId]);

  const [vals, setVals] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [showFields, setShowFields] = useState(false);

  if (!selected) return null;

  const renderedText = selected.build(
    Object.fromEntries(selected.fields.map(([k, label]) => [k, vals[selected.id + k]?.trim() || `[${label}]`])),
  );

  return (
    <View testID="radio-scripts-picker">
      {/* Compact horizontal/wrap picker: one script shown at a time */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {scripts.map((s) => {
          const active = s.id === selected.id;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              testID={`script-pill-${s.id}`}
              onPress={() => {
                toolSessionStore.patch({ commsScriptId: s.id });
                setCopied(false);
                setCopyError(false);
              }}
              style={{
                minHeight: 48,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: c.ink,
                backgroundColor: active ? c.ink : c.card,
              }}
            >
              <Text style={{ color: active ? c.background : c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
                {s.title}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Active script card — visible without scrolling */}
      <Panel style={{ borderLeftColor: c.signal, borderLeftWidth: 8 }}>
        <Badge tone="warning">{selected.isSample ? 'SAMPLE WORDING, NOT FROM YOUR MANUAL' : 'CONFIRMED FROM MANUAL · UNVERIFIED'}</Badge>
        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(26), textTransform: 'uppercase' }} testID="active-script-title">
          {selected.title}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
          {selected.when} · {selected.sourceLabel}
        </Text>
        <Text selectable style={{ color: c.foreground, fontSize: ui.fs(20), lineHeight: ui.fs(27), fontWeight: '700', marginVertical: 6 }} testID="active-script-body">
          {renderedText}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <View style={{ flex: 1 }}>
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
            <View style={{ flex: 1 }}>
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
    </View>
  );
}
