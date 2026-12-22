import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { ActionButton, Callout, Panel, Screen, TextField } from '../components/FieldKit';
import { useAppData } from '../context/AppDataContext';
import { validateAviationVoiceMHz } from '../lib/agency-frequencies';

export default function AddAssignmentScreen() {
  const { activePack, addIncidentFrequency } = useAppData();
  const [incident, setIncident] = useState('');
  const [sector, setSector] = useState('');
  const [frequencyMHz, setFrequencyMHz] = useState('');
  const [assignedBy, setAssignedBy] = useState('');
  const [validity, setValidity] = useState('');

  const freqCheck = useMemo(
    () => (frequencyMHz.trim() ? validateAviationVoiceMHz(frequencyMHz) : null),
    [frequencyMHz],
  );

  async function save() {
    if (!incident.trim()) {
      Alert.alert('Check the details', 'Enter an incident or job name.');
      return;
    }
    const checked = validateAviationVoiceMHz(frequencyMHz);
    if (!checked.ok) {
      Alert.alert('Check the frequency', checked.error);
      return;
    }
    await addIncidentFrequency({
      id: `assignment-${Date.now().toString(36)}`,
      packId: activePack.id,
      incident: incident.trim(),
      sector: sector.trim(),
      frequencyMHz: checked.exact,
      assignedBy: assignedBy.trim(),
      validity: validity.trim(),
      enteredAt: new Date().toISOString(),
    });
    router.back();
  }

  return (
    <Screen
      eyebrow="Assigned for this job"
      title="Record assigned frequency"
      subtitle="Shown above standing agency frequencies on Comms and Aviate."
      back
    >
      <Callout title="Record only — does not assign or verify">
        Enter a frequency received for an incident or job. This app stores the exact figure you type and never allocates or infers a frequency from GPS.
      </Callout>
      <Panel>
        <TextField label="Incident or job name" value={incident} onChangeText={setIncident} placeholder="Incident or job" testID="assignment-incident" />
        <TextField label="Sector / group" value={sector} onChangeText={setSector} placeholder="Optional" testID="assignment-sector" />
        <TextField label="Frequency (MHz, 118.000–136.975)" value={frequencyMHz} onChangeText={setFrequencyMHz} placeholder="e.g. 126.7" keyboardType="decimal-pad" testID="assignment-frequency" />
        {freqCheck && freqCheck.ok && freqCheck.warning ? (
          <Callout title="Unusual channel — double-check" tone="warning">
            {freqCheck.warning}
          </Callout>
        ) : null}
        <TextField label="Assigned by" value={assignedBy} onChangeText={setAssignedBy} placeholder="Name or role; optional" testID="assignment-authority" />
        <TextField label="Validity / review time" value={validity} onChangeText={setValidity} placeholder="As advised; optional" testID="assignment-validity" />
        <ActionButton label="Save assigned frequency" icon="save" onPress={save} testID="save-assignment" />
      </Panel>
    </Screen>
  );
}
