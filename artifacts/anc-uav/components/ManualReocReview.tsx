import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, SectionHeading, TextField } from '@/components/FieldKit';
import type { ManualAnalysisIndex } from '@/data/types';
import { useColors } from '@/hooks/useColors';
import {
  buildReocRecordFromExtraction,
  extractReocFromManual,
  skipAllInSection,
  summarizeReocReviewProgress,
  type ReocReviewDecision,
  type ReocReviewDecisions,
} from '@/lib/reoc-extractor';
import { approvalExpiryStatus, type ReocOperation } from '@/lib/reoc-records';
import {
  emptyReocReviewDecisions,
  reocReviewDraftStore,
} from '@/lib/reoc-review-draft';
import { reocStore } from '@/lib/reoc-store';

function DecisionRow({
  decision,
  onSelect,
  includeLabel = 'Include',
  skipLabel = 'Skip',
}: {
  decision?: ReocReviewDecision;
  onSelect: (value: ReocReviewDecision) => void;
  includeLabel?: string;
  skipLabel?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <ActionButton
          label={decision === 'include' ? `${includeLabel}d` : includeLabel}
          icon={decision === 'include' ? 'check-circle' : 'plus'}
          secondary={decision !== 'include'}
          onPress={() => onSelect('include')}
        />
      </View>
      <View style={{ flex: 1 }}>
        <ActionButton
          label={decision === 'skip' ? `${skipLabel}ped` : skipLabel}
          icon="slash"
          secondary={decision !== 'skip'}
          onPress={() => onSelect('skip')}
        />
      </View>
    </View>
  );
}

