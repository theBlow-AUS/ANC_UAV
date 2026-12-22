import { router } from 'expo-router';
import { ActionButton, Body, Callout, Screen } from '@/components/FieldKit';
import { Accordion } from '@/components/Accordion';
import { PriorityRail } from '@/components/PriorityRail';
import { DemoBanner } from '@/components/SourceChooser';
import { GENERAL_REFERENCE_SECTIONS } from '@/data/general-reference';

export default function NavigateScreen() {
  return (
    <Screen eyebrow="Position and reference" title="Navigate">
      <DemoBanner />
      <PriorityRail current="navigate" />
      <ActionButton icon="map" label="Open map measurements" onPress={() => router.navigate('/map')} />
      <ActionButton secondary icon="tool" label="Open converters and tools" onPress={() => router.navigate('/tools')} />
      <Callout title="Reference only">General navigation legend and weather shorthand, not a live airspace dataset. Confirm against current charts, NOTAMs and approved procedures.</Callout>
      {GENERAL_REFERENCE_SECTIONS.map(sec => <Accordion key={sec.heading} title={sec.heading}
        summary={sec.subtitle} icon={sec.heading === 'Navigation reference' ? 'compass' : 'cloud'}>
        {sec.entries.map(([k, val]) => <Body key={k}>{`${k}: ${val}`}</Body>)}
      </Accordion>)}
      <ActionButton secondary icon="book-open" label="General quick reference" onPress={() => router.push('/quick-reference')} />
    </Screen>
  );
}
