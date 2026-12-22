import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Grid, Panel, Screen, Seg, TextField } from '@/components/FieldKit';
import { Accordion } from '@/components/Accordion';
import { ProfileManager } from '@/components/ProfileManager';
import { CallButton } from '@/components/CallButton';
import { PriorityRail } from '@/components/PriorityRail';
import { SourceChooser } from '@/components/SourceChooser';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { cleanDialString, isEmergencyDialString, setUi } from '@/lib/ui-store';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { findLinkedReocRecord } from '@/lib/reoc-records';
import { useReocRecords } from '@/lib/reoc-store';

export default function SettingsScreen() {
  const c = useColors();
  const ui = useUi();
  const { createProfile } = useLocalSearchParams<{ createProfile?: string }>();
  const startNewProfile = createProfile === '1';
  const { activePack, packs, localDocuments, incidentFrequencies, storageError } = useAppData();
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
    setName(''); setNumber('');
  };

  const contacts = (
    <View>
      <Accordion title="Contacts" icon="phone" testID="acc-contacts" defaultOpen summary={`${activeOperatorContacts.length + ui.contacts.length} operational contacts · saved on this device`}>
      {activeOperatorContacts.length > 0 ? (
        <View style={{ marginBottom: 8 }}>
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
        <CallButton key={k.id} contact={k}
          onRemove={() => setUi({ contacts: ui.contacts.filter((x) => x.id !== k.id) })} />
      ))}
      <Panel>
        <TextField label="Contact name" value={name} onChangeText={setName} placeholder="Air desk, base, observer" testID="contact-name" maxLength={60} />
        <TextField label="Phone number" value={number} onChangeText={setNumber} keyboardType="phone-pad" placeholder="Digits, spaces, optional +" testID="contact-number" maxLength={24}
          hint={emergencyNumber ? 'ANC UAV cannot dial 000. Use your device’s native emergency-calling feature.' : number.trim() && !numberValid ? 'Use 3 to 15 digits, spaces and an optional leading +.' : undefined} />
        <ActionButton icon="plus" label="Add contact" onPress={add} disabled={!canAdd} testID="add-contact" />
      </Panel>
      </Accordion>
      <Accordion title="Profiles & operating source" icon="user" testID="acc-profiles" defaultOpen={startNewProfile} summary="Choose Recreational, Demo ReOC, or your own ReOC profile.">
        <SourceChooser showDemoVisibilityToggle />
        <ProfileManager startNewTrigger={startNewProfile} />
      </Accordion>
    </View>
  );

  const prefs = (
    <View>
      <Accordion title="Display" icon="sun" testID="acc-display" defaultOpen summary={`Mode ${ui.theme} · text ${ui.text === 1 ? 'normal' : ui.text === 1.15 ? 'large' : 'XL'} · ${ui.unit === 'nm' ? 'NM' : 'km'} · ${ui.crew === 'solo' ? 'solo' : 'multi-crew'}`}>
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700', marginBottom: 8 }}>Day is for glare. Night is for the dark. Auto follows the device.</Text>
      <Seg label="Mode" value={ui.theme} onChange={(v) => setUi({ theme: v })} options={[['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']]} />
      <Seg label="Text size" value={ui.text} onChange={(v) => setUi({ text: v })} options={[[1, 'Normal'], [1.15, 'Large'], [1.3, 'XL']]} />
      <Seg label="Default distance unit" value={ui.unit} onChange={(v) => setUi({ unit: v })} options={[['km', 'km'], ['nm', 'NM']]} />
      <Seg label="Crew priority order" value={ui.crew} onChange={(v) => setUi({ crew: v })} options={[['solo', 'Solo'], ['multi', 'Multi-crew']]} />
      {!ui.hydrated ? <Text style={{ color: c.mutedForeground, fontWeight: '700', marginBottom: 8 }}>Loading saved preferences…</Text> : null}
      </Accordion>
      <Accordion title="Content & privacy" icon="shield" testID="acc-content" summary={<Badge tone="warning">{`${activePack.name} · ${activePack.isBuiltIn ? 'REVIEW REQUIRED' : 'UNVERIFIED'}`}</Badge>}>
      <Panel>
        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(24), textTransform: 'uppercase' }}>{activePack.name}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>{activePack.issuer} · {activePack.jurisdiction.region} · {activePack.version}</Text>
        <Badge tone="warning">{activePack.isBuiltIn ? 'REVIEW REQUIRED' : 'UNVERIFIED'}</Badge>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '600' }}>
          {packs.length} pack{packs.length === 1 ? '' : 's'} · {localDocuments.length} local document{localDocuments.length === 1 ? '' : 's'} · {incidentFrequencies.length} recorded assignment{incidentFrequencies.length === 1 ? '' : 's'}
        </Text>
        <ActionButton icon="layers" label="Packs and library" onPress={() => router.push('/library')} testID="open-library" />
        <ActionButton secondary icon="book-open" label="Quick reference" onPress={() => router.push('/quick-reference')} />
        <ActionButton secondary icon="check-square" label="Checklists" onPress={() => router.push('/checklists')} />
        <ActionButton secondary icon="shield" label="Privacy" onPress={() => router.push('/privacy')} />
      </Panel>
      <Callout title="Data coverage">No verified aerodrome or airspace dataset is installed. Distances come from GPS or entered coordinates.</Callout>
      </Accordion>
    </View>
  );

  return (
    <Screen eyebrow="Display, contacts, content" title="Settings">
      <PriorityRail current="admin" />
      {ui.storageError ? <Callout title="Preferences storage" tone="danger">{ui.storageError}</Callout> : null}
      {storageError ? <Callout title="App data storage" tone="danger">{storageError}</Callout> : null}
      <Callout title="Emergency calls">
        ANC UAV does not place emergency calls. Use your device’s native emergency-calling feature; saved contacts are for operational calls only.
      </Callout>
      <Grid cols={ui.wide ? 2 : 1} gap={20}>{[contacts, prefs]}</Grid>
    </Screen>
  );
}
