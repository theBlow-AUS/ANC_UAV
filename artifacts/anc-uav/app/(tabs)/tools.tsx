import { router } from 'expo-router';
import { Screen, SectionHeading } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { ListRow } from '@/components/ListRow';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolsScreen() {
  return (
    <Screen title="Tools" eyebrow="On-device utilities" subtitle="Each tool opens full screen. Entries stay during this session.">
      <DemoBanner />
      <CautionBar
        testID="tools-caution"
        summary="On-device reading aids and calculators only — missing data does not mean clear."
        detail="These tools run locally. They do not verify source currency, operational approvals, or flight safety. NOTAM and MET text stays in temporary app memory only, never saved or uploaded."
      />

      <SectionHeading title="Read" />
      <ListRow
        title="NOTAM in plain English"
        value="One notice at a time · temporary memory only"
        icon="file-text"
        testID="tools-row-notam"
        onPress={() => router.push('/tool-notam')}
      />
      <ListRow
        title="MET in plain English"
        value="METAR/SPECI, TAF and briefings · temporary memory only"
        icon="cloud"
        testID="tools-row-met"
        onPress={() => router.push('/tool-met')}
      />

      <SectionHeading title="Work out" />
      <ListRow
        title="Distance and bearing"
        value="Coordinate distance, bearing, and km ↔ NM converter"
        icon="compass"
        testID="tools-row-distance-bearing"
        onPress={() => router.push('/tool-distance-bearing')}
      />
      <ListRow
        title="Aerodrome distance"
        value="Compare entered distance against 5.5 km / 3 NM reference"
        icon="navigation"
        testID="tools-row-aerodrome"
        onPress={() => router.push('/tool-aerodrome')}
      />
      <ListRow
        title="Wind check"
        value="Compare current wind against your aircraft’s entered limit"
        icon="wind"
        testID="tools-row-wind"
        onPress={() => router.push('/tool-wind')}
      />

      <SectionHeading title="Reference" />
      <ListRow
        title="Quick reference"
        value="General navigation and weather shorthand"
        icon="book-open"
        testID="tools-row-quick-reference"
        onPress={() => router.push('/quick-reference')}
      />
      <ListRow
        title="Checklists"
        value="Reference pre-flight and incident checklists"
        icon="check-square"
        testID="tools-row-checklists"
        onPress={() => router.push('/checklists')}
      />
      <ListRow
        title="Documents and manuals"
        value="Imported packs, manuals, and local PDF/DOCX library"
        icon="folder"
        testID="tools-row-documents"
        onPress={() => router.push('/library')}
      />
    </Screen>
  );
}
