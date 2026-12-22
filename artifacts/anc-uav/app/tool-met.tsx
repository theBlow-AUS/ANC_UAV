import { Screen } from '@/components/FieldKit';
import { MetBriefingExplainer } from '@/components/MetBriefingExplainer';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolMetScreen() {
  return (
    <Screen title="MET in plain English" eyebrow="Tools · Read" back subtitle="METAR/SPECI, TAF and briefings in temporary app memory.">
      <DemoBanner />
      <MetBriefingExplainer embedded />
    </Screen>
  );
}
