import { Redirect, useLocalSearchParams } from 'expo-router';

/** Retired /map tab route: redirects to /navigate while preserving any query parameters. */
export default function MapRedirectScreen() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: '/navigate', params }} />;
}
