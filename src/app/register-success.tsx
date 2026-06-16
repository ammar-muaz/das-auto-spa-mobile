import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useEffect } from 'react';
import { Animated, Text, View, Pressable, useColorScheme } from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { supabase } from '@/lib/supabase';

export default function RegisterSuccessScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { email, name } = useLocalSearchParams<{ email: string; name: string }>();

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;
  const scaleAnim = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 10 }),
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 80, friction: 10 }),
    ]).start();
  }, []);

  async function handleLogin() {
    await supabase.auth.signOut();
    router.replace('/(auth)/login');
  }

  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const iconBg   = isDark ? '#ffffff' : '#0A0A0A';
  const iconTick = isDark ? '#0A0A0A' : '#ffffff';
  const btnBg    = isDark ? '#ffffff' : '#0A0A0A';
  const btnText  = isDark ? '#0A0A0A' : '#ffffff';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
      <Animated.View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

        {/* Check icon */}
        <Animated.View style={{
          transform: [{ scale: scaleAnim }],
          width: 72, height: 72, borderRadius: 36,
          backgroundColor: iconBg,
          alignItems: 'center', justifyContent: 'center',
          marginBottom: 28,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.12,
          shadowRadius: 16,
          elevation: 8,
        }}>
          <Ionicons name="checkmark" size={34} color={iconTick} />
        </Animated.View>

        {/* Text */}
        <Text style={{ fontSize: 24, fontWeight: '800', color: inkColor, textAlign: 'center', letterSpacing: -0.4, marginBottom: 10 }}>
          Account Created{'\n'}Successfully
        </Text>
        <Text style={{ fontSize: 14, color: '#9ca3af', textAlign: 'center', lineHeight: 22, marginBottom: 6 }}>
          Welcome aboard{name ? `, ${name.split(' ')[0]}` : ''}!
        </Text>
        <Text style={{ fontSize: 14, color: '#9ca3af', textAlign: 'center', lineHeight: 22, marginBottom: 40 }}>
          A welcome email has been sent to{'\n'}
          <Text style={{ fontWeight: '600', color: inkColor }}>{email}</Text>
        </Text>

        {/* Button */}
        <View style={{ alignSelf: 'stretch', borderRadius: 16, overflow: 'hidden' }}>
          <Pressable
            onPress={handleLogin}
            android_ripple={{ color: isDark ? '#cccccc' : '#333333' }}
            style={{
              backgroundColor: btnBg,
              borderRadius: 16,
              paddingVertical: 17,
              alignItems: 'center',
            }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: btnText, letterSpacing: 0.3 }}>Login to Continue</Text>
          </Pressable>
        </View>

        {/* Divider + brand */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 32 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: isDark ? '#2b2b2b' : '#e5e7eb' }} />
          <Text style={{ fontSize: 11, color: '#9ca3af', letterSpacing: 0.5, textTransform: 'uppercase' }}>Das Auto Spa</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: isDark ? '#2b2b2b' : '#e5e7eb' }} />
        </View>

      </Animated.View>
    </SafeAreaView>
  );
}
