import { useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Callout, Panel, Screen, TextField } from '@/components/FieldKit';
import { CallButton } from '@/components/CallButton';
import { DemoBanner } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { findLinkedReocRecord } from '@/lib/reoc-records';
import { useReocRecords } from '@/lib/reoc-store';
import { cleanDialString, isEmergencyDialString, setUi } from '@/lib/ui-store';

export default function SettingsContactsScreen() {
  const c = useColors();
  const ui = useUi();
  const profilesState = useProfiles();
  const reocState = useReocRecords();
  const activeProfile = findVersion(profilesState.doc, profilesState.doc?.activeVersionId ?? null);
  const activeReoc = findLinkedReocRecord(reocState.doc, activeProfile?.profile.reoc);
  const activeOperatorContacts = (activeReoc?.contacts ?? []).filter(
    (contact) =>
      contact.number !== 'Number not found' &&
      !isEmergencyDialString(contact.number) &&
      cleanDialString(contact.number) !== null,
  );
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const numberValid = cleanDialString(number) !== null && !isEmergencyDialString(number);
  const emergencyNumber = number.trim().length > 0 && isEmergencyDialString(number);
  const canAdd = name.trim().length > 0 && numberValid && ui.hydrated;

  const add = () => {
    if (!canAdd) return;
    const id = Date.now().toString() + Math.random().toString(36).slice(2, 8);
    setUi({ contacts: [...ui.contacts, { id, name: name.trim(), number: number.trim() }] });
    setName('');
    setNumber('');
  };

  return (
    <Screen title="Contacts" eyebrow="Settings" back subtitle="Operational phone contacts stored on this device.">
      <DemoBanner />
      <Callout title="Emergency calls">
        ANC UAV does not place emergency calls. Use your device’s native emergency-calling feature; saved contacts are for operational calls only.
      </Callout>

      {activeOperatorContacts.length > 0 ? (
        <View style={{ marginBottom: 12 }}>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800', marginBottom: 6 }}>
            ACTIVE OPERATOR CONTACTS ({activeProfile?.profile.reoc})
          </Text>
          {activeOperatorContacts.map((contact) => (
            <CallButton
              key={`reoc-${contact.id}`}
              contact={{
                id: contact.id,
                name: `${contact.nameOrRole}${contact.isReportingContact ? ' (Reporting)' : ''}`,
                number: contact.number,
              }}
            />
          ))}
        </View>
      ) : null}

      {ui.contacts.map((k) => (
        <CallButton
          key={k.id}
          contact={k}
          onRemove={() => setUi({ contacts: ui.contacts.filter((x) => x.id !== k.id) })}
        />
      ))}

      <Panel>
        <TextField label="Contact name" value={name} onChangeText={setName} placeholder="Air desk, base, observer" testID="contact-name" maxLength={60} />
        <TextField
          label="Phone number"
          value={number}
          onChangeText={setNumber}
          keyboardType="phone-pad"
          placeholder="Digits, spaces, optional +"
          testID="contact-number"
          maxLength={24}
          hint={
            emergencyNumber
              ? 'ANC UAV cannot dial 000. Use your device’s native emergency-calling feature.'
              : number.trim() && !numberValid
                ? 'Use 3 to 15 digits, spaces and an optional leading +.'
                : undefined
          }
        />
        <ActionButton icon="plus" label="Add contact" onPress={add} disabled={!canAdd} testID="add-contact" />
      </Panel>
    </Screen>
  );
}
