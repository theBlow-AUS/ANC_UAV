import { Screen } from '@/components/FieldKit';
import { NotamExplainer } from '@/components/NotamExplainer';
import { DemoBanner } from '@/components/SourceChooser';

export default function ToolNotamScreen() {
  return (
    <Screen title="NOTAM in plain English" eyebrow="Tools · Read" back subtitle="Parsed locally in temporary app memory.">
      <DemoBanner />
      <NotamExplainer embedded />
    </Screen>
  );
}
