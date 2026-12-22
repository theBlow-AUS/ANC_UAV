import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading, Seg, TextField } from '@/components/FieldKit';
import { DEMO_AIRCRAFT, DEMO_BANNER_TEXT, DEMO_LIMITS, DEMO_MANUAL, DEMO_OPERATOR, DEMO_PROFILE_NAME } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { newAircraftId, parseDistance, type Aircraft } from '@/lib/aircraft';
import {
  AGENCY_FREQUENCY_TYPES,
  AGENCY_FREQUENCY_TYPE_LABELS,
  agencyFrequencyStore,
  validateAgencyFrequencyDraft,
  type AgencyFrequencyType,
} from '@/lib/agency-frequencies';
import {
  PROCEDURE_SITUATION_LABELS,
  flightProcedureStore,
  type OperationType,
  type ProcedureSituation,
} from '@/lib/flight-procedures';
import { OPERATIONS, blankProfileDraft, type Operation, type ProfileDraft } from '@/lib/operating-profiles';
import { profileStore } from '@/lib/profile-store';
import { createBlankReocRecord } from '@/lib/reoc-records';
import { reocStore } from '@/lib/reoc-store';
import {
  createInitialSetupSession,
  setupProfileStore,
  useSetupProfileStore,
  type SetupContactItem,
  type SetupFreqItem,
  type SetupProcItem,
  type SetupStep,
} from '@/lib/setup-profile-store';
import { cleanDialString, isEmergencyDialString, setUi } from '@/lib/ui-store';

const STEP_LABELS: Record<SetupStep, string> = {
  1: '1. Operator',
  2: '2. Limits',
  3: '3. Aircraft',
  4: '4. Manual',
  5: '5. Contacts',
  6: '6. Frequencies',
  7: '7. Procedures',
  8: '8. Save',
};

/** Pure helper returning a completely blank setup state (no demo figures prefilled). */
export function createBlankSetupDraft(): ProfileDraft {
  return blankProfileDraft();
}

