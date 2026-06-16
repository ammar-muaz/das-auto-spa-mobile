import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const isDark = useColorScheme() === 'dark';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email || !password) {
      Alert.alert('Missing fields', 'Please enter your email and password.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) Alert.alert('Login failed', error.message);
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40, gap: 32 }}
          keyboardShouldPersistTaps="handled">

          {/* Brand */}
          <View className="items-center gap-2">
            <Image
                source={isDark
                  ? require('../../../assets/images/logo-dark.png')
                  : require('../../../assets/images/logo.png')}
                style={{ width: 120, height: 120 }}
                resizeMode="contain"
              />
            <Text className="text-2xl font-bold text-ink dark:text-ink-dk">Das Auto Spa</Text>
            <Text className="text-sm text-dim dark:text-dim-dk">Premium Mobile Car Wash</Text>
          </View>

          {/* Form card */}
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-6 gap-4">
            <View className="gap-1">
              <Text className="text-xl font-bold text-ink dark:text-ink-dk">Welcome back</Text>
              <Text className="text-sm text-dim dark:text-dim-dk">Sign in to your account</Text>
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-dim dark:text-dim-dk uppercase tracking-wide">Email</Text>
              <TextInput
                className="bg-canvas dark:bg-canvas-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk border border-edge dark:border-edge-dk"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#717182"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-dim dark:text-dim-dk uppercase tracking-wide">Password</Text>
              <View style={{ position: 'relative' }}>
                <TextInput
                  className="bg-canvas dark:bg-canvas-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk border border-edge dark:border-edge-dk"
                  style={{ paddingRight: 44 }}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor="#717182"
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                />
                <Pressable
                  onPress={() => setShowPassword(v => !v)}
                  style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color="#717182" />
                </Pressable>
              </View>
            </View>

            <Pressable
              className="bg-ink dark:bg-ink-dk rounded-xl py-4 items-center mt-1 active:opacity-75"
              onPress={handleLogin}
              disabled={loading}>
              {loading
                ? <ActivityIndicator color="#ffffff" />
                : <Text className="text-canvas dark:text-canvas-dk text-base font-bold">Sign In</Text>}
            </Pressable>

            <View className="flex-row justify-center items-center">
              <Text className="text-sm text-dim dark:text-dim-dk">Don't have an account? </Text>
              <Link href="/(auth)/register" asChild>
                <Pressable>
                  <Text className="text-sm font-semibold text-ink dark:text-ink-dk underline">Create one</Text>
                </Pressable>
              </Link>
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
