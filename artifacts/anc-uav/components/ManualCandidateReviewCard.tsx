import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ManualCandidate } from '../data/types';
import { ActionButton, Badge, Body, Callout, Panel, TextField } from './FieldKit';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';

const labels: Record<ManualCandidate['kind'], string> = {
  rule: 'Possible rule',
  procedure: 'Possible procedure',
  checklist: 'Possible checklist item',
  communications: 'Communications reference',
  'operating-figure': 'Operating figure',
};

export function ManualCandidateReviewCard({
  candidate,
  onChange,
  disabled = false,
}: {
  candidate: ManualCandidate;
  onChange: (candidateId: string, patch: Partial<ManualCandidate>) => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  const ui = useUi();
  const [expanded, setExpanded] = useState(false);
  const tone = candidate.status === 'accepted' ? 'good' : candidate.status === 'discarded' ? 'muted' : 'warning';
  const statusLabel = candidate.status === 'accepted'
    ? 'REVIEWED BY YOU · UNVERIFIED'
    : candidate.status === 'discarded'
      ? 'NOT INCLUDED'
      : 'REVIEW REQUIRED';

  return (
    <Panel>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${labels[candidate.kind]}: ${candidate.title}`}
        testID={`manual-candidate-${candidate.id}`}
        disabled={disabled}
        onPress={() => setExpanded((value) => !value)}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, opacity: disabled ? 0.6 : 1 }}
      >
        <View style={{ flex: 1, gap: 5 }}>
          <Badge tone={tone}>{statusLabel}</Badge>
          <Text style={{ color: colors.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
            {candidate.title}
          </Text>
          <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
            {labels[candidate.kind]} · {candidate.sourceReference}
          </Text>
        </View>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.foreground}
        />
      </Pressable>

      {expanded ? (
        <View style={{ gap: 8 }}>
          {candidate.possibleConflictWith.length ? (
            <Callout title="Possible differing figures" tone="danger">
              Similar wording elsewhere has a different number or unit. Compare both passages in the original manual; the app does not decide which one applies.
            </Callout>
          ) : null}
          <Body style={{ fontWeight: '800' }}>Extracted evidence</Body>
          <Text selectable style={{ color: colors.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(21) }}>
            {candidate.evidenceText}
          </Text>
          <TextField
            label="Reviewed heading"
            value={candidate.title}
            maxLength={500}
            editable={!disabled}
            onChangeText={(title) => onChange(candidate.id, { title })}
          />
          <TextField
            label="Reviewed reference text"
            value={candidate.proposedText}
            multiline
            maxLength={10_000}
            editable={!disabled}
            onChangeText={(proposedText) => onChange(candidate.id, { proposedText })}
            style={{ minHeight: 120, paddingTop: 10, textAlignVertical: 'top', fontSize: ui.fs(16) }}
            hint="Editing this text does not change the source evidence above."
          />
          <ActionButton
            label={candidate.status === 'accepted' ? 'Remove from local pack' : 'Accept for local pack'}
            icon={candidate.status === 'accepted' ? 'minus-circle' : 'check-circle'}
            secondary={candidate.status === 'accepted'}
            disabled={disabled}
            testID={`review-candidate-${candidate.id}`}
            onPress={() =>
              onChange(candidate.id, {
                status: candidate.status === 'accepted' ? 'review-required' : 'accepted',
              })
            }
          />
          {candidate.status === 'discarded' ? (
            <ActionButton
              label="Return to review"
              icon="rotate-ccw"
              secondary
              disabled={disabled}
              onPress={() => onChange(candidate.id, { status: 'review-required' })}
            />
          ) : (
            <ActionButton
              label="Discard suggestion"
              icon="x-circle"
              secondary
              disabled={disabled}
              onPress={() => onChange(candidate.id, { status: 'discarded' })}
            />
          )}
          <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(19) }}>
            Suggestions are based on local text patterns. OCR and classification can be wrong; accepted content remains unverified.
          </Text>
        </View>
      ) : null}
    </Panel>
  );
}

