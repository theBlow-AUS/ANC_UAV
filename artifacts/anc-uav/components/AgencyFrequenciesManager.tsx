import { useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, TextField } from '@/components/FieldKit';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { getLocalDateIso } from '@/lib/local-date';
import {
  AGENCY_FREQUENCY_TYPES,
  AGENCY_FREQUENCY_TYPE_LABELS,
  ALL_PROFILES_SCOPE,
  agencyFrequencyStore,
  formatFrequencySource,
  formatFrequencyValue,
  formatOperatorScopeLabel,
  groupAgencyFrequencies,
  isAviationVoiceType,
  useAgencyFrequencies,
  validateAgencyFrequencyDraft,
  type AgencyFrequency,
  type AgencyFrequencyDraft,
  type AgencyFrequencyType,
} from '@/lib/agency-frequencies';
import { useProfiles } from '@/lib/profile-store';

function emptyDraft(defaultScope: string): AgencyFrequencyDraft {
  return {
    name: '',
    type: 'fctaf',
    value: '',
    areaOrScope: '',
    whenToUse: '',
    sourceKind: 'user',
    sourceLabel: '',
    sourcePage: '',
    dateChecked: getLocalDateIso(),
    operatorScope: defaultScope || ALL_PROFILES_SCOPE,
  };
}

function draftFromEntry(entry: AgencyFrequency): AgencyFrequencyDraft {
  return {
    name: entry.name,
    type: entry.type,
    value: entry.value,
    areaOrScope: entry.areaOrScope,
    whenToUse: entry.whenToUse,
    sourceKind: entry.sourceKind,
    sourceLabel: entry.sourceLabel,
    sourcePage: entry.sourcePage,
    dateChecked: entry.dateChecked,
    operatorScope: entry.operatorScope,
  };
}

