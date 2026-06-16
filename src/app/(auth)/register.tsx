import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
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

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function RegisterScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    if (!fullName || !email || !phone || !password) {
      Alert.alert('Missing fields', 'Please fill in all fields.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak password', 'Password must be at least 6 characters.');
      return;
    }
    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, phone } },
    });

    if (error) {
      setLoading(false);
      Alert.alert('Registration failed', error.message);
      return;
    }

    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id,
        email,
        full_name: fullName,
        phone,
        role: 'customer',
      });
      if (profileError) {
        setLoading(false);
        Alert.alert('Registration failed', profileError.message);
        return;
      }
    }
    setLoading(false);
    router.replace({ pathname: '/register-success', params: { email, name: fullName } });

    fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, fullName }),
    }).catch(() => {});
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40, gap: 32 }}
          keyboardShouldPersistTaps="handled">

          <View className="items-center gap-2">
            <Image
                source={isDark
                  ? require('../../../assets/images/logo-dark.png')
                  : require('../../../assets/images/logo.png')}
                style={{ width: 120, height: 120 }}
                resizeMode="contain"
              />
            <Text className="text-2xl font-bold text-ink dark:text-ink-dk">Das Auto Spa</Text>
            <Text className="text-sm text-dim dark:text-dim-dk">Create your account</Text>
          </View>

          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-6 gap-4">
            <View className="gap-1">
              <Text className="text-xl font-bold text-ink dark:text-ink-dk">Get started</Text>
              <Text className="text-sm text-dim dark:text-dim-dk">Book premium car washes at your door</Text>
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-dim dark:text-dim-dk uppercase tracking-wide">Full Name</Text>
              <TextInput
                className="bg-canvas dark:bg-canvas-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk border border-edge dark:border-edge-dk"
                value={fullName}
                onChangeText={setFullName}
                placeholder="John Doe"
                placeholderTextColor="#717182"
                autoCapitalize="words"
              />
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
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-dim dark:text-dim-dk uppercase tracking-wide">Phone Number</Text>
              <TextInput
                className="bg-canvas dark:bg-canvas-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk border border-edge dark:border-edge-dk"
                value={phone}
                onChangeText={setPhone}
                placeholder="+60 12-345 6789"
                placeholderTextColor="#717182"
                keyboardType="phone-pad"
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
                  placeholder="At least 6 characters"
                  placeholderTextColor="#717182"
                  secureTextEntry={!showPassword}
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
              onPress={handleRegister}
              disabled={loading}>
              {loading
                ? <ActivityIndicator color="#ffffff" />
                : <Text className="text-canvas dark:text-canvas-dk text-base font-bold">Create Account</Text>}
            </Pressable>

            <View className="flex-row justify-center items-center">
              <Text className="text-sm text-dim dark:text-dim-dk">Already have an account? </Text>
              <Link href="/(auth)/login" asChild>
                <Pressable>
                  <Text className="text-sm font-semibold text-ink dark:text-ink-dk underline">Sign in</Text>
                </Pressable>
              </Link>
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
