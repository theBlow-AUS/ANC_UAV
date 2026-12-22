import { Panel, Screen } from '@/components/FieldKit';
import { AerodromeDistanceComparison } from '@/components/CalculationTools';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolAerodromeScreen() {
  return (
    <Screen title="Aerodrome distance" eyebrow="Tools · Work out" back subtitle="General 5.5 km / 3 NM distance comparison.">
      <DemoBanner />
      <Panel>
        <AerodromeDistanceComparison />
      </Panel>
    </Screen>
  );
}
