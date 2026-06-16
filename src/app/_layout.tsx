import '@/global.css';
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { colorScheme } from 'nativewind';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/context/auth';
import { BookingDraftProvider } from '@/context/booking-draft';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

if (Platform.OS === 'android') {
  Notifications.setNotificationChannelAsync('default', {
    name: 'Default',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
  });
}

const ONBOARDING_KEY = '@das_auto_spa:onboarding_seen';
let welcomeShown = false;

function InitialLayout() {
  const { session, initialized, profile } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY).then(val => {
      setOnboardingSeen(val === 'true');
    });
  }, []);

  useEffect(() => {
    if (!initialized || onboardingSeen === null) return;
    const inAuthGroup    = segments[0] === '(auth)';
    const inProviderGroup = segments[0] === '(provider)';
    const inAppGroup     = segments[0] === '(app)';
    const inOnboarding   = segments[0] === 'onboarding';
    const inWelcome      = segments[0] === 'welcome';
    const inRegisterSuccess = segments[0] === 'register-success';

    if (!session) {
      if (inWelcome || inRegisterSuccess) return;
      if (!welcomeShown) {
        welcomeShown = true;
        router.replace('/welcome');
        return;
      }
      if (!inAuthGroup && !inOnboarding) {
        router.replace(onboardingSeen ? '/(auth)/login' : '/onboarding');
      }
      return;
    }

    if (!profile) return;

    const isProvider = profile.role === 'serviceProvider';
    if (inRegisterSuccess) return;

    if (inAuthGroup || inOnboarding) {
      router.replace(isProvider ? '/(provider)' : '/(app)');
      return;
    }

    if (isProvider && inAppGroup) {
      router.replace('/(provider)');
      return;
    }

    if (!isProvider && inProviderGroup) {
      router.replace('/(app)');
    }
  }, [session, initialized, profile, segments, onboardingSeen]);

  // Navigate to relevant section when user taps a push notification
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      if (!profile) return;
      if (profile.role === 'serviceProvider') {
        router.push('/(provider)/jobs');
      } else {
        router.push('/(app)/bookings');
      }
    });
    return () => sub.remove();
  }, [profile]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="welcome" options={{ animation: 'none', gestureEnabled: false }} />
      <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      <Stack.Screen name="register-success" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
      <Stack.Screen name="(provider)" />
      <Stack.Screen
        name="book"
        options={{ presentation: 'card', animation: 'slide_from_right' }}
      />
      <Stack.Screen
        name="booking"
        options={{ presentation: 'card', animation: 'slide_from_right' }}
      />
      <Stack.Screen
        name="job"
        options={{ presentation: 'card', animation: 'slide_from_right' }}
      />
      <Stack.Screen
        name="help"
        options={{ presentation: 'card', animation: 'slide_from_right' }}
      />
      <Stack.Screen
        name="notifications"
        options={{ presentation: 'card', animation: 'slide_from_right' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    AsyncStorage.getItem('colorScheme').then(stored => {
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        colorScheme.set(stored);
      } else {
        colorScheme.set('system');
      }
    });
  }, []);

  return (
    <AuthProvider>
      <BookingDraftProvider>
        <AnimatedSplashOverlay />
        <InitialLayout />
      </BookingDraftProvider>
    </AuthProvider>
  );
}
