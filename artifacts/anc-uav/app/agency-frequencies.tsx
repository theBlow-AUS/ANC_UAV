import { AgencyFrequenciesManager } from '@/components/AgencyFrequenciesManager';
import { Callout, Screen } from '@/components/FieldKit';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

export default function AgencyFrequenciesScreen() {
  const { doc } = useProfiles();
  const activeOperator = doc ? findVersion(doc, doc.activeVersionId)?.profile.reoc ?? null : null;

  return (
    <Screen
      eyebrow="Standing frequencies"
      title="Agency frequencies"
      subtitle="Add, edit, duplicate, reorder, or delete your operator’s standing channels."
      back
    >
      <Callout title="Stored on device — never called verified">
        Frequencies are stored exactly as typed and never inferred from GPS. An assigned frequency for a job always appears above standing agency frequencies.
      </Callout>
      <AgencyFrequenciesManager activeOperator={activeOperator} />
    </Screen>
  );
}
