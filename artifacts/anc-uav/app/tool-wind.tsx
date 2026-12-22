import { Panel, Screen } from '@/components/FieldKit';
import { WindCheckTool } from '@/components/CalculationTools';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolWindScreen() {
  return (
    <Screen title="Wind check" eyebrow="Tools · Work out" back subtitle="Compare current wind against your aircraft’s entered limit.">
      <DemoBanner />
      <Panel>
        <WindCheckTool />
      </Panel>
    </Screen>
  );
}
