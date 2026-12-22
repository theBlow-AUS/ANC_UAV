import { Redirect, useLocalSearchParams } from 'expo-router';

/** Retired /airport-frequencies route: redirects to /comms while preserving any query parameters. */
export default function AirportFrequenciesRedirectScreen() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: '/comms', params }} />;
}
