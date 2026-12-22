import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Share, Text, View } from 'react-native';
import {
  ActionButton,
  Badge,
  Body,
  Callout,
  Panel,
  Screen,
  SectionHeading,
} from '@/components/FieldKit';
import { CallButton } from '@/components/CallButton';
import { DEMO_BANNER_TEXT, DEMO_REOC_RECORD } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { cleanDialString, isEmergencyDialString } from '@/lib/ui-store';
import {
  approvalExpiryStatus,
  computeOperationStatus,
  exportReocRecords,
  findLinkedReocRecord,
  REOC_OPERATIONS,
} from '@/lib/reoc-records';
import { reocStore, useReocRecords } from '@/lib/reoc-store';

export default function ReocDetailsScreen() {
  const { reoc: rawReoc, demo: rawDemo } = useLocalSearchParams<{ reoc?: string; demo?: string }>();
  const isDemo = rawDemo === '1';
  const reocParam = typeof rawReoc === 'string' ? rawReoc : '';
  const colors = useColors();
  const { doc, hydrated, readBlocked, reconfirmationRequired, error } = useReocRecords();
  const [actionError, setActionError] = useState<string | null>(null);

  const record = isDemo
    ? DEMO_REOC_RECORD
    : findLinkedReocRecord(doc, reocParam) ??
      (reocParam ? null : doc?.records[0] ?? null);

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
                const fileName = `anc-uav-reoc-records-${new Date().toISOString().slice(0, 10)}.json`;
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
      {actionError ? (
        <Callout title="Action failed" tone="danger">
          {actionError}
        </Callout>
      ) : null}

      {!hydrated ? (
        <Panel><Body>Loading saved ReOC records…</Body></Panel>
      ) : !record ? (
        <Panel>
          <Body>
            {`No ReOC record is linked to ${reocParam ? `"${reocParam}"` : 'this operator'} yet. Profiles continue to work with or without a ReOC record. Import and analyze an operator manual or CASA instrument to build one offline.`}
          </Body>
        </Panel>
      ) : (
        <>
          <SectionHeading title="Organisation & holder" detail="Operating agency and ReOC holder are kept separate." />
          <Panel>
            <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>
              Operating agency: {record.operatingAgency || 'Not stated'}
            </Text>
            <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>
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
          </Panel>

          <SectionHeading
            title="Operation statuses"
            detail="OCTA is recorded as a condition, never as an operation type."
          />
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
                  <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>{op}</Text>
                  <Badge tone={tone}>{liveStatus}</Badge>
                </View>
              );
            })}
          </Panel>

          <SectionHeading title="CASA approvals & instruments" detail="Warns when expired or within 60 days of expiry." />
          {record.approvals.length ? (
            record.approvals.map((approval) => {
              const expiry = approvalExpiryStatus(approval.expiryDate);
              return (
                <Panel key={approval.id}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '800' }}>
                      {approval.instrumentNumber}
                    </Text>
                    <Badge>{approval.allows}</Badge>
                    {approval.revision ? <Badge>{`Revision ${approval.revision}`}</Badge> : null}
                    {approval.superseded ? <Badge tone="muted">SUPERSEDED</Badge> : null}
                    {approval.needsReconfirmation ? <Badge tone="warning">RECONFIRM REQUIRED</Badge> : null}
                    {approval.confirmedByUser && !approval.superseded && (expiry.state === 'valid' || expiry.state === 'expiring-soon') ? (
                      <Badge tone="good">CONFIRMED ON FILE</Badge>
                    ) : expiry.state === 'unknown' ? (
                      <Badge tone="warning">EXPIRY CHECK REQUIRED</Badge>
                    ) : (
                      <Badge tone="warning">UNCONFIRMED</Badge>
                    )}
                  </View>
                  {expiry.state === 'expired' ? (
                    <Callout title="Approval expired" tone="danger">{expiry.message}</Callout>
                  ) : expiry.state === 'unknown' ? (
                    <Callout title="Expiry not readable: check" tone="warning">{expiry.message}</Callout>
                  ) : expiry.state === 'expiring-soon' ? (
                    <Callout title="Approval expiring within 60 days" tone="warning">{expiry.message}</Callout>
                  ) : (
                    <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{expiry.message}</Text>
                  )}
                  <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                    Holder: {approval.holder}{approval.arn ? ` · ARN ${approval.arn}` : ''}{approval.startDate ? ` · Starts ${approval.startDate}` : ''}
                  </Text>
                  {approval.approvedAircraft.length ? (
                    <Text style={{ color: colors.foreground, fontSize: 13 }}>
                      Approved aircraft: {approval.approvedAircraft.join('; ')}
                    </Text>
                  ) : null}
                  {approval.conditions.slice(0, 8).map((cond, idx) => (
                    <Text key={`${idx}-${cond}`} style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17 }}>
                      • {cond}
                    </Text>
                  ))}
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
                  {approval.needsReconfirmation ? (
                    <ActionButton
                      label="Keep unconfirmed"
                      icon="x-circle"
                      secondary
                      onPress={() => {
                        void (async () => {
                          setActionError(null);
                          const res = await reocStore.confirmApproval(record.id, approval.id, false);
                          if (!res.ok) setActionError(res.error);
                        })();
                      }}
                    />
                  ) : null}
                </Panel>
              );
            })
          ) : (
            <Panel><Body>No CASA approval instrument has been imported for this ReOC yet.</Body></Panel>
          )}

          <SectionHeading title="Key people" detail="Document dates are preserved; superseded roles are flagged." />
          {record.keyPeople.length ? (
            record.keyPeople.map((person) => (
              <Panel key={person.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800', flex: 1 }}>
                    {person.position}: {person.name}
                  </Text>
                  {person.possiblyOutOfDate ? <Badge tone="warning">POSSIBLY OUT OF DATE</Badge> : null}
                </View>
                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                  {[
                    person.arn ? `ARN ${person.arn}` : '',
                    person.dateApproved ? `Approved ${person.dateApproved}` : '',
                    person.documentDate ? `Doc date ${person.documentDate}` : '',
                    person.sourcePage ? `p. ${person.sourcePage}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </Panel>
            ))
          ) : (
            <Panel><Body>No key personnel records stored.</Body></Panel>
          )}

          <SectionHeading title="Operator contacts" detail="Operational calls only. 000 is never dialled from ANC UAV." />
          {record.contacts.length ? (
            record.contacts.map((contact) => {
              const dialable =
                contact.number !== 'Number not found' &&
                !isEmergencyDialString(contact.number) &&
                cleanDialString(contact.number) !== null;
              return dialable ? (
                <CallButton
                  key={contact.id}
                  contact={{
                    id: contact.id,
                    name: `${contact.nameOrRole}${contact.isReportingContact ? ' (Reporting)' : ''}`,
                    number: contact.number,
                  }}
                />
              ) : (
                <Panel key={contact.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>{contact.nameOrRole}</Text>
                    <Badge tone="warning">NUMBER NOT FOUND</Badge>
                  </View>
                  <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                    {contact.sourceDocument}{contact.sourcePage ? ` · p. ${contact.sourcePage}` : ''}
                  </Text>
                </Panel>
              );
            })
          ) : (
            <Panel><Body>No operator contacts stored for this ReOC.</Body></Panel>
          )}

          <SectionHeading title="Requirements and procedures" detail="Accepted manual wording, grouped by operation and source page." />
          {record.requirements.length ? (
            [...REOC_OPERATIONS, 'Unsorted' as const].map((operation) => {
              const requirements = record.requirements.filter((requirement) => requirement.operation === operation);
              if (requirements.length === 0) return null;
              return (
                <View key={operation} style={{ gap: 8 }}>
                  <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '800' }}>{operation}</Text>
                  {requirements.map((requirement) => (
                    <Panel key={requirement.id}>
                      <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                        {requirement.group} · {requirement.condition}
                      </Text>
                      {requirement.heading !== 'Unsorted' ? (
                        <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{requirement.heading}</Text>
                      ) : null}
                      <Text selectable style={{ color: colors.foreground, fontSize: 14, lineHeight: 21 }}>
                        {requirement.exactWording}
                      </Text>
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        {requirement.sourceDocument}{requirement.sourcePage ? ` · p. ${requirement.sourcePage}` : ''}
                      </Text>
                    </Panel>
                  ))}
                </View>
              );
            })
          ) : (
            <Panel><Body>No reviewed manual requirements or procedures are stored.</Body></Panel>
          )}

          {record.disagreements.length > 0 ? (
            <>
              <SectionHeading title="Document disagreements & precedence" detail="Conflicting passages are shown together, never merged." />
              {record.disagreements.map((d) => (
                <Callout key={d.id} title={d.topic} tone="warning">
                  <Text style={{ color: colors.foreground, fontSize: 13 }}>
                    1. {d.firstStatement} ({d.firstSource})
                  </Text>
                  <Text style={{ color: colors.foreground, fontSize: 13 }}>
                    2. {d.secondStatement} ({d.secondSource})
                  </Text>
                  {d.precedenceWording ? (
                    <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '800' }}>
                      Precedence: {d.precedenceWording}
                    </Text>
                  ) : null}
                </Callout>
              ))}
            </>
          ) : null}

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