export function ManualReocReview({
  index,
  defaultReocLabel,
}: {
  index: ManualAnalysisIndex;
  defaultReocLabel: string;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [reocLabel, setReocLabel] = useState(defaultReocLabel);
  const [decisions, setDecisions] = useState<ReocReviewDecisions>(() => emptyReocReviewDecisions());
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [legacyResetNotice, setLegacyResetNotice] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hydratedDocId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setDraftHydrated(false);
    setLegacyResetNotice(null);
    setNotice(null);
    setError(null);
    hydratedDocId.current = null;
    void reocReviewDraftStore.loadDraft(index.documentId).then((saved) => {
      if (!active) return;
      if (saved) {
        setReocLabel(saved.reocLabel || defaultReocLabel);
        setDecisions(saved.decisions);
        if (saved.wasResetFromLegacyPositionKeys) {
          setLegacyResetNotice(
            'Earlier saved review choices were reset to Not reviewed because they were linked by list position. Records already saved were not changed.',
          );
        }
      } else {
        setReocLabel(defaultReocLabel);
        setDecisions(emptyReocReviewDecisions());
      }
      hydratedDocId.current = index.documentId;
      setDraftHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [index.documentId, defaultReocLabel]);

  useEffect(() => {
    if (!draftHydrated || hydratedDocId.current !== index.documentId) return;
    void reocReviewDraftStore.saveDraft(index.documentId, { reocLabel, decisions });
  }, [draftHydrated, index.documentId, reocLabel, decisions]);

  const extraction = useMemo(() => (open ? extractReocFromManual(index) : null), [index, open]);
  const progress = useMemo(
    () => (extraction ? summarizeReocReviewProgress(extraction, decisions) : null),
    [extraction, decisions],
  );

  const hasIdentityDetails = useMemo(() => {
    if (!extraction) return false;
    return Boolean(
      extraction.operatingAgency ||
        extraction.reocHolder ||
        Object.entries(extraction.identity).some(
          ([key, value]) =>
            key !== 'sourceDocument' &&
            key !== 'sourcePage' &&
            typeof value === 'string' &&
            value.trim().length > 0,
        ),
    );
  }, [extraction]);

  async function handleSaveReocRecord() {
    if (!extraction || !reocLabel.trim()) {
      setError('Enter the operator / ReOC label to link this record to.');
      return;
    }
    if (progress && progress.totalDecided === 0) {
      setError('Choose Include or Skip for at least one item before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const record = buildReocRecordFromExtraction({
        linkedReocLabel: reocLabel.trim(),
        index,
        extraction,
        decisions,
      });
      const result = await reocStore.saveRecord(record);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const remainingNote =
        progress && progress.totalNotReviewed > 0
          ? ` ${progress.totalNotReviewed} item(s) remain Not reviewed and unsaved so you can finish them later.`
          : '';
      setNotice(
        `Saved reviewed items to "${reocLabel.trim()}": ${record.keyPeople.length} person(s), ${record.contacts.length} contact(s), ${record.approvals.length} instrument(s), and ${record.requirements.length} requirement(s). Included CASA instruments remain unconfirmed until confirmed on file.${remainingNote}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save ReOC record.');
    } finally {
      setSaving(false);
    }
  }

  function cardBorderColor(decision?: ReocReviewDecision) {
    if (decision === 'include') return colors.signal;
    if (decision === 'skip') return colors.mutedForeground;
    return colors.border;
  }

  function statusBadgeLabel(decision?: ReocReviewDecision) {
    if (decision === 'include') return 'INCLUDED';
    if (decision === 'skip') return 'SKIPPED';
    return 'NOT REVIEWED';
  }

  return (
    <View style={{ marginBottom: 12 }}>
      <SectionHeading
        title="ReOC record & CASA instrument"
        detail="Stored separately from operating profiles. Save finished groups anytime; items left Not reviewed are never saved."
      />
      <Panel>
        <ActionButton
          label={open ? 'Hide ReOC & CASA extraction' : 'Extract ReOC record / CASA instrument'}
          icon="file-text"
          secondary
          onPress={() => setOpen((v) => !v)}
          testID="toggle-reoc-extraction"
        />

        {open && extraction ? (
          <View style={{ gap: 12, marginTop: 8 }}>
            {legacyResetNotice ? (
              <Callout title="Review choices reset" tone="warning">
                {legacyResetNotice}
              </Callout>
            ) : null}
            {extraction.warnings.map((w) => (
              <Callout key={w} title="Document note" tone="warning">{w}</Callout>
            ))}

            <TextField
              label="Link to operator / ReOC label"
              value={reocLabel}
              onChangeText={setReocLabel}
              placeholder="Operator or ReOC label shown in Profiles"
              maxLength={80}
            />

            <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
              {`Found: ${extraction.keyPeople.length} key people · ${extraction.contacts.length} contacts · ${extraction.approvals.length} CASA instruments · ${extraction.totalRequirementsFound} requirements across ${extraction.requirementsBySection.length} section(s)`}
            </Text>
            {progress ? (
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                {`Decisions saved on device: ${progress.totalIncluded} included · ${progress.totalSkipped} skipped · ${progress.totalNotReviewed} Not reviewed`}
              </Text>
            ) : null}

            {hasIdentityDetails ? (
              <View
                style={{
                  borderWidth: 2,
                  borderColor: cardBorderColor(decisions.identity),
                  padding: 10,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                    Organisation & ReOC identity
                  </Text>
                  <Badge tone={decisions.identity ? 'good' : 'warning'}>
                    {statusBadgeLabel(decisions.identity)}
                  </Badge>
                </View>
                <Text style={{ color: colors.foreground, fontSize: 13 }}>
                  Operating agency: {extraction.operatingAgency || 'Not stated'}
                </Text>
                <Text style={{ color: colors.foreground, fontSize: 13 }}>
                  ReOC holder: {extraction.reocHolder || 'Not stated'}
                </Text>
                {extraction.identity.reocNumber ? (
                  <Text style={{ color: colors.foreground, fontSize: 13 }}>
                    ReOC number: {extraction.identity.reocNumber}
                    {extraction.identity.reocRevision ? ` · Rev ${extraction.identity.reocRevision}` : ''}
                  </Text>
                ) : null}
                {extraction.identity.arn ? (
                  <Text style={{ color: colors.foreground, fontSize: 13 }}>
                    ARN: {extraction.identity.arn}
                  </Text>
                ) : null}
                <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                  {extraction.identity.sourceDocument}
                  {extraction.identity.sourcePage ? ` · p. ${extraction.identity.sourcePage}` : ''}
                </Text>
                <DecisionRow
                  decision={decisions.identity}
                  onSelect={(value) => setDecisions((prev) => ({ ...prev, identity: value }))}
                />
              </View>
            ) : null}

            {extraction.keyPeople.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review key people one by one ({extraction.keyPeople.length})
                </Text>
                <ActionButton
                  label="Skip all in this section"
                  icon="slash"
                  secondary
                  onPress={() =>
                    setDecisions((prev) =>
                      skipAllInSection(prev, 'keyPeople', extraction.keyPeople.map((p) => p.id)),
                    )
                  }
                />
                {extraction.keyPeople.map((person) => {
                  const decision = decisions.keyPeople[person.id];
                  return (
                    <View
                      key={person.id}
                      style={{
                        borderWidth: 2,
                        borderColor: cardBorderColor(decision),
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {person.position}: {person.name}
                        </Text>
                        <Badge tone={decision ? 'good' : 'warning'}>
                          {statusBadgeLabel(decision)}
                        </Badge>
                      </View>
                      {person.arn || person.dateApproved ? (
                        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                          {[person.arn ? `ARN ${person.arn}` : '', person.dateApproved ? `Date ${person.dateApproved}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      ) : null}
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        {person.sourceDocument}{person.sourcePage ? ` · p. ${person.sourcePage}` : ''}
                      </Text>
                      <DecisionRow
                        decision={decision}
                        onSelect={(value) =>
                          setDecisions((prev) => ({
                            ...prev,
                            keyPeople: { ...prev.keyPeople, [person.id]: value },
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {extraction.contacts.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review extracted contacts one by one (000 excluded)
                </Text>
                <ActionButton
                  label="Skip all in this section"
                  icon="slash"
                  secondary
                  onPress={() =>
                    setDecisions((prev) =>
                      skipAllInSection(prev, 'contacts', extraction.contacts.map((c) => c.id)),
                    )
                  }
                />
                {extraction.contacts.map((contact) => {
                  const decision = decisions.contacts[contact.id];
                  return (
                    <View
                      key={contact.id}
                      style={{
                        borderWidth: 2,
                        borderColor: cardBorderColor(decision),
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {contact.nameOrRole} — {contact.number}
                        </Text>
                        <Badge tone={decision ? 'good' : 'warning'}>
                          {statusBadgeLabel(decision)}
                        </Badge>
                      </View>
                      {contact.isReportingContact ? <Badge>REPORTING</Badge> : null}
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        {contact.sourceDocument}{contact.sourcePage ? ` · p. ${contact.sourcePage}` : ''}
                      </Text>
                      <DecisionRow
                        decision={decision}
                        onSelect={(value) =>
                          setDecisions((prev) => ({
                            ...prev,
                            contacts: { ...prev.contacts, [contact.id]: value },
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {extraction.approvals.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review CASA instruments one by one (saved unconfirmed)
                </Text>
                <ActionButton
                  label="Skip all in this section"
                  icon="slash"
                  secondary
                  onPress={() =>
                    setDecisions((prev) =>
                      skipAllInSection(prev, 'approvals', extraction.approvals.map((a) => a.id)),
                    )
                  }
                />
                {extraction.approvals.map((approval) => {
                  const decision = decisions.approvals[approval.id];
                  const expiry = approvalExpiryStatus(approval.expiryDate);
                  return (
                    <View
                      key={approval.id}
                      style={{
                        borderWidth: 2,
                        borderColor: cardBorderColor(decision),
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {approval.instrumentNumber}
                          {approval.revision ? ` · Rev ${approval.revision}` : ' · Revision check'}
                        </Text>
                        <Badge>{approval.allows}</Badge>
                        <Badge tone={decision ? 'good' : 'warning'}>
                          {statusBadgeLabel(decision)}
                        </Badge>
                      </View>
                      <Text style={{ color: colors.foreground, fontSize: 13 }}>
                        Holder: {approval.holder || 'Not stated (check)'}
                      </Text>
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        Start: {approval.startDate || 'Check'} · Expiry: {approval.expiryDate || 'Check'} ({expiry.state === 'unknown' ? 'Expiry not readable: check' : expiry.message})
                      </Text>
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        {approval.conditions.length} Schedule 1 condition(s) · {approval.approvedAircraft.length} approved aircraft · {approval.sourceDocument}{approval.sourcePage ? ` · p. ${approval.sourcePage}` : ''}
                      </Text>
                      <DecisionRow
                        decision={decision}
                        onSelect={(value) =>
                          setDecisions((prev) => ({
                            ...prev,
                            approvals: { ...prev.approvals, [approval.id]: value },
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {extraction.listedApprovalsInManual.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review operations listed in manual text
                </Text>
                <ActionButton
                  label="Skip all in this section"
                  icon="slash"
                  secondary
                  onPress={() =>
                    setDecisions((prev) =>
                      skipAllInSection(prev, 'listedApprovals', extraction.listedApprovalsInManual),
                    )
                  }
                />
                {extraction.listedApprovalsInManual.map((operation: ReocOperation) => {
                  const decision = decisions.listedApprovals[operation];
                  return (
                    <View
                      key={operation}
                      style={{
                        borderWidth: 2,
                        borderColor: cardBorderColor(decision),
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {operation} listed in manual (does not confirm CASA approval)
                        </Text>
                        <Badge tone={decision ? 'good' : 'warning'}>
                          {statusBadgeLabel(decision)}
                        </Badge>
                      </View>
                      <DecisionRow
                        decision={decision}
                        onSelect={(value) =>
                          setDecisions((prev) => ({
                            ...prev,
                            listedApprovals: { ...prev.listedApprovals, [operation]: value },
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {extraction.requirementsBySection.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  {`Requirements by section (${extraction.totalRequirementsFound} found — optional to finish now)`}
                </Text>
                {extraction.requirementsBySection.map((sectionGroup) => {
                  const sectionNotReviewed = sectionGroup.items.filter(
                    (req) => !decisions.requirements[req.id],
                  ).length;
                  return (
                    <View key={sectionGroup.section} style={{ gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '800', flex: 1 }}>
                          {`${sectionGroup.section} (${sectionGroup.count} · ${sectionNotReviewed} Not reviewed)`}
                        </Text>
                      </View>
                      <ActionButton
                        label="Skip all in this section"
                        icon="slash"
                        secondary
                        onPress={() =>
                          setDecisions((prev) =>
                            skipAllInSection(
                              prev,
                              'requirements',
                              sectionGroup.items.map((req) => req.id),
                            ),
                          )
                        }
                      />
                      {sectionGroup.items.map((requirement) => {
                        const decision = decisions.requirements[requirement.id];
                        return (
                          <View
                            key={requirement.id}
                            style={{
                              borderWidth: 2,
                              borderColor: cardBorderColor(decision),
                              padding: 10,
                              gap: 6,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '800', flex: 1 }}>
                                {requirement.operation} · {requirement.group}
                              </Text>
                              <Badge tone={decision ? 'good' : 'warning'}>
                                {statusBadgeLabel(decision)}
                              </Badge>
                            </View>
                            <Text style={{ color: colors.foreground, fontSize: 13, lineHeight: 19 }}>
                              {requirement.exactWording}
                            </Text>
                            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                              {requirement.sourceDocument}{requirement.sourcePage ? ` · p. ${requirement.sourcePage}` : ''}
                            </Text>
                            <DecisionRow
                              decision={decision}
                              onSelect={(value) =>
                                setDecisions((prev) => ({
                                  ...prev,
                                  requirements: { ...prev.requirements, [requirement.id]: value },
                                }))
                              }
                            />
                          </View>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {extraction.disagreements.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review document disagreements one by one
                </Text>
                <ActionButton
                  label="Skip all in this section"
                  icon="slash"
                  secondary
                  onPress={() =>
                    setDecisions((prev) =>
                      skipAllInSection(prev, 'disagreements', extraction.disagreements.map((d) => d.id)),
                    )
                  }
                />
                {extraction.disagreements.map((item) => {
                  const decision = decisions.disagreements[item.id];
                  return (
                    <View
                      key={item.id}
                      style={{
                        borderWidth: 2,
                        borderColor: cardBorderColor(decision),
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {item.topic}
                        </Text>
                        <Badge tone={decision ? 'good' : 'warning'}>
                          {statusBadgeLabel(decision)}
                        </Badge>
                      </View>
                      <Text style={{ color: colors.foreground, fontSize: 13 }}>
                        {item.firstSource}: {item.firstStatement}
                      </Text>
                      <Text style={{ color: colors.foreground, fontSize: 13 }}>
                        {item.secondSource}: {item.secondStatement}
                      </Text>
                      <DecisionRow
                        decision={decision}
                        onSelect={(value) =>
                          setDecisions((prev) => ({
                            ...prev,
                            disagreements: { ...prev.disagreements, [item.id]: value },
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {progress && progress.totalNotReviewed > 0 ? (
              <Callout title="Partial save allowed" tone="warning">
                {`${progress.totalNotReviewed} item(s) are still Not reviewed. You can save finished groups now — Not reviewed items stay unsaved, and your decisions remain saved here when you return.`}
              </Callout>
            ) : null}

            {error ? <Callout title="ReOC record not saved" tone="danger">{error}</Callout> : null}
            {notice ? (
              <Callout title="ReOC record saved" tone="good">
                {notice}
              </Callout>
            ) : null}

            <ActionButton
              label={saving ? 'Saving ReOC record…' : 'Save reviewed groups'}
              icon="save"
              disabled={saving || (progress !== null && progress.totalDecided === 0)}
              onPress={() => void handleSaveReocRecord()}
              testID="save-reoc-record"
            />
            {notice ? (
              <ActionButton
                label="Open ReOC details"
                icon="arrow-right"
                secondary
                onPress={() => router.push({ pathname: '/reoc-details', params: { reoc: reocLabel.trim() } })}
              />
            ) : null}
          </View>
        ) : null}
      </Panel>
    </View>
  );
}
