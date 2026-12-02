import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { KeyboardProvider, KeyboardToolbar } from 'react-native-keyboard-controller';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from '@/src/lib/auth';
import {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import {
  CormorantGaramond_400Regular,
  CormorantGaramond_500Medium,
  CormorantGaramond_600SemiBold,
} from '@expo-google-fonts/cormorant-garamond';
import {
  Heebo_300Light,
  Heebo_400Regular,
  Heebo_500Medium,
  Heebo_600SemiBold,
} from '@expo-google-fonts/heebo';
import {
  FrankRuhlLibre_400Regular,
  FrankRuhlLibre_500Medium,
} from '@expo-google-fonts/frank-ruhl-libre';
import { LocaleContext, translations } from '@/src/i18n';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_300Light,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    CormorantGaramond_400Regular,
    CormorantGaramond_500Medium,
    CormorantGaramond_600SemiBold,
    Heebo_300Light,
    Heebo_400Regular,
    Heebo_500Medium,
    Heebo_600SemiBold,
    FrankRuhlLibre_400Regular,
    FrankRuhlLibre_500Medium,
  });

  return (
    // Gesture root is needed for swipe actions (Manage → swipe a class to delete)
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <AuthProvider>
          <LocaleContext.Provider value={{ t: translations }}>
            <RootLayoutInner fontsLoaded={fontsLoaded} />
          </LocaleContext.Provider>
        </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutInner({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { session, loading: authLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (fontsLoaded && !authLoading) SplashScreen.hideAsync();
  }, [fontsLoaded, authLoading]);

  // Signed out (e.g. Sign Out, expired session) anywhere outside the auth screens → login
  const inAuth = segments[0] === '(auth)';
  useEffect(() => {
    if (authLoading || session || inAuth) return;
    router.replace('/(auth)/login' as any);
  }, [authLoading, session, inAuth, router]);

  if (!fontsLoaded || authLoading) return null;

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      {/* Bar above the keyboard on every screen: Done closes it, arrows move between fields */}
      <KeyboardToolbar />
    </>
  );
}
