import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  ActionButton,
  Badge,
  Body,
  Callout,
  Panel,
  SectionHeading,
  TextField,
} from './FieldKit';
import { ProfileForm } from './ProfileForm';
import type { Aircraft } from '../lib/aircraft';
import type {
  ManualAnalysisIndex,
  ManualProfileReviewChoices,
} from '../data/types';
import {
  blankProfileDraft,
  buildManualReferenceNote,
  extractProfileCandidatesFromManual,
  findLessRestrictiveWarnings,
  type OperationScope,
  type ProfileLimitField,
} from '../lib/manual-profile-candidates';
import {
  findVersion,
  normalise,
  type ProfileDraft,
} from '../lib/operating-profiles';
import { useProfiles } from '../lib/profile-store';
import { useColors } from '../hooks/useColors';

type Step = 'classify' | 'target' | 'review' | 'form';
type FieldChoice = {
  mode: 'pending' | 'use' | 'edit' | 'blank' | 'prior-version';
  value: string;
  pageNumber: number | null;
};

const LIMIT_META: Array<{ key: ProfileLimitField; label: string; unit: string }> = [
  { key: 'maxHeightM', label: 'Maximum height AGL', unit: 'metres' },
  { key: 'peopleM', label: 'Minimum distance from uninvolved people', unit: 'metres' },
  { key: 'verticalFt', label: 'Crewed aircraft vertical separation', unit: 'feet' },
  { key: 'horizontalM', label: 'Crewed aircraft horizontal separation', unit: 'metres' },
];