export function AgencyFrequenciesManager({
  activeOperator,
  openFormInitially = false,
}: {
  activeOperator: string | null;
  openFormInitially?: boolean;
}) {
  const c = useColors();
  const ui = useUi();
  const { entries, readBlocked, storageError } = useAgencyFrequencies();
  const { doc } = useProfiles();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(openFormInitially);
  const [reloading, setReloading] = useState(false);
  const [draft, setDraft] = useState<AgencyFrequencyDraft>(() =>
    emptyDraft(activeOperator || ALL_PROFILES_SCOPE),
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const operatorChoices = useMemo(() => {
    const names = new Set<string>();
    if (activeOperator?.trim()) names.add(activeOperator.trim());
    for (const p of doc?.profiles ?? []) {
      if (p.reoc.trim()) names.add(p.reoc.trim());
    }
    return [ALL_PROFILES_SCOPE, ...Array.from(names)];
  }, [activeOperator, doc]);

  const grouped = useMemo(
    () => groupAgencyFrequencies(entries, activeOperator),
    [entries, activeOperator],
  );

  const liveValidation = useMemo(() => {
    if (!draft.value.trim()) return null;
    return validateAgencyFrequencyDraft({ ...draft, name: draft.name || 'Check' });
  }, [draft]);

  function startNew() {
    setEditingId(null);
    setDraft(emptyDraft(activeOperator || ALL_PROFILES_SCOPE));
    setError(null);
    setNotice(null);
    setFormOpen(true);
  }

  function startEdit(entry: AgencyFrequency) {
    setEditingId(entry.id);
    setDraft(draftFromEntry(entry));
    setError(null);
    setNotice(null);
    setFormOpen(true);
  }

  async function saveDraft() {
    setError(null);
    setNotice(null);
    const res = editingId
      ? await agencyFrequencyStore.update(editingId, draft)
      : await agencyFrequencyStore.add(draft);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFormOpen(false);
    setEditingId(null);
    setNotice(editingId ? 'Agency frequency updated.' : 'Agency frequency saved.');
  }

  function renderEntry(entry: AgencyFrequency, idx: number, total: number) {
    return (
      <View
        key={entry.id}
        testID={`agency-freq-${entry.id}`}
        style={{
          borderTopWidth: 1,
          borderTopColor: c.border,
          paddingTop: 12,
          gap: 6,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ fontSize: ui.fs(16), fontWeight: '800', color: c.foreground, flex: 1 }}>
            {entry.name} · {formatFrequencyValue(entry)}
          </Text>
          <Badge>{AGENCY_FREQUENCY_TYPE_LABELS[entry.type]}</Badge>
          <Badge tone="muted">{formatOperatorScopeLabel(entry.operatorScope)}</Badge>
        </View>
        {entry.areaOrScope ? (
          <Text style={{ fontSize: ui.fs(13), color: c.foreground }}>
            Area / scope: {entry.areaOrScope}
          </Text>
        ) : null}
        {entry.whenToUse ? (
          <Text style={{ fontSize: ui.fs(13), color: c.mutedForeground }}>
            When to use: {entry.whenToUse}
          </Text>
        ) : null}
        <Text style={{ fontSize: ui.fs(12), color: c.mutedForeground }}>
          {formatFrequencySource(entry)}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          <ActionButton label="Edit" icon="edit-2" secondary disabled={readBlocked} onPress={() => startEdit(entry)} />
          <ActionButton
            label="Duplicate"
            icon="copy"
            secondary
            disabled={readBlocked}
            onPress={() => {
              void agencyFrequencyStore.duplicate(entry.id).then((res) => {
                if (!res.ok) setError(res.error);
              });
            }}
          />
          {idx > 0 ? (
            <ActionButton
              label="Move up"
              icon="arrow-up"
              secondary
              disabled={readBlocked}
              onPress={() => void agencyFrequencyStore.move(entry.id, 'up')}
            />
          ) : null}
          {idx < total - 1 ? (
            <ActionButton
              label="Move down"
              icon="arrow-down"
              secondary
              disabled={readBlocked}
              onPress={() => void agencyFrequencyStore.move(entry.id, 'down')}
            />
          ) : null}
          <ActionButton
            label="Delete"
            icon="trash-2"
            secondary
            disabled={readBlocked}
            onPress={() => {
              Alert.alert('Delete agency frequency?', `Remove "${entry.name}" from this device?`, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => void agencyFrequencyStore.remove(entry.id),
                },
              ]);
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <Panel>
      {storageError ? (
        <Callout title={readBlocked ? 'Saved frequencies locked to prevent data loss' : 'Storage issue'} tone="danger">
          {storageError}
        </Callout>
      ) : null}
      {readBlocked ? (
        <ActionButton
          label={reloading ? 'Reloading…' : 'Reload saved frequencies'}
          icon="refresh-cw"
          disabled={reloading}
          testID="reload-agency-frequencies"
          onPress={() => {
            setReloading(true);
            void agencyFrequencyStore.reload().finally(() => setReloading(false));
          }}
        />
      ) : null}
      {error ? <Callout title="Could not save" tone="danger">{error}</Callout> : null}
      {notice ? <Callout title="Saved" tone="good">{notice}</Callout> : null}

      <ActionButton
        label={formOpen ? 'Close frequency form' : 'Add frequency'}
        icon={formOpen ? 'x' : 'plus'}
        disabled={readBlocked}
        onPress={() => (formOpen ? setFormOpen(false) : startNew())}
        testID="add-agency-frequency"
      />

      {formOpen ? (
        <View style={{ borderWidth: 2, borderColor: c.ink, padding: 12, gap: 10, marginTop: 8 }}>
          <Text style={{ fontSize: ui.fs(15), fontWeight: '800', color: c.foreground }}>
            {editingId ? 'Edit agency frequency' : 'Add standing agency frequency'}
          </Text>

          <TextField
            label="Name"
            value={draft.name}
            onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
            placeholder="e.g. Regional FCTAF or Ops Channel 1"
            maxLength={80}
            testID="agency-freq-name"
          />

          <Text style={{ fontSize: ui.fs(13), fontWeight: '800', color: c.mutedForeground }}>Type</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {AGENCY_FREQUENCY_TYPES.map((t: AgencyFrequencyType) => {
              const selected = draft.type === t;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setDraft((d) => ({ ...d, type: t }))}
                  style={{
                    minHeight: 40,
                    justifyContent: 'center',
                    paddingHorizontal: 10,
                    borderWidth: 2,
                    borderColor: c.ink,
                    backgroundColor: selected ? c.ink : 'transparent',
                  }}
                >
                  <Text style={{ color: selected ? c.background : c.foreground, fontWeight: '800', fontSize: ui.fs(12) }}>
                    {AGENCY_FREQUENCY_TYPE_LABELS[t]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label={
              isAviationVoiceType(draft.type)
                ? 'Frequency (MHz, 118.000–136.975)'
                : draft.type === 'uhf_cb'
                  ? 'UHF CB channel number'
                  : 'Frequency, channel or talkgroup'
            }
            value={draft.value}
            onChangeText={(value) => setDraft((d) => ({ ...d, value }))}
            placeholder={
              isAviationVoiceType(draft.type)
                ? 'e.g. 126.7'
                : draft.type === 'uhf_cb'
                  ? 'e.g. 40'
                  : 'Channel name or talkgroup'
            }
            keyboardType={isAviationVoiceType(draft.type) ? 'decimal-pad' : draft.type === 'uhf_cb' ? 'number-pad' : 'default'}
            maxLength={60}
            testID="agency-freq-value"
          />

          {liveValidation && liveValidation.ok && liveValidation.warning ? (
            <Callout title="Unusual channel — double-check" tone="warning">
              {liveValidation.warning}
            </Callout>
          ) : null}

          <TextField
            label="Area or scope"
            value={draft.areaOrScope}
            onChangeText={(areaOrScope) => setDraft((d) => ({ ...d, areaOrScope }))}
            placeholder="e.g. Statewide, Northern district, or site name"
            maxLength={120}
          />
          <TextField
            label="When to use it"
            value={draft.whenToUse}
            onChangeText={(whenToUse) => setDraft((d) => ({ ...d, whenToUse }))}
            placeholder="e.g. Unless an incident FCTAF is assigned"
            maxLength={200}
          />

          <Text style={{ fontSize: ui.fs(13), fontWeight: '800', color: c.mutedForeground }}>Linked operator</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {operatorChoices.map((scope) => {
              const selected = draft.operatorScope === scope;
              return (
                <Pressable
                  key={scope}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setDraft((d) => ({ ...d, operatorScope: scope }))}
                  style={{
                    minHeight: 40,
                    justifyContent: 'center',
                    paddingHorizontal: 10,
                    borderWidth: 2,
                    borderColor: c.ink,
                    backgroundColor: selected ? c.ink : 'transparent',
                  }}
                >
                  <Text style={{ color: selected ? c.background : c.foreground, fontWeight: '800', fontSize: ui.fs(12) }}>
                    {formatOperatorScopeLabel(scope)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={{ fontSize: ui.fs(13), fontWeight: '800', color: c.mutedForeground }}>Source</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['user', 'manual'] as const).map((kind) => {
              const selected = draft.sourceKind === kind;
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setDraft((d) => ({ ...d, sourceKind: kind }))}
                  style={{
                    flex: 1,
                    minHeight: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: c.ink,
                    backgroundColor: selected ? c.ink : 'transparent',
                  }}
                >
                  <Text style={{ color: selected ? c.background : c.foreground, fontWeight: '800', fontSize: ui.fs(12) }}>
                    {kind === 'user' ? 'Entered by you' : 'From a manual'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {draft.sourceKind === 'manual' ? (
            <>
              <TextField
                label="Manual title"
                value={draft.sourceLabel}
                onChangeText={(sourceLabel) => setDraft((d) => ({ ...d, sourceLabel }))}
                placeholder="Manual name"
                maxLength={100}
              />
              <TextField
                label="Page (optional)"
                value={draft.sourcePage}
                onChangeText={(sourcePage) => setDraft((d) => ({ ...d, sourcePage }))}
                placeholder="e.g. 42"
                maxLength={20}
              />
            </>
          ) : null}

          <TextField
            label="Date checked"
            value={draft.dateChecked}
            onChangeText={(dateChecked) => setDraft((d) => ({ ...d, dateChecked }))}
            placeholder="YYYY-MM-DD"
            maxLength={30}
          />

          {error ? <Callout title="Check the details" tone="danger">{error}</Callout> : null}

          <ActionButton
            label={editingId ? 'Save changes' : 'Save agency frequency'}
            icon="save"
            onPress={() => void saveDraft()}
            testID="save-agency-frequency"
          />
        </View>
      ) : null}

      {entries.length === 0 ? (
        <Text style={{ fontSize: ui.fs(13), lineHeight: 19, color: c.mutedForeground, marginTop: 8 }}>
          No standing agency frequencies saved yet. Add your operator’s standing FCTAF, CTAF, UHF CB, or agency radio channels here.
        </Text>
      ) : (
        <View style={{ gap: 12, marginTop: 8 }}>
          {grouped.activeOperatorEntries.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: ui.fs(14), fontWeight: '800', color: c.primary, textTransform: 'uppercase' }}>
                {grouped.activeOperator} (active operator)
              </Text>
              {grouped.activeOperatorEntries.map((entry) =>
                renderEntry(entry, entries.findIndex((e) => e.id === entry.id), entries.length),
              )}
            </View>
          ) : null}

          {grouped.allProfilesEntries.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: ui.fs(13), fontWeight: '800', color: c.foreground, textTransform: 'uppercase' }}>
                All profiles
              </Text>
              {grouped.allProfilesEntries.map((entry) =>
                renderEntry(entry, entries.findIndex((e) => e.id === entry.id), entries.length),
              )}
            </View>
          ) : null}

          {grouped.otherOperators.map((bucket) => (
            <View key={bucket.operator} style={{ gap: 6 }}>
              <Text style={{ fontSize: ui.fs(13), fontWeight: '800', color: c.mutedForeground, textTransform: 'uppercase' }}>
                {bucket.operator} (other operator)
              </Text>
              {bucket.entries.map((entry) =>
                renderEntry(entry, entries.findIndex((e) => e.id === entry.id), entries.length),
              )}
            </View>
          ))}
        </View>
      )}
    </Panel>
  );
}
