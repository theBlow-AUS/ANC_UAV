import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, SectionHeading, TextField } from '@/components/FieldKit';
import type { ManualAnalysisIndex } from '@/data/types';
import { useColors } from '@/hooks/useColors';
import { buildReocRecordFromExtraction, extractReocFromManual } from '@/lib/reoc-extractor';
import { reocStore } from '@/lib/reoc-store';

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
  const [selectedContacts, setSelectedContacts] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const extraction = useMemo(() => (open ? extractReocFromManual(index) : null), [index, open]);

  async function handleSaveReocRecord() {
    if (!extraction || !reocLabel.trim()) {
      setError('Enter the operator / ReOC label to link this record to.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const acceptedContacts = extraction.contacts.filter((c) => selectedContacts[c.id] === true);
      const record = buildReocRecordFromExtraction({
        linkedReocLabel: reocLabel.trim(),
        index,
        extraction,
        acceptedContacts,
      });
      const result = await reocStore.saveRecord(record);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(`Saved ReOC record linked to "${reocLabel.trim()}" with ${acceptedContacts.length} reviewed contact(s).`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ marginBottom: 12 }}>
      <SectionHeading
        title="ReOC record & CASA instrument"
        detail="Stored separately from operating profiles. Contacts are reviewed one by one."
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
          <View style={{ gap: 10, marginTop: 8 }}>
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

            <View style={{ gap: 4 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                Operating agency: {extraction.operatingAgency || 'Not stated'}
              </Text>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                ReOC holder: {extraction.reocHolder || 'Not stated'}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                {`Key people found: ${extraction.keyPeople.length} · CASA instruments: ${extraction.approvals.length} · Requirements: ${extraction.requirements.length}`}
              </Text>
            </View>

            {extraction.contacts.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>
                  Review extracted contacts one by one (000 excluded)
                </Text>
                {extraction.contacts.map((contact) => {
                  const chosen = selectedContacts[contact.id] === true;
                  return (
                    <View
                      key={contact.id}
                      style={{
                        borderWidth: 2,
                        borderColor: chosen ? colors.signal : colors.border,
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800', flex: 1 }}>
                          {contact.nameOrRole} — {contact.number}
                        </Text>
                        {contact.isReportingContact ? <Badge>REPORTING</Badge> : null}
                      </View>
                      <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                        {contact.sourceDocument}{contact.sourcePage ? ` · p. ${contact.sourcePage}` : ''}
                      </Text>
                      <ActionButton
                        label={chosen ? 'Included (tap to skip)' : 'Include contact'}
                        icon={chosen ? 'check-circle' : 'plus'}
                        secondary={!chosen}
                        onPress={() =>
                          setSelectedContacts((prev) => ({ ...prev, [contact.id]: !chosen }))
                        }
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            {error ? <Callout title="ReOC record not saved" tone="danger">{error}</Callout> : null}
            {notice ? (
              <Callout title="ReOC record saved" tone="good">
                {notice}
              </Callout>
            ) : null}

            <ActionButton
              label={saving ? 'Saving ReOC record…' : 'Save ReOC record'}
              icon="save"
              disabled={saving}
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