export default function SetupProfileScreen() {
  const c = useColors();
  const ui = useUi();
  const { session: savedSession, hydrated, readBlocked, storageError } = useSetupProfileStore();

  const [initialized, setInitialized] = useState(false);
  const [step, setStep] = useState<SetupStep>(1);
  const [showExample, setShowExample] = useState(false);

  // Starts completely blank — never prefilled with demo values
  const [draft, setDraft] = useState<ProfileDraft>(() => createBlankSetupDraft());

  // Step 3 aircraft inputs
  const [acName, setAcName] = useState('');
  const [acDist, setAcDist] = useState('');
  const [acNote, setAcNote] = useState('');

  // Step 5 contacts (optional, with Edit & Remove — B5)
  const [contacts, setContacts] = useState<SetupContactItem[]>([]);
  const [editingCtId, setEditingCtId] = useState<string | null>(null);
  const [ctName, setCtName] = useState('');
  const [ctNum, setCtNum] = useState('');
  const [ctWhen, setCtWhen] = useState('');

  // Step 6 frequencies (optional, ALL 8 types, none preselected, validated immediately — B3, B4, B5)
  const [freqs, setFreqs] = useState<SetupFreqItem[]>([]);
  const [editingFqId, setEditingFqId] = useState<string | null>(null);
  const [fqName, setFqName] = useState('');
  const [fqType, setFqType] = useState<AgencyFrequencyType | null>(null);
  const [fqValue, setFqValue] = useState('');
  const [fqWhen, setFqWhen] = useState('');
  const [fqWarning, setFqWarning] = useState<string | null>(null);

  // Step 7 procedures (optional, with Edit & Remove — B5)
  const [procs, setProcs] = useState<SetupProcItem[]>([]);
  const [editingPrId, setEditingPrId] = useState<string | null>(null);
  const [prSit, setPrSit] = useState<ProcedureSituation>('crewed_aircraft_nearby');
  const [prText, setPrText] = useState('');
  const [prPage, setPrPage] = useState('');
  const [prConfirm, setPrConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedVersionId, setSavedVersionId] = useState<string | null>(null);
  const [savedNotes, setSavedNotes] = useState<string[]>([]);
  const [failedNotes, setFailedNotes] = useState<string[]>([]);
  const [activated, setActivated] = useState(false);

  // B6: Restore saved setup progress across leaving the screen or restarting
  useEffect(() => {
    if (!hydrated || initialized) return;
    setInitialized(true);
    if (savedSession) {
      setStep(savedSession.step);
      setDraft(savedSession.draft);
      setContacts(savedSession.contacts);
      setFreqs(savedSession.freqs);
      setProcs(savedSession.procs);
    }
  }, [hydrated, initialized, savedSession]);

  function persist(next: {
    step?: SetupStep;
    draft?: ProfileDraft;
    contacts?: SetupContactItem[];
    freqs?: SetupFreqItem[];
    procs?: SetupProcItem[];
  }) {
    const s = next.step ?? step;
    const d = next.draft ?? draft;
    const cts = next.contacts ?? contacts;
    const fqs = next.freqs ?? freqs;
    const prs = next.procs ?? procs;
    if (next.step !== undefined) setStep(s);
    if (next.draft !== undefined) setDraft(d);
    if (next.contacts !== undefined) setContacts(cts);
    if (next.freqs !== undefined) setFreqs(fqs);
    if (next.procs !== undefined) setProcs(prs);
    if (!savedVersionId) {
      void setupProfileStore.save({
        version: 1,
        step: s,
        draft: d,
        contacts: cts,
        freqs: fqs,
        procs: prs,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  function discardDraft() {
    const fresh = createInitialSetupSession();
    setStep(1);
    setDraft(fresh.draft);
    setContacts([]);
    setFreqs([]);
    setProcs([]);
    setEditingCtId(null);
    setEditingFqId(null);
    setEditingPrId(null);
    setCtName(''); setCtNum(''); setCtWhen('');
    setFqName(''); setFqType(null); setFqValue(''); setFqWhen(''); setFqWarning(null);
    setPrText(''); setPrPage(''); setPrConfirm(false);
    setError(null);
    setSavedVersionId(null);
    setSavedNotes([]);
    setFailedNotes([]);
    setActivated(false);
    void setupProfileStore.clear();
  }

  const opForProcedures: OperationType =
    draft.operationType === 'EVLOS' ? 'EVLOS' : draft.operationType === 'BVLOS' ? 'BVLOS' : 'VLOS';

  function validateStep1(): boolean {
    if (!draft.reoc.trim()) {
      setError('Enter your operator / ReOC name.');
      return false;
    }
    if (!draft.name.trim()) {
      setError('Enter a profile name (for example VLOS Standard).');
      return false;
    }
    if (!draft.label.trim()) {
      setError('Enter a version label (for example 1.0).');
      return false;
    }
    if (draft.operationType === 'CUSTOM' && !draft.customOperation.trim()) {
      setError('Describe the custom operation type.');
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep2(): boolean {
    for (const [key, label] of [
      ['maxHeightM', 'Max height (m AGL)'],
      ['peopleM', 'Distance from people (m)'],
      ['verticalFt', 'Crewed vertical separation (ft)'],
      ['horizontalM', 'Crewed horizontal separation (m)'],
    ] as const) {
      if (parseDistance(draft[key]) === null) {
        setError(`Enter a positive number for ${label}.`);
        return false;
      }
    }
    setError(null);
    return true;
  }

  function addAircraft() {
    const dist = parseDistance(acDist);
    if (!acName.trim() || dist === null) {
      setError('Enter both an aircraft name and a positive distance in metres.');
      return;
    }
    const item: Aircraft = {
      id: newAircraftId(),
      name: acName.trim().slice(0, 48),
      distanceM: dist,
      source: acNote.trim().slice(0, 120) || 'Entered by you',
    };
    persist({ draft: { ...draft, aircraft: [...draft.aircraft, item] } });
    setAcName('');
    setAcDist('');
    setAcNote('');
    setError(null);
  }

  function saveContact() {
    if (!ctName.trim() || !ctNum.trim()) {
      setError('Enter a contact name or role and a phone number.');
      return;
    }
    if (isEmergencyDialString(ctNum)) {
      setError('Emergency number 000 cannot be saved in ANC UAV. Dial 000 directly on your phone.');
      return;
    }
    if (!cleanDialString(ctNum)) {
      setError('Enter a valid phone number (digits and spaces, optional leading +).');
      return;
    }
    const nextContacts = editingCtId
      ? contacts.map((ct) =>
          ct.id === editingCtId
            ? { ...ct, nameOrRole: ctName.trim(), number: ctNum.trim(), whenToUse: ctWhen.trim() }
            : ct,
        )
      : [
          ...contacts,
          { id: `ct-${Date.now()}-${contacts.length}`, nameOrRole: ctName.trim(), number: ctNum.trim(), whenToUse: ctWhen.trim() },
        ];
    persist({ contacts: nextContacts });
    setEditingCtId(null);
    setCtName('');
    setCtNum('');
    setCtWhen('');
    setError(null);
  }

  function startEditContact(ct: SetupContactItem) {
    setEditingCtId(ct.id);
    setCtName(ct.nameOrRole);
    setCtNum(ct.number);
    setCtWhen(ct.whenToUse);
    setError(null);
  }

  function removeContact(id: string) {
    if (editingCtId === id) {
      setEditingCtId(null);
      setCtName(''); setCtNum(''); setCtWhen('');
    }
    persist({ contacts: contacts.filter((x) => x.id !== id) });
  }

  // B3 & B4: Validate immediately with validateAgencyFrequencyDraft; require explicit type choice (no FCTAF preselect)
  function saveFreq() {
    if (!fqType) {
      setError('Choose a frequency type before adding.');
      return;
    }
    const checked = validateAgencyFrequencyDraft({
      name: fqName,
      type: fqType,
      value: fqValue,
      areaOrScope: '',
      whenToUse: fqWhen,
      sourceKind: 'user',
      sourceLabel: draft.manual.trim(),
      sourcePage: '',
      dateChecked: new Date().toISOString().slice(0, 10),
      operatorScope: draft.reoc.trim() || 'ALL_PROFILES',
    });
    if (!checked.ok) {
      setError(checked.error);
      setFqWarning(null);
      return;
    }
    setFqWarning(checked.warning);
    const nextFreqs = editingFqId
      ? freqs.map((f) =>
          f.id === editingFqId
            ? { ...f, name: checked.value.name, type: checked.value.type, value: checked.value.value, whenToUse: checked.value.whenToUse }
            : f,
        )
      : [
          ...freqs,
          {
            id: `fq-${Date.now()}-${freqs.length}`,
            name: checked.value.name,
            type: checked.value.type,
            value: checked.value.value,
            whenToUse: checked.value.whenToUse,
          },
        ];
    persist({ freqs: nextFreqs });
    setEditingFqId(null);
    setFqName('');
    setFqType(null);
    setFqValue('');
    setFqWhen('');
    setError(null);
  }

  function startEditFreq(f: SetupFreqItem) {
    setEditingFqId(f.id);
    setFqName(f.name);
    setFqType(f.type);
    setFqValue(f.value);
    setFqWhen(f.whenToUse);
    setError(null);
  }

  function removeFreq(id: string) {
    if (editingFqId === id) {
      setEditingFqId(null);
      setFqName(''); setFqType(null); setFqValue(''); setFqWhen('');
    }
    persist({ freqs: freqs.filter((x) => x.id !== id) });
  }

  function saveProc() {
    if (!prText.trim()) {
      setError('Enter the exact wording from your manual.');
      return;
    }
    if (prText.trim().length > 4000) {
      setError('Procedure wording must be 4,000 characters or fewer.');
      return;
    }
    if (prConfirm && !draft.manual.trim()) {
      setError('Enter a manual title in Step 4 before confirming a procedure, or save it as a draft.');
      return;
    }
    const nextProcs = editingPrId
      ? procs.map((p) =>
          p.id === editingPrId
            ? { ...p, situation: prSit, exactWording: prText.trim(), page: prPage.trim(), confirmed: prConfirm }
            : p,
        )
      : [
          ...procs,
          { id: `pr-${Date.now()}-${procs.length}`, situation: prSit, exactWording: prText.trim(), page: prPage.trim(), confirmed: prConfirm },
        ];
    persist({ procs: nextProcs });
    setEditingPrId(null);
    setPrText('');
    setPrPage('');
    setPrConfirm(false);
    setError(null);
  }

  function startEditProc(p: SetupProcItem) {
    setEditingPrId(p.id);
    setPrSit(p.situation);
    setPrText(p.exactWording);
    setPrPage(p.page);
    setPrConfirm(false); // editing leaves unconfirmed until checked again
    setError(null);
  }

  function removeProc(id: string) {
    if (editingPrId === id) {
      setEditingPrId(null);
      setPrText(''); setPrPage(''); setPrConfirm(false);
    }
    persist({ procs: procs.filter((x) => x.id !== id) });
  }

  async function saveAll() {
    if (busy) return;
    if (!validateStep1() || !validateStep2()) return;
    setBusy(true);
    setError(null);
    const notes: string[] = [];
    const failures: string[] = [];
    try {
      // 1. Save operating profile (saving NEVER activates it)
      const res = await profileStore.save(draft);
      if (!res.ok || !res.versionId) {
        setError(res.ok ? 'Could not determine saved version ID.' : res.error);
        return;
      }
      notes.push(`Saved profile: ${draft.reoc.trim()} · ${draft.name.trim()} v${draft.label.trim()} (not yet active).`);

      const updatedDoc = profileStore.get().doc;
      const savedProfile = updatedDoc?.profiles.find((p) => p.versions.some((v) => v.id === res.versionId));

      // 2. Save contacts into a ReOC record if any were entered
      if (contacts.length > 0) {
        const rec = createBlankReocRecord(draft.reoc.trim());
        rec.contacts = contacts.map((ct) => ({
          id: ct.id,
          nameOrRole: ct.nameOrRole,
          number: ct.number,
          whenToUse: ct.whenToUse,
          hours: '',
          isReportingContact: false,
          sourceDocument: 'Entered by you',
          sourcePage: null,
          documentDate: '',
          possiblyOutOfDate: false,
          exactWording: 'Entered by you',
          enteredByUser: true,
        }));
        const recRes = await reocStore.saveRecord(rec);
        if (recRes.ok) notes.push(`Saved ${contacts.length} contact${contacts.length === 1 ? '' : 's'} to ReOC record.`);
        else failures.push(`Contacts failed to save: ${recRes.error}`);
      }

      // 3. Save agency frequencies — name every failure with its reason (B7)
      let freqSaved = 0;
      for (const f of freqs) {
        const fqRes = await agencyFrequencyStore.add({
          name: f.name,
          type: f.type,
          value: f.value,
          areaOrScope: '',
          whenToUse: f.whenToUse,
          sourceKind: 'user',
          sourceLabel: draft.manual.trim(),
          sourcePage: '',
          dateChecked: new Date().toISOString().slice(0, 10),
          operatorScope: draft.reoc.trim(),
        });
        if (fqRes.ok) freqSaved += 1;
        else failures.push(`Frequency "${f.name}" (${f.value}) failed to save: ${fqRes.error}`);
      }
      if (freqSaved > 0) notes.push(`Saved ${freqSaved} standing agency frequenc${freqSaved === 1 ? 'y' : 'ies'}.`);

      // 4. Save procedures — name every failure with its reason (B7)
      let procSaved = 0;
      if (savedProfile) {
        for (const p of procs) {
          const pRes = await flightProcedureStore.add({
            profileId: savedProfile.id,
            versionId: res.versionId,
            situation: p.situation,
            operationType: opForProcedures,
            exactWording: p.exactWording,
            document: draft.manual.trim() || 'Operator manual',
            version: draft.label.trim(),
            page: p.page,
            dateConfirmed: p.confirmed ? new Date().toISOString().slice(0, 10) : '',
            confirmed: p.confirmed,
          });
          if (pRes.ok) procSaved += 1;
          else failures.push(`Procedure "${PROCEDURE_SITUATION_LABELS[p.situation]}" failed to save: ${pRes.error}`);
        }
      } else if (procs.length > 0) {
        failures.push(`${procs.length} procedure(s) could not be linked because the saved profile record was not found.`);
      }
      if (procSaved > 0) notes.push(`Saved ${procSaved} manual procedure${procSaved === 1 ? '' : 's'}.`);

      setSavedVersionId(res.versionId);
      setSavedNotes(notes);
      setFailedNotes(failures);
      // B6: Clear persisted setup draft after saving
      void setupProfileStore.clear();
    } finally {
      setBusy(false);
    }
  }

  async function useSavedProfile() {
    if (!savedVersionId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await profileStore.select(savedVersionId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setUi({ operatingSource: 'reoc', operatingSourceExplicit: true });
      setActivated(true);
    } finally {
      setBusy(false);
    }
  }

  const hasAnyDraftInput = Boolean(
    draft.reoc || draft.name || draft.maxHeightM || draft.peopleM || draft.verticalFt || draft.horizontalM ||
    draft.aircraft.length || contacts.length || freqs.length || procs.length,
  );

  return (
    <Screen eyebrow="Step-by-step setup" title="Set up my own ReOC" subtitle="Starts blank. Only the four limits are required." back>
      {/* Progress line */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 10 }} testID="setup-progress">
        {([1, 2, 3, 4, 5, 6, 7, 8] as SetupStep[]).map((s) => (
          <View
            key={s}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              backgroundColor: step === s ? c.ink : s < step ? c.signal : c.card,
              borderWidth: 1,
              borderColor: c.ink,
            }}
          >
            <Text style={{ color: step === s ? c.background : c.foreground, fontSize: ui.fs(12), fontWeight: '800' }}>
              {STEP_LABELS[s]}
            </Text>
          </View>
        ))}
      </View>

      {readBlocked || storageError ? (
        <Callout title="Setup draft storage" tone="danger">
          {storageError ?? 'Saved setup draft could not be read.'}
        </Callout>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <ActionButton
            secondary
            icon="eye"
            label={showExample ? 'Hide example' : 'See example'}
            onPress={() => setShowExample((v) => !v)}
            testID="setup-see-example"
          />
        </View>
        {hasAnyDraftInput && !savedVersionId ? (
          <View style={{ flex: 1 }}>
            <ActionButton
              secondary
              icon="trash-2"
              label="Discard draft"
              onPress={discardDraft}
              testID="setup-discard-draft"
            />
          </View>
        ) : null}
      </View>

      {showExample ? (
        <Panel>
          <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
          <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
            {`${DEMO_OPERATOR} · ${DEMO_PROFILE_NAME}`}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
            {`Height ${DEMO_LIMITS.maxHeightM} m · People ${DEMO_LIMITS.peopleM} m · Crewed ${DEMO_LIMITS.verticalFt} ft / ${DEMO_LIMITS.horizontalM} m · Manual: ${DEMO_MANUAL} · Aircraft: ${DEMO_AIRCRAFT.map((a) => `${a.name} (${a.distanceM} m)`).join(', ')}`}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
            Read-only example only. Example figures are never copied into your form.
          </Text>
        </Panel>
      ) : null}

      {error ? <Callout title="Check this step" tone="danger">{error}</Callout> : null}

      {step === 1 ? (
        <Panel>
          <SectionHeading title="1. Operator & operation type" />
          <TextField label="Operator / ReOC name" value={draft.reoc} onChangeText={(v) => persist({ draft: { ...draft, reoc: v } })} placeholder="Enter your operator or ReOC name" testID="setup-reoc" />
          <TextField label="Profile name" value={draft.name} onChangeText={(v) => persist({ draft: { ...draft, name: v } })} placeholder="e.g. Standard VLOS" testID="setup-name" />
          <TextField label="Version label" value={draft.label} onChangeText={(v) => persist({ draft: { ...draft, label: v } })} placeholder="e.g. 1.0" testID="setup-label" />
          <Seg
            label="Operation type"
            value={draft.operationType}
            onChange={(v: Operation) => persist({ draft: { ...draft, operationType: v } })}
            options={OPERATIONS.map((o) => [o, o] as const)}
          />
          {draft.operationType === 'CUSTOM' ? (
            <TextField label="Describe custom operation" value={draft.customOperation} onChangeText={(v) => persist({ draft: { ...draft, customOperation: v } })} testID="setup-custom-op" />
          ) : null}
          <ActionButton label="Next" icon="arrow-right" onPress={() => { if (validateStep1()) persist({ step: 2 }); }} testID="setup-next-1" />
        </Panel>
      ) : null}

      {step === 2 ? (
        <Panel>
          <SectionHeading title="2. Four limits (required)" detail="Copy directly from your operator's manual. No defaults are prefilled." />
          <TextField label="Max height (m AGL)" value={draft.maxHeightM} onChangeText={(v) => persist({ draft: { ...draft, maxHeightM: v } })} keyboardType="decimal-pad" placeholder="e.g. 120" testID="setup-max-height" />
          <TextField label="Minimum distance from people (m)" value={draft.peopleM} onChangeText={(v) => persist({ draft: { ...draft, peopleM: v } })} keyboardType="decimal-pad" placeholder="e.g. 30" testID="setup-people" />
          <TextField label="Crewed aircraft vertical separation (ft)" value={draft.verticalFt} onChangeText={(v) => persist({ draft: { ...draft, verticalFt: v } })} keyboardType="decimal-pad" placeholder="e.g. 500" testID="setup-vertical" />
          <TextField label="Crewed aircraft horizontal separation (m)" value={draft.horizontalM} onChangeText={(v) => persist({ draft: { ...draft, horizontalM: v } })} keyboardType="decimal-pad" placeholder="e.g. 1500" testID="setup-horizontal" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 1 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { if (validateStep2()) persist({ step: 3 }); }} testID="setup-next-2" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 3 ? (
        <Panel>
          <SectionHeading title="3. Aircraft & distances (optional)" detail="You can skip this and add aircraft later." />
          <TextField label="Aircraft name" value={acName} onChangeText={setAcName} placeholder="e.g. Matrice 30T" testID="setup-ac-name" />
          <TextField label="Maximum VLOS / operating distance (m)" value={acDist} onChangeText={setAcDist} keyboardType="decimal-pad" placeholder="e.g. 500" testID="setup-ac-dist" />
          <TextField label="Source note (optional)" value={acNote} onChangeText={setAcNote} placeholder="e.g. Ops Manual p. 18" />
          <ActionButton secondary icon="plus" label="Add aircraft" onPress={addAircraft} testID="setup-add-aircraft" />
          {draft.aircraft.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '700', flex: 1 }}>{a.name} · {a.distanceM} m</Text>
              <Pressable onPress={() => persist({ draft: { ...draft, aircraft: draft.aircraft.filter((x) => x.id !== a.id) } })} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.destructive, fontWeight: '800', fontSize: ui.fs(14) }}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 2 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { setError(null); persist({ step: 4 }); }} testID="setup-next-3" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 4 ? (
        <Panel>
          <SectionHeading title="4. Manual title & date (optional)" />
          <TextField label="Manual title" value={draft.manual} onChangeText={(v) => persist({ draft: { ...draft, manual: v } })} placeholder="e.g. RPAS Operations Manual" testID="setup-manual" />
          <TextField label="Effective date or revision note" value={draft.effectiveNote} onChangeText={(v) => persist({ draft: { ...draft, effectiveNote: v } })} placeholder="e.g. Rev 4.2 · 1 Jan 2026" testID="setup-effective" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 3 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { setError(null); persist({ step: 5 }); }} testID="setup-next-4" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 5 ? (
        <Panel>
          <SectionHeading title="5. Operator contacts (optional)" detail="Operational contacts only. 000 is blocked." />
          <TextField label="Name or role" value={ctName} onChangeText={setCtName} placeholder="e.g. Chief Remote Pilot" testID="setup-ct-name" />
          <TextField label="Phone number" value={ctNum} onChangeText={setCtNum} keyboardType="phone-pad" placeholder="e.g. 0400 000 001" testID="setup-ct-num" />
          <TextField label="When to call (optional)" value={ctWhen} onChangeText={setCtWhen} placeholder="e.g. Operational queries" />
          <ActionButton
            secondary
            icon={editingCtId ? 'check' : 'plus'}
            label={editingCtId ? 'Update contact' : 'Add contact'}
            onPress={saveContact}
            testID="setup-add-contact"
          />
          {contacts.map((ct) => (
            <View key={ct.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6, gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                {ct.nameOrRole}: {ct.number}
              </Text>
              <Pressable onPress={() => startEditContact(ct)} testID={`setup-edit-ct-${ct.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => removeContact(ct.id)} testID={`setup-remove-ct-${ct.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.destructive, fontWeight: '800', fontSize: ui.fs(13) }}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 4 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { setError(null); persist({ step: 6 }); }} testID="setup-next-5" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 6 ? (
        <Panel>
          <SectionHeading title="6. Agency frequencies (optional)" detail="Choose a type, then enter the frequency or channel." />
          <TextField label="Frequency or channel name" value={fqName} onChangeText={setFqName} placeholder="e.g. Agency FCTAF" testID="setup-fq-name" />

          {/* B4: All 8 agency frequency types in a wrapping grid (no sideways overflow at 360px, none preselected) */}
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>Type (choose one)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} testID="setup-fq-type-grid">
            {AGENCY_FREQUENCY_TYPES.map((t) => {
              const active = fqType === t;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => { setFqType(t); setError(null); }}
                  testID={`setup-fq-type-${t}`}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: c.ink,
                    backgroundColor: active ? c.ink : c.background,
                  }}
                >
                  <Text style={{ color: active ? c.background : c.foreground, fontSize: ui.fs(13), fontWeight: '800' }}>
                    {AGENCY_FREQUENCY_TYPE_LABELS[t]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextField label="Frequency (MHz) or channel" value={fqValue} onChangeText={setFqValue} placeholder="e.g. 126.7" testID="setup-fq-val" />
          <TextField label="When to use (optional)" value={fqWhen} onChangeText={setFqWhen} placeholder="e.g. Fireground coordination" />
          {fqWarning ? <Callout title="Double-check channel" tone="warning">{fqWarning}</Callout> : null}
          <ActionButton
            secondary
            icon={editingFqId ? 'check' : 'plus'}
            label={editingFqId ? 'Update frequency' : 'Add frequency'}
            onPress={saveFreq}
            testID="setup-add-freq"
          />
          {freqs.map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6, gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                {f.name} ({AGENCY_FREQUENCY_TYPE_LABELS[f.type]}): {f.value}
              </Text>
              <Pressable onPress={() => startEditFreq(f)} testID={`setup-edit-fq-${f.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => removeFreq(f.id)} testID={`setup-remove-fq-${f.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.destructive, fontWeight: '800', fontSize: ui.fs(13) }}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 5 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { setError(null); persist({ step: 7 }); }} testID="setup-next-6" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 7 ? (
        <Panel>
          <SectionHeading title="7. Procedures (optional)" detail={`Linked to ${opForProcedures}. Nothing shows on flying screens until confirmed.`} />
          <Seg
            label="Situation"
            value={prSit}
            onChange={setPrSit}
            options={[
              ['crewed_aircraft_nearby', 'Crewed'],
              ['loss_of_comms', 'Comms'],
              ['fly_away_lost_link', 'Fly-away'],
              ['traffic_avoidance_script', 'Script'],
            ] as const}
          />
          <TextField label="Exact wording from manual" value={prText} onChangeText={setPrText} multiline placeholder="Type or paste the manual's exact wording" testID="setup-pr-text" />
          <TextField label="Page / section (optional)" value={prPage} onChangeText={setPrPage} placeholder="e.g. p. 42" />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: prConfirm }}
            onPress={() => setPrConfirm((v) => !v)}
            testID="setup-pr-confirm"
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            <Badge tone={prConfirm ? 'good' : 'muted'}>{prConfirm ? 'CONFIRMED' : 'DRAFT'}</Badge>
            <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
              Confirm this matches my manual
            </Text>
          </Pressable>
          <ActionButton
            secondary
            icon={editingPrId ? 'check' : 'plus'}
            label={editingPrId ? 'Update procedure' : 'Add procedure'}
            onPress={saveProc}
            testID="setup-add-proc"
          />
          {procs.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6, gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                {PROCEDURE_SITUATION_LABELS[p.situation]} ({p.confirmed ? 'Confirmed' : 'Draft'})
              </Text>
              <Pressable onPress={() => startEditProc(p)} testID={`setup-edit-pr-${p.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => removeProc(p.id)} testID={`setup-remove-pr-${p.id}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: c.destructive, fontWeight: '800', fontSize: ui.fs(13) }}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 6 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next" icon="arrow-right" onPress={() => { setError(null); persist({ step: 8 }); }} testID="setup-next-7" /></View>
          </View>
        </Panel>
      ) : null}

      {step === 8 ? (
        <Panel>
          <SectionHeading title="8. Save profile" detail="Saving never activates this profile automatically." />
          {!savedVersionId ? (
            <>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                {`${draft.reoc} · ${draft.name} v${draft.label} (${draft.operationType})`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                {`Limits: ${draft.maxHeightM} m AGL · ${draft.peopleM} m people · ${draft.verticalFt} ft / ${draft.horizontalM} m crewed`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                {`Optional items ready: ${draft.aircraft.length} aircraft · ${contacts.length} contacts · ${freqs.length} frequencies · ${procs.length} procedures`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => persist({ step: 7 })} /></View>
                <View style={{ flex: 1 }}><ActionButton label={busy ? 'Saving…' : 'Save'} icon="save" disabled={busy} onPress={() => void saveAll()} testID="setup-save" /></View>
              </View>
            </>
          ) : (
            <>
              <Callout title="Saved on this device" tone="good">
                {savedNotes.join('\n')}
              </Callout>
              {failedNotes.length > 0 ? (
                <Callout title="Items that failed to save" tone="danger">
                  {failedNotes.join('\n')}
                </Callout>
              ) : null}
              {activated ? (
                <Callout title="Profile now in use" tone="good">
                  Aviate, Comms, and Traffic now use this profile version.
                </Callout>
              ) : (
                <ActionButton
                  label="Use this profile"
                  icon="check-circle"
                  disabled={busy}
                  onPress={() => void useSavedProfile()}
                  testID="setup-use-profile"
                />
              )}
              <ActionButton secondary label="Done" onPress={() => router.navigate('/')} testID="setup-done" />
            </>
          )}
        </Panel>
      ) : null}
    </Screen>
  );
}
