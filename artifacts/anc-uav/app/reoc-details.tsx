import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, Share, Text, View } from 'react-native';
import { getLocalDateIso } from '@/lib/local-date';
import {
  ActionButton,
  Badge,
  Body,
  Callout,
  Panel,
  Screen,
  SectionHeading,
  Seg,
  TextField,
} from '@/components/FieldKit';
import { CallButton } from '@/components/CallButton';
import { DEMO_BANNER_TEXT, DEMO_REOC_RECORD } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { cleanDialString, isEmergencyDialString } from '@/lib/ui-store';
import {
  approvalExpiryStatus,
  computeOperationStatus,
  createBlankReocRecord,
  exportReocRecords,
  findLinkedReocRecord,
  newReocId,
  REOC_OPERATIONS,
  type ReocApproval,
  type ReocContact,
  type ReocKeyPerson,
  type ReocOperation,
  type ReocRecord,
  type ReocRequirement,
} from '@/lib/reoc-records';
import { reocStore, useReocRecords } from '@/lib/reoc-store';

type DeletePending =
  | { kind: 'record'; id: string; label: string }
  | { kind: 'person'; id: string; label: string }
  | { kind: 'contact'; id: string; label: string }
  | { kind: 'approval'; id: string; label: string }
  | { kind: 'requirement'; id: string; label: string }
  | null;

