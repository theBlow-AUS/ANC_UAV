import { Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { DistanceConverter } from '@/components/CalculationTools';
import { CoordinateCalculator } from '@/components/CoordinateCalculator';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolDistanceBearingScreen() {
  return (
    <Screen title="Distance and bearing" eyebrow="Tools · Work out" back subtitle="Geodesic distance, true bearing, and km ↔ NM converter.">
      <DemoBanner />
      <SectionHeading title="Coordinate distance & bearing" detail="Manual points or one-time GPS / shared position for point A" />
      <Panel>
        <CoordinateCalculator />
      </Panel>
      <SectionHeading title="km ↔ NM converter" detail="1 nautical mile = 1.852 kilometres" />
      <Panel>
        <DistanceConverter />
      </Panel>
    </Screen>
  );
}
