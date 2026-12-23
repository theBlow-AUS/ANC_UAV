import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FirstUseIntro } from '@/components/FirstUseIntro';
import { useColors } from '@/hooks/useColors';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { AppDataProvider } from '../context/AppDataContext';
import { NavigationProvider } from '../context/NavigationContext';
import { OpenAipProvider } from '../context/OpenAipContext';

export const unstable_settings = { anchor: '(tabs)' };

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  const c = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, headerBackTitle: 'Back', contentStyle: { backgroundColor: c.background } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="library" />
      <Stack.Screen name="map" />
      <Stack.Screen name="traffic" />
      <Stack.Screen name="weather" />
      <Stack.Screen name="checklists" />
      <Stack.Screen name="accounts" />
      <Stack.Screen name="references" />
      <Stack.Screen name="add-assignment" />
      <Stack.Screen name="agency-frequencies" />
      <Stack.Screen name="airport-frequencies" />
      <Stack.Screen name="imported-document" />
      <Stack.Screen name="manual-analysis" />
      <Stack.Screen name="manual-search" />
      <Stack.Screen name="reoc-details" />
      <Stack.Screen name="import-manual" />
      <Stack.Screen name="setup-profile" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="quick-reference" />
      <Stack.Screen name="tool-notam" />
      <Stack.Screen name="tool-met" />
      <Stack.Screen name="tool-distance-bearing" />
      <Stack.Screen name="tool-wind" />
      <Stack.Screen name="tool-aerodrome" />
      <Stack.Screen name="settings-how-i-fly" />
      <Stack.Screen name="settings-profiles" />
      <Stack.Screen name="settings-contacts" />
      <Stack.Screen name="settings-display" />
      <Stack.Screen name="settings-data" />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <KeyboardProvider>
            <AppDataProvider>
              <OpenAipProvider>
                <NavigationProvider>
                  <RootLayoutNav />
                  <FirstUseIntro />
                </NavigationProvider>
              </OpenAipProvider>
            </AppDataProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
