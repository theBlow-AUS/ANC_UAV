import { Screen } from '@/components/FieldKit';
import { DemoBanner } from '@/components/SourceChooser';
import { UavWeather } from '@/components/UavWeather';

export default function WeatherScreen() {
  return (
    <Screen title="Weather" eyebrow="Local UAV forecast" back subtitle="Model forecast, consent, terms, and saved storage.">
      <DemoBanner />
      <UavWeather />
    </Screen>
  );
}