export default function ReocDetailsScreen() {
  const { reoc: rawReoc, demo: rawDemo } = useLocalSearchParams<{ reoc?: string; demo?: string }>();
  const isDemo = rawDemo === '1';
  const reocParam = typeof rawReoc === 'string' ? rawReoc : '';
  const colors = useColors();
  const ui = useUi();
  const { doc, hydrated, readBlocked, reconfirmationRequired, error } = useReocRecords();
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState<DeletePending>(null);

  // Create record by hand
  const [newOperatorName, setNewOperatorName] = useState(reocParam);
  const [newHolderName, setNewHolderName] = useState('');

  // Organisation edit
  const [editingOrg, setEditingOrg] = useState(false);
  const [orgAgency, setOrgAgency] = useState('');
  const [orgHolder, setOrgHolder] = useState('');
  const [orgReocNum, setOrgReocNum] = useState('');
  const [orgArn, setOrgArn] = useState('');

  // Person add/edit
  const [editingPersonId, setEditingPersonId] = useState<string | 'new' | null>(null);
  const [pPos, setPPos] = useState('');
  const [pName, setPName] = useState('');
  const [pArn, setPArn] = useState('');
  const [pPhone, setPPhone] = useState('');

  // Contact add/edit
  const [editingContactId, setEditingContactId] = useState<string | 'new' | null>(null);
  const [cRole, setCRole] = useState('');
  const [cNum, setCNum] = useState('');
  const [cWhen, setCWhen] = useState('');

  // Approval add/edit (editing always resets confirmedByUser to false)
  const [editingApprovalId, setEditingApprovalId] = useState<string | 'new' | null>(null);
  const [aNum, setANum] = useState('');
  const [aRev, setARev] = useState('');
  const [aAllows, setAAllows] = useState<ReocOperation>('VLOS');
  const [aHolder, setAHolder] = useState('');
  const [aExpiry, setAExpiry] = useState('');

  // Requirement add/edit
  const [editingReqId, setEditingReqId] = useState<string | 'new' | null>(null);
  const [rOp, setROp] = useState<ReocOperation>('VLOS');
  const [rHeading, setRHeading] = useState('');
  const [rWording, setRWording] = useState('');

  const record = isDemo
    ? DEMO_REOC_RECORD
    : findLinkedReocRecord(doc, reocParam) ??
      (reocParam ? null : doc?.records[0] ?? null);

  async function saveUpdatedRecord(updated: ReocRecord, successMsg: string) {
    setActionError(null);
    setNotice(null);
    const res = await reocStore.saveRecord({ ...updated, updatedAt: new Date().toISOString() });
    if (!res.ok) setActionError(res.error);
    else setNotice(successMsg);
  }

  async function handleCreateRecord() {
    if (!newOperatorName.trim()) {
      setActionError('Enter an operator name to create a ReOC record.');
      return;
    }
    const created = createBlankReocRecord(newOperatorName.trim(), newHolderName.trim());
    await saveUpdatedRecord(created, `Created ReOC record for ${created.linkedReocLabel}.`);
  }

  async function handleSaveOrg() {
    if (!record || isDemo) return;
    await saveUpdatedRecord(
      {
        ...record,
        operatingAgency: orgAgency.trim(),
        reocHolder: orgHolder.trim(),
        identity: {
          ...record.identity,
          reocNumber: orgReocNum.trim(),
          arn: orgArn.trim(),
          sourceDocument: record.identity.sourceDocument || 'Entered by you',
        },
      },
      'Updated organisation details.',
    );
    setEditingOrg(false);
  }

  async function handleSavePerson() {
    if (!record || isDemo) return;
    if (!pPos.trim() || !pName.trim()) {
      setActionError('Enter both a role/position and a name.');
      return;
    }
    const entry: ReocKeyPerson = {
      id: editingPersonId === 'new' || !editingPersonId ? newReocId() : editingPersonId,
      position: pPos.trim(),
      name: pName.trim(),
      arn: pArn.trim(),
      dateApproved: '',
      phone: pPhone.trim(),
      email: '',
      sourceDocument: 'Entered by you',
      sourcePage: null,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Entered by you',
      enteredByUser: true,
    };
    const nextPeople =
      editingPersonId === 'new'
        ? [...record.keyPeople, entry]
        : record.keyPeople.map((p) => (p.id === entry.id ? entry : p));
    await saveUpdatedRecord({ ...record, keyPeople: nextPeople }, 'Saved key person (Entered by you).');
    setEditingPersonId(null);
  }

  async function handleSaveContact() {
    if (!record || isDemo) return;
    if (!cRole.trim() || !cNum.trim()) {
      setActionError('Enter both a contact name/role and a phone number.');
      return;
    }
    if (isEmergencyDialString(cNum)) {
      setActionError('Emergency number 000 cannot be saved in ANC UAV. Dial 000 directly on your phone.');
      return;
    }
    if (!cleanDialString(cNum)) {
      setActionError('Enter a valid phone number.');
      return;
    }
    const entry: ReocContact = {
      id: editingContactId === 'new' || !editingContactId ? newReocId() : editingContactId,
      nameOrRole: cRole.trim(),
      number: cNum.trim(),
      whenToUse: cWhen.trim(),
      hours: '',
      isReportingContact: false,
      sourceDocument: 'Entered by you',
      sourcePage: null,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Entered by you',
      enteredByUser: true,
    };
    const nextContacts =
      editingContactId === 'new'
        ? [...record.contacts, entry]
        : record.contacts.map((ct) => (ct.id === entry.id ? entry : ct));
    await saveUpdatedRecord({ ...record, contacts: nextContacts }, 'Saved contact (Entered by you).');
    setEditingContactId(null);
  }

  async function handleSaveApproval() {
    if (!record || isDemo) return;
    if (!aNum.trim()) {
      setActionError('Enter an instrument number (for example CASA.EVLOS.001).');
      return;
    }
    const existing = editingApprovalId && editingApprovalId !== 'new'
      ? record.approvals.find((a) => a.id === editingApprovalId)
      : undefined;
    const updatedApproval: ReocApproval = {
      id: existing ? existing.id : newReocId(),
      instrumentNumber: aNum.trim(),
      revision: aRev.trim(),
      holder: aHolder.trim() || record.reocHolder || record.linkedReocLabel,
      arn: existing?.arn ?? record.identity.arn,
      allows: aAllows,
      area: existing?.area ?? 'Australia',
      startDate: existing?.startDate ?? '',
      expiryDate: aExpiry.trim(),
      conditions: existing?.conditions ?? [],
      approvedAircraft: existing?.approvedAircraft ?? [],
      // Editing an approval ALWAYS resets confirmation so confirming stays a separate step
      confirmedByUser: false,
      superseded: false,
      needsReconfirmation: false,
      sourceDocument: 'Entered by you',
      sourcePage: null,
      exactWording: existing?.exactWording || 'Entered by you',
      enteredByUser: true,
    };
    setActionError(null);
    setNotice(null);
    const res = await reocStore.updateApproval(record.id, updatedApproval);
    if (!res.ok) setActionError(res.error);
    else setNotice('Saved approval as unconfirmed (Entered by you). Review it against your CASA instrument, then confirm separately.');
    setEditingApprovalId(null);
  }

  async function handleSaveRequirement() {
    if (!record || isDemo) return;
    if (!rWording.trim()) {
      setActionError('Enter the requirement wording.');
      return;
    }
    const entry: ReocRequirement = {
      id: editingReqId === 'new' || !editingReqId ? newReocId() : editingReqId,
      operation: rOp,
      condition: 'none',
      group: 'Unsorted',
      heading: rHeading.trim() || 'Manual entry',
      exactWording: rWording.trim(),
      figuresWithUnits: [],
      sourceDocument: 'Entered by you',
      sourcePage: null,
      status: 'Procedures only',
      enteredByUser: true,
    };
    const nextReqs =
      editingReqId === 'new'
        ? [...record.requirements, entry]
        : record.requirements.map((r) => (r.id === entry.id ? entry : r));
    await saveUpdatedRecord({ ...record, requirements: nextReqs }, 'Saved requirement (Entered by you).');
    setEditingReqId(null);
  }

  async function confirmDelete() {
    if (!deletePending || !record || isDemo) return;
    const item = deletePending;
    setDeletePending(null);
    if (item.kind === 'record') {
      const res = await reocStore.removeRecord(item.id);
      if (!res.ok) setActionError(res.error);
      else setNotice(`Deleted ReOC record "${item.label}". Operating profiles, agency frequencies, and flight procedures were not affected.`);
      return;
    }
    if (item.kind === 'person') {
      await saveUpdatedRecord({ ...record, keyPeople: record.keyPeople.filter((x) => x.id !== item.id) }, `Deleted key person "${item.label}".`);
    } else if (item.kind === 'contact') {
      await saveUpdatedRecord({ ...record, contacts: record.contacts.filter((x) => x.id !== item.id) }, `Deleted contact "${item.label}".`);
    } else if (item.kind === 'approval') {
      await saveUpdatedRecord({ ...record, approvals: record.approvals.filter((x) => x.id !== item.id) }, `Deleted approval "${item.label}".`);
    } else if (item.kind === 'requirement') {
      await saveUpdatedRecord({ ...record, requirements: record.requirements.filter((x) => x.id !== item.id) }, `Deleted requirement "${item.label}".`);
    }
  }

  async function handleExportReocRecords() {
    if (!doc || doc.records.length === 0) return;
    Alert.alert(
      'Export ReOC records?',
      'This file contains personal names, phone numbers, email addresses, and CASA ARNs. It is kept separate from ordinary operating-profile backups. Only share it where you intend to store personal data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Export JSON',
          onPress: () => {
            void (async () => {
              setActionError(null);
              try {
                const text = exportReocRecords(doc);
                const fileName = `anc-uav-reoc-records-${getLocalDateIso()}.json`;
                if (Platform.OS === 'web') {
                  if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
                    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const anchor = document.createElement('a');
                    anchor.href = url;
                    anchor.download = fileName;
                    anchor.click();
                    URL.revokeObjectURL(url);
                  }
                  return;
                }
                const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
                if (!dir) {
                  setActionError('Device storage directory is unavailable for export.');
                  return;
                }
                const uri = `${dir}${fileName}`;
                await FileSystem.writeAsStringAsync(uri, text, { encoding: FileSystem.EncodingType.UTF8 });
                try {
                  await Share.share(Platform.OS === 'ios' ? { url: uri } : { message: text, title: fileName });
                } finally {
                  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
                }
              } catch {
                setActionError('Could not export ReOC records on this device.');
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <Screen
      eyebrow="Offline ReOC record"
      title="ReOC details"
      subtitle={reocParam || record?.linkedReocLabel || 'Operator identity, approvals & contacts'}
      back
    >
      <Callout title="Not operational clearance">
        None of these statuses mean you are cleared to fly. Records are operator-supplied or extracted locally from imported documents and are not verified by CASA or this app.
      </Callout>

      {readBlocked || error ? (
        <Callout title="ReOC records storage" tone="danger">
          {error ?? 'Saved ReOC records could not be loaded safely. Existing device data was preserved.'}
        </Callout>
      ) : null}
      {reconfirmationRequired ? (
        <Callout title="Please reconfirm CASA approvals" tone="warning">
          Earlier approval confirmations were reset during a safety update so each instrument revision is confirmed separately. Review each current revision below and confirm it against your original CASA instrument.
        </Callout>
      ) : null}
      {actionError ? <Callout title="Action failed" tone="danger">{actionError}</Callout> : null}
      {notice ? <Callout title="Updated" tone="good">{notice}</Callout> : null}

      {deletePending ? (
        <Panel>
          <Text style={{ color: colors.foreground, fontSize: ui.fs(16), fontWeight: '800' }} testID="reoc-delete-warning">
            Delete {deletePending.kind === 'record' ? `ReOC record "${deletePending.label}"` : `${deletePending.kind} "${deletePending.label}"`}?
          </Text>
          <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
            {deletePending.kind === 'record'
              ? 'Affected: this ReOC record and all of its people, contacts, approvals, and requirements will be removed from this device. Not affected: your operating profiles, standing agency frequencies, and flight procedures remain unchanged.'
              : 'Affected: this item will be removed from this ReOC record. Not affected: your operating profiles, other ReOC entries, agency frequencies, and flight procedures remain unchanged.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Confirm delete" onPress={() => void confirmDelete()} testID="reoc-confirm-delete" />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton secondary label="Keep" onPress={() => setDeletePending(null)} testID="reoc-cancel-delete" />
            </View>
          </View>
        </Panel>
      ) : null}

      {!hydrated ? (
        <Panel><Body>Loading saved ReOC records…</Body></Panel>
      ) : !record ? (
        <Panel>
          <Body>
            {`No ReOC record is linked to ${reocParam ? `"${reocParam}"` : 'this operator'} yet. Profiles continue to work with or without a ReOC record. You can create one by hand below or import an operations manual.`}
          </Body>
          {!isDemo && !readBlocked ? (
            <View style={{ gap: 8, marginTop: 8 }}>
              <TextField label="Operator / ReOC name" value={newOperatorName} onChangeText={setNewOperatorName} placeholder="e.g. Example Aviation Pty Ltd" testID="reoc-create-operator" />
              <TextField label="ReOC holder (optional)" value={newHolderName} onChangeText={setNewHolderName} placeholder="Leave blank if same as operator" testID="reoc-create-holder" />
              <ActionButton icon="plus" label="Create ReOC record by hand" onPress={() => void handleCreateRecord()} testID="reoc-create-button" />
            </View>
          ) : null}
        </Panel>
      ) : (
        <>
          <SectionHeading title="Organisation & holder" detail="Operating agency and ReOC holder are kept separate." />
          <Panel>
            {editingOrg && !isDemo ? (
              <View style={{ gap: 8 }}>
                <TextField label="Operating agency" value={orgAgency} onChangeText={setOrgAgency} testID="reoc-edit-agency" />
                <TextField label="ReOC holder" value={orgHolder} onChangeText={setOrgHolder} testID="reoc-edit-holder" />
                <TextField label="ReOC number" value={orgReocNum} onChangeText={setOrgReocNum} testID="reoc-edit-number" />
                <TextField label="ARN" value={orgArn} onChangeText={setOrgArn} testID="reoc-edit-arn" />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><ActionButton secondary label="Cancel" onPress={() => setEditingOrg(false)} /></View>
                  <View style={{ flex: 1 }}><ActionButton label="Save details" onPress={() => void handleSaveOrg()} testID="reoc-save-org" /></View>
                </View>
              </View>
            ) : (
              <>
                <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                  Operating agency: {record.operatingAgency || 'Not stated'}
                </Text>
                <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                  ReOC holder: {record.reocHolder || 'Not stated'}
                </Text>
                {record.identity.legalName ? <Body>{`Legal name: ${record.identity.legalName}`}</Body> : null}
                {record.identity.tradingName ? <Body>{`Trading name: ${record.identity.tradingName}`}</Body> : null}
                {record.identity.reocNumber ? <Body>{`ReOC number: ${record.identity.reocNumber}${record.identity.reocRevision ? ` · Rev ${record.identity.reocRevision}` : ''}`}</Body> : null}
                {record.identity.arn ? <Body>{`ARN: ${record.identity.arn}`}</Body> : null}
                {record.identity.abnOrAcn ? <Body>{`ABN / ACN: ${record.identity.abnOrAcn}`}</Body> : null}
                {record.identity.effectiveDate ? <Body>{`Effective: ${record.identity.effectiveDate}`}</Body> : null}
                {record.identity.expiryDate ? <Body>{`Expiry: ${record.identity.expiryDate}`}</Body> : null}
                {record.identity.address ? <Body>{`Address: ${record.identity.address}`}</Body> : null}
                {record.identity.email ? <Body>{`Email: ${record.identity.email}`}</Body> : null}
                {!isDemo && !readBlocked ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        secondary
                        icon="edit-2"
                        label="Edit details"
                        testID="reoc-open-edit-org"
                        onPress={() => {
                          setOrgAgency(record.operatingAgency);
                          setOrgHolder(record.reocHolder);
                          setOrgReocNum(record.identity.reocNumber);
                          setOrgArn(record.identity.arn);
                          setEditingOrg(true);
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        secondary
                        icon="trash-2"
                        label="Delete record"
                        testID="reoc-delete-record"
                        onPress={() => setDeletePending({ kind: 'record', id: record.id, label: record.linkedReocLabel })}
                      />
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </Panel>

          <SectionHeading title="Operation statuses" detail="OCTA is recorded as a condition, never as an operation type." />
          <Panel>
            {REOC_OPERATIONS.map((op) => {
              const liveStatus = computeOperationStatus({
                operation: op,
                approvals: record.approvals,
                listedInManual: record.operationStatuses[op] === 'Listed only',
                hasProcedures: record.requirements.some((r) => r.operation === op),
                missingInContents: record.operationStatuses[op] === 'Not supplied',
              });
              const tone =
                liveStatus === 'Approval on file'
                  ? 'good'
                  : liveStatus === 'Listed only' || liveStatus === 'Procedures only'
                    ? 'warning'
                    : 'muted';
              return (
                <View key={op} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
                  <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{op}</Text>
                  <Badge tone={tone}>{liveStatus}</Badge>
                </View>
              );
            })}
          </Panel>

          {/* CASA APPROVALS */}
          <SectionHeading title="CASA approvals & instruments" detail="Editing an approval resets it to unconfirmed." />
          {!isDemo && !readBlocked ? (
            <ActionButton
              secondary
              icon="plus"
              label="Add approval by hand"
              testID="reoc-add-approval"
              onPress={() => {
                setANum(''); setARev(''); setAAllows('VLOS'); setAHolder(record.reocHolder); setAExpiry('');
                setEditingApprovalId('new');
              }}
            />
          ) : null}
          {editingApprovalId && !isDemo ? (
            <Panel>
              <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                {editingApprovalId === 'new' ? 'Add approval (Entered by you)' : 'Edit approval (resets to unconfirmed)'}
              </Text>
              <TextField label="Instrument number" value={aNum} onChangeText={setANum} placeholder="e.g. CASA.EVLOS.001" testID="reoc-approval-num" />
              <TextField label="Revision (optional)" value={aRev} onChangeText={setARev} placeholder="e.g. 2" />
              <Seg label="Allows" value={aAllows} onChange={setAAllows} options={REOC_OPERATIONS.map((o) => [o, o] as const)} />
              <TextField label="Holder" value={aHolder} onChangeText={setAHolder} />
              <TextField label="Expiry date (e.g. 31 Dec 2027)" value={aExpiry} onChangeText={setAExpiry} testID="reoc-approval-expiry" />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton secondary label="Cancel" onPress={() => setEditingApprovalId(null)} /></View>
                <View style={{ flex: 1 }}><ActionButton label="Save approval" onPress={() => void handleSaveApproval()} testID="reoc-save-approval" /></View>
              </View>
            </Panel>
          ) : null}
          {record.approvals.length ? (
            record.approvals.map((approval) => {
              const expiry = approvalExpiryStatus(approval.expiryDate);
              return (
                <Panel key={approval.id}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <Text style={{ color: colors.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>{approval.instrumentNumber}</Text>
                    <Badge>{approval.allows}</Badge>
                    {approval.enteredByUser ? <Badge>Entered by you</Badge> : null}
                    {approval.revision ? <Badge>{`Revision ${approval.revision}`}</Badge> : null}
                    {approval.superseded ? <Badge tone="muted">SUPERSEDED</Badge> : null}
                    {approval.confirmedByUser && !approval.superseded && (expiry.state === 'valid' || expiry.state === 'expiring-soon') ? (
                      <Badge tone="good">CONFIRMED ON FILE</Badge>
                    ) : expiry.state === 'unknown' ? (
                      <Badge tone="warning">EXPIRY CHECK REQUIRED</Badge>
                    ) : (
                      <Badge tone="warning">UNCONFIRMED</Badge>
                    )}
                  </View>
                  <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
                    Holder: {approval.holder}{approval.expiryDate ? ` · Expires ${approval.expiryDate}` : ''}
                  </Text>
                  {!isDemo && !readBlocked ? (
                    <>
                      <ActionButton
                        label={approval.confirmedByUser ? 'Mark unconfirmed' : approval.superseded ? 'Superseded revision' : 'Confirm approval on file'}
                        icon={approval.confirmedByUser ? 'slash' : 'check-circle'}
                        secondary={approval.confirmedByUser}
                        disabled={!approval.confirmedByUser && (approval.superseded || expiry.state === 'unknown' || expiry.state === 'expired')}
                        onPress={() => {
                          void (async () => {
                            setActionError(null);
                            const res = await reocStore.confirmApproval(record.id, approval.id, !approval.confirmedByUser);
                            if (!res.ok) setActionError(res.error);
                          })();
                        }}
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <ActionButton
                            secondary
                            icon="edit-2"
                            label="Edit"
                            onPress={() => {
                              setANum(approval.instrumentNumber);
                              setARev(approval.revision);
                              setAAllows(approval.allows);
                              setAHolder(approval.holder);
                              setAExpiry(approval.expiryDate);
                              setEditingApprovalId(approval.id);
                            }}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <ActionButton
                            secondary
                            icon="trash-2"
                            label="Delete"
                            onPress={() => setDeletePending({ kind: 'approval', id: approval.id, label: approval.instrumentNumber })}
                          />
                        </View>
                      </View>
                    </>
                  ) : null}
                </Panel>
              );
            })
          ) : (
            <Panel><Body>No CASA approval instrument stored yet.</Body></Panel>
          )}

          {/* KEY PEOPLE */}
          <SectionHeading title="Key people" detail="Entries typed by hand are labelled Entered by you." />
          {!isDemo && !readBlocked ? (
            <ActionButton
              secondary
              icon="plus"
              label="Add key person"
              testID="reoc-add-person"
              onPress={() => { setPPos(''); setPName(''); setPArn(''); setPPhone(''); setEditingPersonId('new'); }}
            />
          ) : null}
          {editingPersonId && !isDemo ? (
            <Panel>
              <TextField label="Position / role" value={pPos} onChangeText={setPPos} placeholder="e.g. Chief Remote Pilot" testID="reoc-person-pos" />
              <TextField label="Name" value={pName} onChangeText={setPName} placeholder="e.g. Alex Example" testID="reoc-person-name" />
              <TextField label="ARN (optional)" value={pArn} onChangeText={setPArn} />
              <TextField label="Phone (optional)" value={pPhone} onChangeText={setPPhone} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton secondary label="Cancel" onPress={() => setEditingPersonId(null)} /></View>
                <View style={{ flex: 1 }}><ActionButton label="Save person" onPress={() => void handleSavePerson()} testID="reoc-save-person" /></View>
              </View>
            </Panel>
          ) : null}
          {record.keyPeople.length ? (
            record.keyPeople.map((person) => (
              <Panel key={person.id}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800', flex: 1 }}>
                    {person.position}: {person.name}
                  </Text>
                  {person.enteredByUser ? <Badge>Entered by you</Badge> : null}
                  {person.possiblyOutOfDate ? <Badge tone="warning">POSSIBLY OUT OF DATE</Badge> : null}
                </View>
                <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
                  {[person.arn ? `ARN ${person.arn}` : '', person.phone, person.sourceDocument].filter(Boolean).join(' · ')}
                </Text>
                {!isDemo && !readBlocked ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => { setPPos(person.position); setPName(person.name); setPArn(person.arn); setPPhone(person.phone); setEditingPersonId(person.id); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.ink }}>
                      <Text style={{ color: colors.foreground, fontWeight: '800', fontSize: ui.fs(14) }}>Edit</Text>
                    </Pressable>
                    <Pressable onPress={() => setDeletePending({ kind: 'person', id: person.id, label: `${person.position}: ${person.name}` })} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.destructive }}>
                      <Text style={{ color: colors.destructive, fontWeight: '800', fontSize: ui.fs(14) }}>Delete</Text>
                    </Pressable>
                  </View>
                ) : null}
              </Panel>
            ))
          ) : (
            <Panel><Body>No key personnel records stored.</Body></Panel>
          )}

          {/* CONTACTS */}
          <SectionHeading title="Operator contacts" detail="Operational calls only. 000 is never dialled from ANC UAV." />
          {!isDemo && !readBlocked ? (
            <ActionButton
              secondary
              icon="plus"
              label="Add contact"
              testID="reoc-add-contact"
              onPress={() => { setCRole(''); setCNum(''); setCWhen(''); setEditingContactId('new'); }}
            />
          ) : null}
          {editingContactId && !isDemo ? (
            <Panel>
              <TextField label="Name or role" value={cRole} onChangeText={setCRole} placeholder="e.g. Operations Desk" testID="reoc-contact-role" />
              <TextField label="Phone number (000 blocked)" value={cNum} onChangeText={setCNum} keyboardType="phone-pad" testID="reoc-contact-num" />
              <TextField label="When to use (optional)" value={cWhen} onChangeText={setCWhen} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton secondary label="Cancel" onPress={() => setEditingContactId(null)} /></View>
                <View style={{ flex: 1 }}><ActionButton label="Save contact" onPress={() => void handleSaveContact()} testID="reoc-save-contact" /></View>
              </View>
            </Panel>
          ) : null}
          {record.contacts.length ? (
            record.contacts.map((contact) => {
              const dialable =
                contact.number !== 'Number not found' &&
                !isEmergencyDialString(contact.number) &&
                cleanDialString(contact.number) !== null;
              return (
                <Panel key={contact.id}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    {contact.enteredByUser ? <Badge>Entered by you</Badge> : null}
                    {!dialable ? <Badge tone="warning">NUMBER NOT FOUND</Badge> : null}
                  </View>
                  {dialable ? (
                    <CallButton
                      contact={{
                        id: contact.id,
                        name: `${contact.nameOrRole}${contact.isReportingContact ? ' (Reporting)' : ''}`,
                        number: contact.number,
                      }}
                    />
                  ) : (
                    <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{contact.nameOrRole}</Text>
                  )}
                  {!isDemo && !readBlocked ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable onPress={() => { setCRole(contact.nameOrRole); setCNum(contact.number); setCWhen(contact.whenToUse); setEditingContactId(contact.id); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.ink }}>
                        <Text style={{ color: colors.foreground, fontWeight: '800', fontSize: ui.fs(14) }}>Edit</Text>
                      </Pressable>
                      <Pressable onPress={() => setDeletePending({ kind: 'contact', id: contact.id, label: contact.nameOrRole })} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.destructive }}>
                        <Text style={{ color: colors.destructive, fontWeight: '800', fontSize: ui.fs(14) }}>Delete</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Panel>
              );
            })
          ) : (
            <Panel><Body>No operator contacts stored for this ReOC.</Body></Panel>
          )}

          {/* REQUIREMENTS */}
          <SectionHeading title="Requirements and procedures" detail="Accepted manual wording or entries typed by you." />
          {!isDemo && !readBlocked ? (
            <ActionButton
              secondary
              icon="plus"
              label="Add requirement"
              testID="reoc-add-req"
              onPress={() => { setROp('VLOS'); setRHeading(''); setRWording(''); setEditingReqId('new'); }}
            />
          ) : null}
          {editingReqId && !isDemo ? (
            <Panel>
              <Seg label="Operation" value={rOp} onChange={setROp} options={REOC_OPERATIONS.map((o) => [o, o] as const)} />
              <TextField label="Heading / section" value={rHeading} onChangeText={setRHeading} placeholder="e.g. Night visual observer" testID="reoc-req-heading" />
              <TextField label="Wording" value={rWording} onChangeText={setRWording} multiline testID="reoc-req-wording" />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton secondary label="Cancel" onPress={() => setEditingReqId(null)} /></View>
                <View style={{ flex: 1 }}><ActionButton label="Save requirement" onPress={() => void handleSaveRequirement()} testID="reoc-save-req" /></View>
              </View>
            </Panel>
          ) : null}
          {record.requirements.length ? (
            record.requirements.map((req) => (
              <Panel key={req.id}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <Text style={{ color: colors.foreground, fontSize: ui.fs(14), fontWeight: '800', flex: 1 }}>
                    {req.operation} · {req.heading}
                  </Text>
                  {req.enteredByUser ? <Badge>Entered by you</Badge> : null}
                </View>
                <Text selectable style={{ color: colors.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(20) }}>
                  {req.exactWording}
                </Text>
                <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
                  {req.sourceDocument}{req.sourcePage ? ` · p. ${req.sourcePage}` : ''}
                </Text>
                {!isDemo && !readBlocked ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => { setROp(req.operation === 'Unsorted' ? 'VLOS' : req.operation); setRHeading(req.heading); setRWording(req.exactWording); setEditingReqId(req.id); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.ink }}>
                      <Text style={{ color: colors.foreground, fontWeight: '800', fontSize: ui.fs(14) }}>Edit</Text>
                    </Pressable>
                    <Pressable onPress={() => setDeletePending({ kind: 'requirement', id: req.id, label: req.heading })} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 2, borderColor: colors.destructive }}>
                      <Text style={{ color: colors.destructive, fontWeight: '800', fontSize: ui.fs(14) }}>Delete</Text>
                    </Pressable>
                  </View>
                ) : null}
              </Panel>
            ))
          ) : (
            <Panel><Body>No reviewed manual requirements or procedures are stored.</Body></Panel>
          )}

          {isDemo ? (
            <Callout title={DEMO_BANNER_TEXT} tone="warning">
              This is a read-only demo ReOC record for Example Drone Services (demo). It is never exported, backed up, or edited, and never shows a demo approval as on file.
            </Callout>
          ) : (
            <>
              <SectionHeading title="Export ReOC records" detail="Separate from ordinary profile backups." />
              <Panel>
                <Body>
                  Ordinary profile backups exclude personal names, phone numbers, and ARNs. Use this separate export only when you intend to back up ReOC records.
                </Body>
                <ActionButton
                  label="Export ReOC records (contains personal details)"
                  icon="share"
                  secondary
                  onPress={() => void handleExportReocRecords()}
                  testID="export-reoc-records"
                />
              </Panel>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
