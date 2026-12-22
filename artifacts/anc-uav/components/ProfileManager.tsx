import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Panel, SectionHeading } from '@/components/FieldKit';
import { operationText } from '@/components/ActiveProfile';
import { ProfileTransfer } from '@/components/ProfileTransfer';
import { ProfileForm, type FormMode } from '@/components/ProfileForm';
import { DEMO_AIRCRAFT, DEMO_BANNER_TEXT, DEMO_LIMITS, DEMO_MANUAL, DEMO_OPERATOR, DEMO_PROFILE_NAME } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { formatMetres } from '@/lib/aircraft';
import { blankProfileDraft, findVersion, toDraft, type OperatingProfile, type ProfileDraft, type ProfileVersion, type SaveTarget } from '@/lib/operating-profiles';
import { agencyFrequencyStore } from '@/lib/agency-frequencies';
import { PROCEDURE_SITUATION_LABELS, flightProcedureStore, useFlightProcedures, type FlightProcedureEntry } from '@/lib/flight-procedures';
import { profileStore, useProfiles, type ProfileResult } from '@/lib/profile-store';
import { reocStore } from '@/lib/reoc-store';
import { setUi } from '@/lib/ui-store';

type Editing = { key: number; mode: FormMode; draft: ProfileDraft; target?: SaveTarget; versionCount: number; sourceVersionId?: string; sourceVersionLabel?: string; originalReoc?: string };
type CarryOverState = { profileId: string; newVersionId: string; newVersionLabel: string; sourceVersionLabel: string; candidates: FlightProcedureEntry[]; selected: Record<string, boolean> } | null;
type RenameLinkPrompt = { oldName: string; newName: string } | null;
type Confirm = { kind: 'version' | 'profile'; id: string } | null;

