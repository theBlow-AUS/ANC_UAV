import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Panel, SectionHeading, Seg, TextField } from '@/components/FieldKit';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  OPERATION_TYPES,
  PROCEDURE_SITUATION_LABELS,
  flightProcedureStore,
  formatProcedureSource,
  inferProfileOperationType,
  useFlightProcedures,
  type FlightProcedureEntry,
  type OperationType,
  type ProcedureSituation,
} from '@/lib/flight-procedures';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

const SITUATION_OPTIONS: readonly [ProcedureSituation, string][] = [
  ['crewed_aircraft_nearby', 'Crewed aircraft'],
  ['loss_of_comms', 'Loss of comms'],
  ['fly_away_lost_link', 'Fly-away / link'],
  ['traffic_avoidance_script', 'Traffic script'],
  ['other_radio_script', 'Other script'],
];

export function ProceduresManager() {
  const c = useColors();
  const ui = useUi();
  const { doc } = useProfiles();
  const { entries, readBlocked, storageError } = useFlightProcedures();
  const active = findVersion(doc, doc?.activeVersionId ?? null);
  const activeOpType: OperationType = active ? inferProfileOperationType(active.profile, active.version) : 'VLOS';

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [situation, setSituation] = useState<ProcedureSituation>('crewed_aircraft_nearby');
  const [operationType, setOperationType] = useState<OperationType>(activeOpType);
  const [exactWording, setExactWording] = useState('');
  const [document, setDocument] = useState('');
  const [version, setVersion] = useState('');
  const [page, setPage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [mismatchAck, setMismatchAck] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const profileEntries = active
    ? entries.filter((e) => e.profileId === active.profile.id && e.versionId === active.version.id)
    : [];

  const opMismatch = Boolean(active) && operationType !== activeOpType;

  function startNew() {
    setEditingId(null);
    setSituation('crewed_aircraft_nearby');
    setOperationType(activeOpType);
    setExactWording('');
    setDocument(active?.version.manual || active?.profile.name || '');
    setVersion(active?.version.label || '');
    setPage('');
    setConfirmed(false);
    setMismatchAck(false);
    setFeedback(null);
    setAdding(true);
  }

  function startEdit(entry: FlightProcedureEntry) {
    setEditingId(entry.id);
    setSituation(entry.situation);
    setOperationType(entry.operationType);
    setExactWording(entry.exactWording);
    setDocument(entry.document);
    setVersion(entry.version);
    setPage(entry.page);
    setConfirmed(false);
    setMismatchAck(false);
    setFeedback(null);
    setAdding(true);
  }

  async function saveEntry(forceMismatch = false) {
    if (!active || busy) return;
    if (opMismatch && !mismatchAck && !forceMismatch) {
      setMismatchAck(true);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (editingId) {
        const res = await flightProcedureStore.update(editingId, {
          profileId: active.profile.id,
          versionId: active.version.id,
          situation,
          operationType,
          exactWording,
          document,
          version,
          page,
          dateConfirmed: '',
          confirmed: false,
        });
        if (!res.ok) {
          setFeedback(res.error);
          return;
        }
        setAdding(false);
        setEditingId(null);
        setMismatchAck(false);
        setFeedback(
          res.resetToUnconfirmed
            ? 'Changes saved as unconfirmed. Check the updated wording against your manual, then confirm it before it appears on flying screens.'
            : 'Saved as draft (unconfirmed — not shown on flying screens).',
        );
      } else {
        const res = await flightProcedureStore.add({
          profileId: active.profile.id,
          versionId: active.version.id,
          situation,
          operationType,
          exactWording,
          document,
          version,
          page,
          dateConfirmed: confirmed ? new Date().toISOString().slice(0, 10) : '',
          confirmed,
        });
        if (!res.ok) {
          setFeedback(res.error);
          return;
        }
        setAdding(false);
        setEditingId(null);
        setMismatchAck(false);
        setFeedback(confirmed ? 'Saved and confirmed for this profile version.' : 'Saved as draft (unconfirmed — not shown on flying screens).');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View testID="procedures-manager" style={{ marginTop: 12 }}>
      <SectionHeading
        title="Manual procedures & scripts"
        detail="Exact wording from your manual, linked to the active profile version. Nothing appears on flying screens until you confirm it matches your manual."
      />

      {readBlocked ? (
        <Panel>
          <Callout title="Procedures storage" tone="danger">
            {storageError ?? 'Saved procedures could not be read. Writes are blocked so original data is not overwritten.'}
          </Callout>
          <ActionButton icon="refresh-cw" label="Reload saved procedures" onPress={() => void flightProcedureStore.reload()} testID="reload-procedures" />
        </Panel>
      ) : null}

      {!active ? (
        <Panel>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
            Select and activate a ReOC profile version above to record manual procedures and radio scripts for it.
          </Text>
        </Panel>
      ) : (
        <>
          <Panel>
            <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
              Active version: {active.profile.reoc} · {active.profile.name} v{active.version.label} ({activeOpType})
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
              VLOS, EVLOS, and BVLOS entries are kept separate. "Confirmed" means the text matches your manual — not that anyone has approved it.
            </Text>
            {feedback ? (
              <Text accessibilityRole="alert" testID="procedures-feedback" style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
                {feedback}
              </Text>
            ) : null}
            {!adding ? (
              <ActionButton icon="plus" label="Add procedure or script" disabled={readBlocked || busy} onPress={startNew} testID="add-procedure" />
            ) : null}
          </Panel>

          {adding ? (
            <Panel>
              <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
                {editingId ? 'Edit procedure (resets confirmation)' : 'New procedure or script'}
              </Text>
              {editingId ? (
                <Callout title="Editing resets confirmation" tone="warning">
                  Saving changes to wording, situation, operation type, document, version, or page resets this entry to unconfirmed. Confirm it separately after saving.
                </Callout>
              ) : null}
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>Situation</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {SITUATION_OPTIONS.map(([val, label]) => (
                  <Pressable
                    key={val}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: situation === val }}
                    onPress={() => setSituation(val)}
                    style={{
                      minHeight: 48,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: c.ink,
                      backgroundColor: situation === val ? c.ink : c.background,
                    }}
                  >
                    <Text style={{ color: situation === val ? c.background : c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Seg
                label="Operation type"
                value={operationType}
                onChange={(next) => {
                  setOperationType(next);
                  setMismatchAck(false);
                }}
                options={OPERATION_TYPES.map((op) => [op, op] as const)}
              />
              {opMismatch ? (
                <Callout title="Different operation type" tone="warning">
                  <Text testID="procedure-op-mismatch-warning" style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
                    {`This procedure is for ${operationType}, but the active profile is ${activeOpType}. It will not appear on flying screens while this ${activeOpType} profile is in use.`}
                  </Text>
                </Callout>
              ) : null}
              <TextField
                label="Exact wording from manual"
                value={exactWording}
                onChangeText={setExactWording}
                placeholder="Type or paste the document’s exact wording"
                multiline
                testID="procedure-wording"
              />
              <TextField label="Source document" value={document} onChangeText={setDocument} placeholder="e.g. RPAS Operations Manual" testID="procedure-document" />
              <TextField label="Document version" value={version} onChangeText={setVersion} placeholder="e.g. 4.2" testID="procedure-version" />
              <TextField label="Page / section" value={page} onChangeText={setPage} placeholder="e.g. p. 42" testID="procedure-page" />
              {!editingId ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: confirmed }}
                  onPress={() => setConfirmed((v) => !v)}
                  testID="procedure-confirm-checkbox"
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Badge tone={confirmed ? 'good' : 'muted'}>{confirmed ? 'CONFIRMED' : 'DRAFT'}</Badge>
                  <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                    Confirm this exact wording matches my manual (does not imply regulatory approval)
                  </Text>
                </Pressable>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label={busy ? 'Saving…' : mismatchAck && opMismatch ? `Save ${operationType} anyway` : 'Save'}
                    icon="check"
                    disabled={busy}
                    onPress={() => void saveEntry(mismatchAck)}
                    testID="procedure-save"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton secondary label="Cancel" onPress={() => { setAdding(false); setMismatchAck(false); }} testID="procedure-cancel" />
                </View>
              </View>
            </Panel>
          ) : null}

          {profileEntries.map((entry) => {
            const siblings = profileEntries.filter(
              (other) => other.situation === entry.situation && other.operationType === entry.operationType,
            );
            const sibIdx = siblings.findIndex((other) => other.id === entry.id);
            const askingDelete = confirmDeleteId === entry.id;
            return (
              <Panel key={entry.id}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Badge tone={entry.confirmed ? 'warning' : 'muted'}>
                    {entry.confirmed ? 'CONFIRMED · UNVERIFIED' : 'DRAFT · NOT SHOWN ON FLYING SCREENS'}
                  </Badge>
                  <Badge tone="muted">{entry.operationType}</Badge>
                </View>
                {entry.carriedFromVersion && !entry.confirmed ? (
                  <Callout title="Carried over — review required" tone="warning">
                    {`Carried from version ${entry.carriedFromVersion}. Check it against your current manual, then confirm.`}
                  </Callout>
                ) : null}
                <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
                  {PROCEDURE_SITUATION_LABELS[entry.situation]} ({entry.operationType})
                </Text>
                <Text selectable style={{ color: c.foreground, fontSize: ui.fs(15), lineHeight: ui.fs(22) }}>
                  {entry.exactWording}
                </Text>
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                  {formatProcedureSource(entry)}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <ActionButton
                    secondary
                    label={entry.confirmed ? 'Unconfirm' : 'Confirm'}
                    disabled={readBlocked || busy}
                    onPress={() => void flightProcedureStore.setConfirmed(entry.id, !entry.confirmed)}
                    testID={`procedure-toggle-${entry.id}`}
                  />
                  <ActionButton secondary label="Edit" disabled={readBlocked || busy} onPress={() => startEdit(entry)} testID={`procedure-edit-${entry.id}`} />
                  {siblings.length > 1 ? (
                    <>
                      <ActionButton
                        secondary
                        icon="arrow-up"
                        label="Up"
                        disabled={readBlocked || busy || sibIdx <= 0}
                        onPress={() => void flightProcedureStore.move(entry.id, 'up')}
                        testID={`procedure-up-${entry.id}`}
                      />
                      <ActionButton
                        secondary
                        icon="arrow-down"
                        label="Down"
                        disabled={readBlocked || busy || sibIdx >= siblings.length - 1}
                        onPress={() => void flightProcedureStore.move(entry.id, 'down')}
                        testID={`procedure-down-${entry.id}`}
                      />
                    </>
                  ) : null}
                  <ActionButton
                    secondary
                    label="Delete"
                    disabled={readBlocked || busy}
                    onPress={() => setConfirmDeleteId(askingDelete ? null : entry.id)}
                    testID={`procedure-delete-${entry.id}`}
                  />
                </View>
                {askingDelete ? (
                  <View accessibilityRole="alert" style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 8, gap: 8 }}>
                    <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                      {`Delete "${PROCEDURE_SITUATION_LABELS[entry.situation]}" (${entry.operationType}) from this profile version?`}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Pressable
                        accessibilityRole="button"
                        testID={`procedure-confirm-delete-${entry.id}`}
                        onPress={() => {
                          setConfirmDeleteId(null);
                          void flightProcedureStore.remove(entry.id);
                        }}
                        style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: c.destructive, paddingHorizontal: 12 }}
                      >
                        <Text style={{ color: c.destructiveForeground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
                          Delete
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        testID={`procedure-cancel-delete-${entry.id}`}
                        onPress={() => setConfirmDeleteId(null)}
                        style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.ink, paddingHorizontal: 12 }}
                      >
                        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
                          Keep
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </Panel>
            );
          })}
        </>
      )}
    </View>
  );
}