export function ManualProfileDraftReview({
  index,
  onSaveReviewState,
  onComplete,
  onCancel,
}: {
  index: ManualAnalysisIndex;
  onSaveReviewState?: (choices: ManualProfileReviewChoices) => void;
  onComplete: (message: string) => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  const profileState = useProfiles();
  const doc = profileState.doc;

  const extraction = useMemo(
    () => extractProfileCandidatesFromManual(index),
    [index],
  );

  const [step, setStep] = useState<Step>('classify');
  const [referenceOnlyBlocked, setReferenceOnlyBlocked] = useState(false);
  const [selectedScope, setSelectedScope] = useState<OperationScope>(
    extraction.drafts[0]?.operationScope ?? 'VLOS',
  );
  const [targetMode, setTargetMode] = useState<'new' | 'version'>('new');
  const [targetProfileId, setTargetProfileId] = useState<string>(
    doc?.profiles[0]?.id ?? '',
  );
  const [fieldChoices, setFieldChoices] = useState<Record<ProfileLimitField, FieldChoice>>({
    maxHeightM: { mode: 'pending', value: '', pageNumber: null },
    peopleM: { mode: 'pending', value: '', pageNumber: null },
    verticalFt: { mode: 'pending', value: '', pageNumber: null },
    horizontalM: { mode: 'pending', value: '', pageNumber: null },
  });
  const [selectedAircraftIds, setSelectedAircraftIds] = useState<Record<string, boolean>>({});
  const [formDraft, setFormDraft] = useState<ProfileDraft | null>(null);

  const proposal =
    extraction.drafts.find((d) => d.operationScope === selectedScope) ??
    extraction.drafts[0];

  const savedReocs = useMemo(
    () => Array.from(new Set((doc?.profiles ?? []).map((p) => p.reoc))),
    [doc],
  );
  const manualReoc = (index.metadata.reocLabel || index.metadata.operatorName).trim();
  const reocMatchesSaved =
    savedReocs.length === 0 ||
    savedReocs.some((reoc) => normalise(reoc) === normalise(manualReoc));

  const targetProfile =
    targetMode === 'version'
      ? doc?.profiles.find((p) => p.id === targetProfileId) ?? null
      : null;
  const latestPriorVersion =
    targetProfile && targetProfile.versions.length > 0
      ? targetProfile.versions[targetProfile.versions.length - 1]
      : null;

  const activeEntry = findVersion(doc, doc?.activeVersionId ?? null);
  const activeLimits = activeEntry?.version.limits ?? null;

  const chosenLimitsMap = useMemo(() => {
    const out: Partial<Record<ProfileLimitField, string>> = {};
    for (const { key } of LIMIT_META) {
      const choice = fieldChoices[key];
      if (choice.mode !== 'pending' && choice.mode !== 'blank') {
        out[key] = choice.value;
      }
    }
    return out;
  }, [fieldChoices]);

  const lessRestrictiveWarnings = useMemo(
    () => findLessRestrictiveWarnings(chosenLimitsMap, activeLimits),
    [chosenLimitsMap, activeLimits],
  );

  function setChoice(field: ProfileLimitField, next: FieldChoice) {
    setFieldChoices((current) => ({ ...current, [field]: next }));
  }

  function openProfileForm() {
    const draft = blankProfileDraft(proposal.operationScope);
    draft.reoc = targetProfile ? targetProfile.reoc : proposal.suggestedDraft.reoc;
    draft.name = targetProfile ? targetProfile.name : proposal.suggestedDraft.name;
    draft.label = proposal.suggestedDraft.label;
    draft.operationType = proposal.operationScope;
    draft.effectiveNote = proposal.suggestedDraft.effectiveNote;

    const fieldSources: Partial<
      Record<ProfileLimitField, { fromManualUnchanged: boolean; pageNumber: number | null }>
    > = {};

    for (const { key } of LIMIT_META) {
      const choice = fieldChoices[key];
      draft[key] = choice.mode === 'blank' || choice.mode === 'pending' ? '' : choice.value;
      fieldSources[key] = {
        fromManualUnchanged: choice.mode === 'use',
        pageNumber: choice.mode === 'use' ? choice.pageNumber : null,
      };
    }

    draft.manual = buildManualReferenceNote({
      manualTitle: index.metadata.manualTitle,
      manualVersion: index.metadata.manualVersion,
      fieldSources,
    });

    const chosenAircraft: Aircraft[] = [];
    for (const ac of proposal.aircraftCandidates) {
      if (ac.distanceM === null) continue;
      if (!selectedAircraftIds[ac.id]) continue;
      chosenAircraft.push({
        id: ac.id,
        name: ac.name,
        distanceM: ac.distanceM,
        source: ac.distanceNote,
      });
    }
    draft.aircraft = chosenAircraft;

    if (onSaveReviewState) {
      onSaveReviewState({
        documentClass: 'own-manual',
        updatedAt: new Date().toISOString(),
        chosenFields: {
          maxHeightM: {
            mode: fieldChoices.maxHeightM.mode === 'pending' ? 'blank' : fieldChoices.maxHeightM.mode,
            value: fieldChoices.maxHeightM.value,
            pageNumber: fieldChoices.maxHeightM.pageNumber,
          },
          peopleM: {
            mode: fieldChoices.peopleM.mode === 'pending' ? 'blank' : fieldChoices.peopleM.mode,
            value: fieldChoices.peopleM.value,
            pageNumber: fieldChoices.peopleM.pageNumber,
          },
          verticalFt: {
            mode: fieldChoices.verticalFt.mode === 'pending' ? 'blank' : fieldChoices.verticalFt.mode,
            value: fieldChoices.verticalFt.value,
            pageNumber: fieldChoices.verticalFt.pageNumber,
          },
          horizontalM: {
            mode: fieldChoices.horizontalM.mode === 'pending' ? 'blank' : fieldChoices.horizontalM.mode,
            value: fieldChoices.horizontalM.value,
            pageNumber: fieldChoices.horizontalM.pageNumber,
          },
        },
      });
    }

    setFormDraft(draft);
    setStep('form');
  }

  if (step === 'form' && formDraft) {
    return (
      <View style={{ gap: 12 }}>
        <SectionHeading
          title="Save reviewed profile draft"
          detail="Saved via ProfileForm without changing your active version."
        />
        <ProfileForm
          mode={targetProfile ? 'version' : 'new'}
          initial={formDraft}
          target={
            targetProfile && doc
              ? { profileId: targetProfile.id, expectedRevision: doc.revision }
              : undefined
          }
          reocOptions={savedReocs}
          versionCount={targetProfile?.versions.length ?? 0}
          onSaved={onComplete}
          onCancel={() => {
            setFormDraft(null);
            onCancel();
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }} testID="manual-profile-draft-review">
      <SectionHeading
        title="Create profile draft from manual"
        detail="Review one field at a time. Saving never activates a version automatically."
      />

      {step === 'classify' ? (
        <Panel>
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '800' }}>
            What is this document?
          </Text>
          <Body>
            Only create an operating profile draft from your own operator&apos;s operations manual. Templates, guidance, reports, and other operators&apos; manuals stay for offline search and local packs only.
          </Body>

          {extraction.isTemplateWithPlaceholders ? (
            <Callout title="Template placeholders detected" tone="warning">
              Placeholders such as {extraction.placeholderFindings.slice(0, 3).join(', ')} appear in this document. Check carefully before creating an operating profile.
            </Callout>
          ) : null}

          {extraction.isGuidanceOrReport && extraction.guidanceOrReportReason ? (
            <Callout title="Guidance or report detected" tone="warning">
              {extraction.guidanceOrReportReason}
            </Callout>
          ) : null}

          {!reocMatchesSaved ? (
            <Callout title="Operator does not match a saved ReOC" tone="warning">
              &ldquo;{manualReoc}&rdquo; does not match any ReOC currently saved in your profiles. Verify this is your own operator&apos;s manual before continuing.
            </Callout>
          ) : null}

          {referenceOnlyBlocked ? (
            <Callout title="Kept for search and packs only">
              No profile draft was created. This document remains available for offline search and local packs.
            </Callout>
          ) : null}

          <ActionButton
            label="My operator's manual — continue"
            icon="check-circle"
            onPress={() => {
              setReferenceOnlyBlocked(false);
              setStep('target');
            }}
            testID="classify-own-manual"
          />
          <ActionButton
            label="Another operator's manual, template, guidance or report"
            icon="book-open"
            secondary
            onPress={() => {
              setReferenceOnlyBlocked(true);
              onSaveReviewState?.({
                documentClass: 'reference-only',
                updatedAt: new Date().toISOString(),
              });
            }}
            testID="classify-reference-only"
          />
          <ActionButton
            label="Cancel"
            icon="x"
            secondary
            onPress={onCancel}
            testID="cancel-profile-draft-flow"
          />
        </Panel>
      ) : null}

      {step === 'target' ? (
        <Panel>
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '800' }}>
            Where should this draft go?
          </Text>
          {extraction.drafts.length > 1 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 13, fontWeight: '700' }}>
                Operation-scope drafts found in this manual:
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {extraction.drafts.map((d) => {
                  const selected = d.operationScope === selectedScope;
                  return (
                    <Pressable
                      key={d.operationScope}
                      onPress={() => setSelectedScope(d.operationScope)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderWidth: 2,
                        borderColor: colors.ink,
                        backgroundColor: selected ? colors.ink : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          color: selected ? colors.background : colors.foreground,
                          fontWeight: '800',
                          fontSize: 13,
                        }}
                      >
                        {d.operationScope}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setTargetMode('new')}
              style={{
                flex: 1,
                padding: 12,
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: targetMode === 'new' ? colors.ink : 'transparent',
              }}
            >
              <Text
                style={{
                  color: targetMode === 'new' ? colors.background : colors.foreground,
                  fontWeight: '800',
                  textAlign: 'center',
                }}
              >
                New profile
              </Text>
            </Pressable>
            <Pressable
              disabled={!doc || doc.profiles.length === 0}
              onPress={() => setTargetMode('version')}
              style={{
                flex: 1,
                padding: 12,
                borderWidth: 2,
                borderColor: colors.ink,
                opacity: !doc || doc.profiles.length === 0 ? 0.45 : 1,
                backgroundColor: targetMode === 'version' ? colors.ink : 'transparent',
              }}
            >
              <Text
                style={{
                  color: targetMode === 'version' ? colors.background : colors.foreground,
                  fontWeight: '800',
                  textAlign: 'center',
                }}
              >
                New version of existing
              </Text>
            </Pressable>
          </View>

          {targetMode === 'version' && doc?.profiles.length ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 13, fontWeight: '700' }}>
                Select existing profile:
              </Text>
              {doc.profiles.map((p) => {
                const selected = p.id === targetProfileId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setTargetProfileId(p.id)}
                    style={{
                      padding: 10,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      backgroundColor: selected ? colors.ink : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? colors.background : colors.foreground,
                        fontWeight: '800',
                      }}
                    >
                      {p.name} ({p.reoc})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <ActionButton
            label="Review extracted fields"
            icon="arrow-right"
            onPress={() => setStep('review')}
            testID="continue-to-field-review"
          />
          <ActionButton label="Cancel" icon="x" secondary onPress={onCancel} />
        </Panel>
      ) : null}

      {step === 'review' ? (
        <View style={{ gap: 12 }}>
          {proposal.warnings.map((w, idx) => (
            <Callout key={`${idx}-${w}`} title="Check before saving" tone="warning">
              {w}
            </Callout>
          ))}

          {lessRestrictiveWarnings.map((w) => (
            <Callout
              key={`lr-${w.field}`}
              title="Less restrictive than active version"
              tone="danger"
            >
              {w.message}
            </Callout>
          ))}

          {LIMIT_META.map(({ key, label, unit }) => {
            const summary = proposal.limitSummaries[key];
            const choice = fieldChoices[key];
            const firstCandidate = summary.candidates[0] ?? null;
            const priorVal = latestPriorVersion ? String(latestPriorVersion.limits[key]) : null;
            const statusTone =
              summary.status === 'clear'
                ? 'good'
                : summary.status === 'conflict'
                  ? 'danger'
                  : 'warning';

            return (
              <Panel key={key}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800', flex: 1 }}>
                    {label} ({unit})
                  </Text>
                  <Badge tone={statusTone}>{summary.status.toUpperCase()}</Badge>
                </View>

                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                  {summary.reason}
                </Text>

                {summary.suggestedValue ? (
                  <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>
                    Suggested: {summary.suggestedValue} {unit}
                    {firstCandidate?.pageNumber !== null && firstCandidate?.pageNumber !== undefined
                      ? ` · PDF p. ${firstCandidate.pageNumber}`
                      : ''}
                  </Text>
                ) : (
                  <Text style={{ color: colors.mutedForeground, fontSize: 13, fontWeight: '700' }}>
                    No single value auto-selected (starts blank).
                  </Text>
                )}

                {summary.candidates.slice(0, 3).map((c) => (
                  <Text key={c.id} style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17 }}>
                    {c.pageNumber !== null ? `p. ${c.pageNumber}` : 'Text'} ({c.section}): &ldquo;{c.originalWording}&rdquo;
                  </Text>
                ))}

                {summary.notedConditions.map((note, idx) => (
                  <Text key={`${idx}-${note}`} style={{ color: colors.foreground, fontSize: 12, fontWeight: '700' }}>
                    Condition: {note}
                  </Text>
                ))}

                {choice.mode === 'edit' ? (
                  <TextField
                    label={`Edited ${label} (${unit})`}
                    value={choice.value}
                    keyboardType="decimal-pad"
                    onChangeText={(val) =>
                      setChoice(key, { mode: 'edit', value: val, pageNumber: null })
                    }
                    placeholder={`Enter ${unit}`}
                  />
                ) : null}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {summary.suggestedValue ? (
                    <ActionButton
                      label={choice.mode === 'use' ? 'Using manual figure' : 'Use'}
                      icon="check"
                      secondary={choice.mode !== 'use'}
                      onPress={() =>
                        setChoice(key, {
                          mode: 'use',
                          value: summary.suggestedValue,
                          pageNumber: firstCandidate?.pageNumber ?? null,
                        })
                      }
                      testID={`field-use-${key}`}
                    />
                  ) : null}
                  <ActionButton
                    label={choice.mode === 'edit' ? 'Editing' : 'Edit'}
                    icon="edit-2"
                    secondary={choice.mode !== 'edit'}
                    onPress={() =>
                      setChoice(key, {
                        mode: 'edit',
                        value: choice.value || summary.suggestedValue || '',
                        pageNumber: null,
                      })
                    }
                    testID={`field-edit-${key}`}
                  />
                  <ActionButton
                    label={choice.mode === 'blank' ? 'Left blank' : 'Leave blank'}
                    icon="minus-circle"
                    secondary={choice.mode !== 'blank'}
                    onPress={() =>
                      setChoice(key, { mode: 'blank', value: '', pageNumber: null })
                    }
                    testID={`field-blank-${key}`}
                  />
                  {priorVal && latestPriorVersion ? (
                    <ActionButton
                      label={`Use figure from version ${latestPriorVersion.label} (${priorVal})`}
                      icon="copy"
                      secondary={choice.mode !== 'prior-version'}
                      onPress={() =>
                        setChoice(key, {
                          mode: 'prior-version',
                          value: priorVal,
                          pageNumber: null,
                        })
                      }
                      testID={`field-prior-${key}`}
                    />
                  ) : null}
                </View>
              </Panel>
            );
          })}

          {proposal.aircraftCandidates.length > 0 ? (
            <View style={{ gap: 8 }}>
              <SectionHeading
                title="Aircraft found in manual"
                detail="Only aircraft with a stated operational distance can be selected."
              />
              {proposal.aircraftCandidates.map((ac) => {
                const selected = !!selectedAircraftIds[ac.id];
                return (
                  <Panel key={ac.id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800', flex: 1 }}>
                        {ac.name}
                      </Text>
                      <Badge tone={ac.distanceM !== null ? 'good' : 'warning'}>
                        {ac.distanceM !== null ? `${ac.distanceM} m` : 'DISTANCE NOT FOUND'}
                      </Badge>
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                      {ac.distanceNote} · {ac.reason}
                    </Text>
                    {ac.distanceM !== null ? (
                      <ActionButton
                        label={selected ? 'Included in draft (tap to remove)' : 'Use this aircraft'}
                        icon={selected ? 'check-square' : 'square'}
                        secondary={!selected}
                        onPress={() =>
                          setSelectedAircraftIds((prev) => ({ ...prev, [ac.id]: !prev[ac.id] }))
                        }
                      />
                    ) : null}
                  </Panel>
                );
              })}
            </View>
          ) : null}

          <ActionButton
            label="Open in Profile Form"
            icon="sliders"
            onPress={openProfileForm}
            testID="open-profile-form-from-manual"
          />
          <ActionButton label="Cancel and discard draft" icon="x" secondary onPress={onCancel} />
        </View>
      ) : null}
    </View>
  );
}