/** Settings: operating profiles grouped by operator / ReOC. One open form at a time; list actions lock while editing or busy. */
export function ProfileManager({
  startNewTrigger = false,
  alwaysOpen = false,
}: {
  startNewTrigger?: boolean;
  alwaysOpen?: boolean;
}) {
  const c = useColors();
  const ui = useUi();
  const { doc, hydrated, readBlocked, error } = useProfiles();
  const procedures = useFlightProcedures();
  const [open, setOpen] = useState(alwaysOpen || startNewTrigger);
  const [showExample, setShowExample] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [carryOver, setCarryOver] = useState<CarryOverState>(null);
  const [renameLink, setRenameLink] = useState<RenameLinkPrompt>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (startNewTrigger && hydrated && !readBlocked && !editing) {
      setOpen(true);
      setEditing({ key: Date.now(), mode: 'new', draft: blankProfileDraft(), versionCount: 1 });
    }
  }, [startNewTrigger, hydrated, readBlocked]);

  const active = findVersion(doc, doc?.activeVersionId ?? null);
  const profiles = doc?.profiles ?? [];
  const reocs = Array.from(new Set(profiles.map((p) => p.reoc))).sort((a, b) => a.localeCompare(b));
  const locked = busy || !!editing || readBlocked || !doc;

  const run = async (op: () => Promise<ProfileResult>, success: string, onSuccess?: () => void) => {
    if (busy) return;
    setBusy(true); setFailure(null); setNotice(null);
    try {
      const res = await op();
      if (!res.ok) { setFailure(res.error); return; }
      setConfirm(null);
      onSuccess?.();
      setNotice(success);
    } catch {
      setFailure('The change could not be saved. Your saved profiles are unchanged.');
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setBusy(true); setFailure(null);
    try { await profileStore.reload(); } finally { setBusy(false); }
  };
  const startForm = (mode: FormMode, draft: ProfileDraft, target?: SaveTarget, versionCount = 1) => {
    setConfirm(null); setFailure(null); setNotice(null);
    setEditing({ key: Date.now(), mode, draft, target, versionCount, originalReoc: mode === 'edit' ? draft.reoc : undefined });
  };
  const rev = doc?.revision ?? 0;

  const versionRow = (p: OperatingProfile, v: ProfileVersion) => {
    const isActive = doc?.activeVersionId === v.id;
    const ask = confirm && confirm.id === v.id ? confirm.kind : null;
    return (
      <View key={v.id} testID={`version-${v.id}`} style={{ borderLeftWidth: 6, borderLeftColor: isActive ? c.signal : c.border, backgroundColor: c.background, padding: 10, gap: 6, marginBottom: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(22), textTransform: 'uppercase' }}>Version {v.label}</Text>
          <Badge>{operationText(v)}</Badge>
          {isActive ? <Badge tone="warning">IN USE ON AVIATE</Badge> : null}
        </View>
        <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
          {`Height ${formatMetres(v.limits.maxHeightM)} m · People ${formatMetres(v.limits.peopleM)} m · Crewed vertical ${formatMetres(v.limits.verticalFt)} ft · Crewed horizontal ${formatMetres(v.limits.horizontalM)} m · ${v.aircraft.length} aircraft`}
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }}>
          {v.manual ? `Manual: ${v.manual}` : 'No manual reference entered.'}{v.effectiveNote ? ` · Effective: ${v.effectiveNote}` : ''}
        </Text>
        {isActive
          ? <ActionButton secondary icon="slash" label="Stop using" disabled={locked} testID={`deselect-${v.id}`}
              onPress={() => run(() => profileStore.select(null), 'No profile is in use. Aviate shows no limits until you choose one.', () => setUi({ operatingSource: 'reoc', operatingSourceExplicit: true }))} />
          : <ActionButton icon="check-circle" label="Use version" disabled={locked} testID={`use-${v.id}`}
              onPress={() => run(() => profileStore.select(v.id), `Switched to My ReOC profile. Aviate now shows ${p.name} version ${v.label}.`, () => setUi({ operatingSource: 'reoc', operatingSourceExplicit: true }))} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([
            ['edit-2', 'Edit', () => startForm('edit', toDraft(p, v), { profileId: p.id, versionId: v.id, expectedRevision: rev }, p.versions.length), `edit-${v.id}`],
            ['copy', 'Duplicate as new profile', () => startForm('duplicate', { ...toDraft(p, v), name: `${p.name} copy`.slice(0, 80) }), `duplicate-${v.id}`],
            ['trash-2', 'Delete version', () => setConfirm(ask === 'version' ? null : { kind: 'version', id: v.id }), `delete-version-${v.id}`],
          ] as const).map(([icon, label, onPress, id]) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${label}, ${p.name} version ${v.label}`} accessibilityState={{ disabled: locked }}
              disabled={locked} onPress={onPress} testID={id}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 3, borderColor: icon === 'trash-2' ? c.destructive : c.ink, opacity: locked ? 0.45 : 1 }}>
              <Feather name={icon} size={18} color={icon === 'trash-2' ? c.destructive : c.foreground} />
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {ask === 'version' ? confirmBox(
          `Delete ${p.name} version ${v.label}?${p.versions.length === 1 ? ' It is the only version, so the profile is deleted too.' : ''}${isActive ? ' It is in use: Aviate will show no limits until you choose another version.' : ''}`,
          'Delete version', () => run(() => profileStore.removeVersion(v.id), `Deleted ${p.name} version ${v.label}.`), `confirm-delete-version-${v.id}`)
          : null}
      </View>
    );
  };

  const confirmBox = (text: string, action: string, onYes: () => void, id: string) => (
    <View accessibilityRole="alert" style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 8, gap: 8 }}>
      <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{text}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} testID={id} onPress={onYes} disabled={busy}
          style={{ flexGrow: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: c.destructive, paddingHorizontal: 12, opacity: busy ? 0.45 : 1 }}>
          <Text style={{ color: c.destructiveForeground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(19), textTransform: 'uppercase' }}>{busy ? 'Working' : action}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" testID={`${id}-keep`} onPress={() => setConfirm(null)} disabled={busy}
          style={{ flexGrow: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.ink, paddingHorizontal: 12 }}>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(19), textTransform: 'uppercase' }}>Keep</Text>
        </Pressable>
      </View>
    </View>
  );

  const profileBlock = (p: OperatingProfile) => {
    const isOpen = expanded === p.id;
    const hasActive = p.versions.some((v) => v.id === doc?.activeVersionId);
    return (
      <View key={p.id} style={{ borderWidth: 2, borderColor: hasActive ? c.signal : c.border, marginBottom: 10 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={`${p.name}, ${p.versions.length} versions${hasActive ? ', in use' : ''}`}
          testID={`profile-${p.id}`} onPress={() => setExpanded(isOpen ? null : p.id)}
          style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.foreground, fontSize: ui.fs(18), fontWeight: '800' }}>{p.name}</Text>
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }}>{`${p.versions.length} version${p.versions.length === 1 ? '' : 's'}${hasActive ? ' · one in use' : ''}`}</Text>
          </View>
          <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={24} color={c.foreground} />
        </Pressable>
        {isOpen ? (
          <View style={{ paddingHorizontal: 10, paddingBottom: 4 }}>
            {p.versions.map((v) => versionRow(p, v))}
            <ActionButton secondary icon="plus" label="Add new version" disabled={locked} testID={`add-version-${p.id}`}
              onPress={() => {
                const prev = p.versions[p.versions.length - 1];
                setConfirm(null); setFailure(null); setNotice(null);
                setEditing({ key: Date.now(), mode: 'version', draft: { ...toDraft(p, prev), label: '' }, target: { profileId: p.id, expectedRevision: rev }, versionCount: p.versions.length, sourceVersionId: prev?.id, sourceVersionLabel: prev?.label });
              }} />
            <ActionButton secondary icon="trash-2" label="Delete whole profile" disabled={locked} testID={`delete-profile-${p.id}`}
              onPress={() => setConfirm(confirm?.kind === 'profile' && confirm.id === p.id ? null : { kind: 'profile', id: p.id })} />
            {confirm?.kind === 'profile' && confirm.id === p.id ? confirmBox(
              `Delete ${p.name} and all ${p.versions.length} of its versions?${hasActive ? ' One is in use: Aviate will show no limits until you choose another version.' : ''}`,
              'Delete profile', () => run(() => profileStore.removeProfile(p.id), `Deleted ${p.name}.`), `confirm-delete-profile-${p.id}`)
              : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View testID="profile-manager">
      <SectionHeading title="Operating profiles" detail="Your operator's manual limits and aircraft, grouped by operator / ReOC. Stored only on this device." />
      {!alwaysOpen ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, disabled: busy || !!editing }} accessibilityLabel={open ? 'Hide operating profiles' : 'Manage operating profiles'}
          testID="toggle-profiles" disabled={busy || !!editing} onPress={() => setOpen(!open)}
          style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderLeftWidth: 8, borderLeftColor: c.ink, padding: 12, marginBottom: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800' }}>ACTIVE REOC PROFILE</Text>
            <Text style={{ color: c.foreground, fontSize: ui.fs(17), fontWeight: '800' }}>
              {!hydrated ? 'Loading' : readBlocked ? 'Profiles could not load' : active ? `${active.profile.reoc} · ${active.profile.name} · version ${active.version.label}` : 'None selected'}
            </Text>
          </View>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>{open ? 'Hide' : 'Manage'}</Text>
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={24} color={c.foreground} />
        </Pressable>
      ) : null}
      {alwaysOpen || open ? (
        <View>
          <Badge tone="warning">OPERATOR-CONFIGURED · UNVERIFIED</Badge>
          <View style={{ height: 8 }} />
          {readBlocked ? (
            <>
              <Callout title="Profiles storage" tone="danger">{error ?? 'Saved profiles could not be loaded.'}</Callout>
              <ActionButton icon="refresh-cw" label={busy ? 'Reloading' : 'Reload saved profiles'} disabled={busy} onPress={reload} testID="reload-profiles" />
            </>
          ) : null}
          {failure ? <Callout title="Not saved" tone="danger">{failure}</Callout> : null}
          {notice && !failure ? <Text accessibilityRole="alert" style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800', marginBottom: 10 }}>{notice}</Text> : null}
          {editing ? (
            <ProfileForm key={editing.key} mode={editing.mode} initial={editing.draft} target={editing.target} reocOptions={reocs} versionCount={editing.versionCount}
              onSaved={(m) => {
                const prevEditing = editing;
                setEditing(null);
                setNotice(m);
                const updatedDoc = profileStore.get().doc;
                const updatedProfile = prevEditing.target?.profileId
                  ? updatedDoc?.profiles.find((p) => p.id === prevEditing.target?.profileId)
                  : undefined;
                if (
                  prevEditing.mode === 'edit' &&
                  prevEditing.originalReoc &&
                  updatedProfile &&
                  updatedProfile.reoc.trim().toLowerCase() !== prevEditing.originalReoc.trim().toLowerCase()
                ) {
                  setRenameLink({ oldName: prevEditing.originalReoc.trim(), newName: updatedProfile.reoc.trim() });
                }
                if (prevEditing.mode === 'version' && prevEditing.target?.profileId && prevEditing.sourceVersionId) {
                  const newest = updatedProfile?.versions[updatedProfile.versions.length - 1];
                  const candidates = procedures.entries.filter(
                    (e) => e.profileId === prevEditing.target?.profileId && e.versionId === prevEditing.sourceVersionId,
                  );
                  if (newest && candidates.length > 0) {
                    setCarryOver({
                      profileId: prevEditing.target.profileId,
                      newVersionId: newest.id,
                      newVersionLabel: newest.label,
                      sourceVersionLabel: prevEditing.sourceVersionLabel || 'previous',
                      candidates,
                      selected: Object.fromEntries(candidates.map((e) => [e.id, false])),
                    });
                  }
                }
              }} onCancel={() => setEditing(null)} />
          ) : renameLink ? (
            <Panel>
              <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }} testID="rename-operator-prompt">
                Keep the link for {renameLink.newName}?
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                You renamed the operator from "{renameLink.oldName}" to "{renameLink.newName}". Do you want to update the link to its ReOC record, standing frequencies, and contacts?
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Keep links"
                    testID="rename-operator-keep-links"
                    onPress={async () => {
                      const r1 = await reocStore.relinkOperator(renameLink.oldName, renameLink.newName);
                      const r2 = await agencyFrequencyStore.renameOperatorScope(renameLink.oldName, renameLink.newName);
                      setRenameLink(null);
                      if (r1.ok && r2.ok) {
                        setNotice(`Updated ReOC record, contacts, and frequencies to "${renameLink.newName}".`);
                      } else {
                        setFailure(!r1.ok ? r1.error : !r2.ok ? r2.error : 'Could not update links.');
                      }
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    label="Leave under old name"
                    testID="rename-operator-leave-old"
                    onPress={() => {
                      setNotice(`Left existing ReOC record and frequencies under "${renameLink.oldName}".`);
                      setRenameLink(null);
                    }}
                  />
                </View>
              </View>
            </Panel>
          ) : carryOver ? (
            <Panel>
              <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
                Carry procedures over to version {carryOver.newVersionLabel}?
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                Select each manual procedure you want to copy to the new version. Nothing is copied automatically.
              </Text>
              {carryOver.candidates.map((entry) => {
                const checked = Boolean(carryOver.selected[entry.id]);
                return (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => setCarryOver({ ...carryOver, selected: { ...carryOver.selected, [entry.id]: !checked } })}
                    style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6 }}
                  >
                    <Badge tone={checked ? 'good' : 'muted'}>{checked ? 'COPY' : 'SKIP'}</Badge>
                    <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                      {PROCEDURE_SITUATION_LABELS[entry.situation]} ({entry.operationType}) — {entry.document || 'Manual'}
                    </Text>
                  </Pressable>
                );
              })}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Carry selected"
                    onPress={async () => {
                      const ids = Object.entries(carryOver.selected).filter(([, v]) => v).map(([k]) => k);
                      const res = await flightProcedureStore.carryOver(ids, carryOver.newVersionId, carryOver.sourceVersionLabel);
                      setCarryOver(null);
                      if (res.ok) setNotice(`Carried ${res.count} procedure${res.count === 1 ? '' : 's'} as unconfirmed drafts to version ${carryOver.newVersionLabel}. Check each against your current manual before confirming.`);
                      else setFailure(res.error);
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton secondary label="Skip all" onPress={() => setCarryOver(null)} />
                </View>
              </View>
            </Panel>
          ) : (
            <>
              <ActionButton icon="upload" label="Import operations manual" disabled={busy} testID="profiles-import-manual"
                onPress={() => router.push('/import-manual')} />
              <ActionButton secondary icon="sliders" label="Set up step by step" disabled={locked} testID="profiles-setup-wizard"
                onPress={() => router.push('/setup-profile')} />
              <ActionButton secondary icon="plus" label="New profile" disabled={locked} testID="new-profile"
                onPress={() => startForm('new', blankProfileDraft())} />
              <ActionButton secondary icon="radio" label="Agency frequencies" disabled={busy} testID="profiles-agency-frequencies"
                onPress={() => router.push('/agency-frequencies')} />
              <ActionButton secondary icon="eye" label={showExample ? 'Hide example' : 'See example'} disabled={busy} testID="profiles-see-example"
                onPress={() => setShowExample((v) => !v)} />
            </>
          )}
          {showExample && !editing ? (
            <Panel>
              <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                {`${DEMO_OPERATOR} · ${DEMO_PROFILE_NAME}`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                {`Manual: ${DEMO_MANUAL} · Height ${DEMO_LIMITS.maxHeightM} m · People ${DEMO_LIMITS.peopleM} m · Crewed ${DEMO_LIMITS.verticalFt} ft / ${DEMO_LIMITS.horizontalM} m · Aircraft: ${DEMO_AIRCRAFT.map((a) => `${a.name} ${a.distanceM} m`).join(', ')}`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }}>
                Read-only example only. Example figures are never copied into a real profile.
              </Text>
            </Panel>
          ) : null}
          {!editing ? <ProfileTransfer doc={doc} disabled={locked} onDone={(m) => { setFailure(null); setNotice(m); }} /> : null}
          {editing ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700', marginBottom: 8 }}>Other profile actions are locked while this draft is open.</Text> : null}
          {hydrated && !readBlocked && profiles.length === 0 ? (
            <Panel><Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>No profiles saved yet. Press New profile to enter figures from your own operations manual, or switch to Recreational or Demo ReOC.</Text></Panel>
          ) : null}
          {reocs.map((r) => (
            <View key={r} style={{ marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(22), textTransform: 'uppercase', flex: 1 }}>{r}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ReOC details for ${r}`}
                  onPress={() => router.push({ pathname: '/reoc-details', params: { reoc: r } })}
                  style={{ minHeight: 40, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 2, borderColor: c.ink }}
                  testID={`open-reoc-details-${r}`}
                >
                  <Text style={{ color: c.foreground, fontSize: ui.fs(13), fontWeight: '800' }}>ReOC details</Text>
                </Pressable>
              </View>
              {profiles.filter((p) => p.reoc === r).map(profileBlock)}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
