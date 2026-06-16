import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { colorScheme as nwColorScheme } from 'nativewind';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { ScreenScrollView } from '@/components/screen-scroll-view';
import { useAuth } from '@/context/auth';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { getRemindersEnabled, setRemindersEnabled } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';

type AppScheme = 'light' | 'dark' | 'system';

const APPEARANCE_TABS: { key: AppScheme; icon: string }[] = [
  { key: 'system', icon: 'phone-portrait-outline' },
  { key: 'light',  icon: 'sunny-outline'           },
  { key: 'dark',   icon: 'moon-outline'            },
];

export default function ProviderProfileScreen() {
  const { profile, signOut, refreshProfile } = useAuth();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const unreadCount = useUnreadNotifications();

  const inputStyle = {
    backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: inkColor,
  } as const;

  // Personal info
  const [showPersonalInfo, setShowPersonalInfo] = useState(false);
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone]       = useState(profile?.phone ?? '');
  const [saving, setSaving]     = useState(false);

  // Security
  const [showChangePw, setShowChangePw]   = useState(false);
  const [currentPw, setCurrentPw]         = useState('');
  const [newPw, setNewPw]                 = useState('');
  const [confirmPw, setConfirmPw]         = useState('');
  const [showCurrent, setShowCurrent]     = useState(false);
  const [showNew, setShowNew]             = useState(false);
  const [showConfirm, setShowConfirm]     = useState(false);
  const [pwError, setPwError]             = useState('');
  const [changingPw, setChangingPw]       = useState(false);

  // Appearance
  const [appScheme, setAppScheme]             = useState<AppScheme>('system');
  const [appearanceTabWidth, setAppearanceTabWidth] = useState(0);
  const appearanceSlideAnim = useRef(new Animated.Value(0)).current;

  // Notifications & reminders
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [remindersOn, setRemindersOn]                   = useState(true);

  // About
  const [showAbout, setShowAbout] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('colorScheme').then(v => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppScheme(v as AppScheme);
    });
    getRemindersEnabled().then(setRemindersOn);
  }, []);

  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem('colorScheme').then(v => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppScheme(v as AppScheme);
    });
  }, []));

  useEffect(() => {
    if (appearanceTabWidth === 0) return;
    const N = APPEARANCE_TABS.length;
    const tabW = (appearanceTabWidth - 8 - 3 * (N - 1)) / N;
    const idx = APPEARANCE_TABS.findIndex(t => t.key === appScheme);
    Animated.spring(appearanceSlideAnim, { toValue: idx * (tabW + 3), useNativeDriver: true, tension: 120, friction: 14 }).start();
  }, [appScheme, appearanceTabWidth]);

  async function handleSave() {
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone })
      .eq('id', profile?.id ?? '');
    setSaving(false);
    if (error) {
      Alert.alert('Error', 'Could not save changes.');
    } else {
      await refreshProfile();
      setShowPersonalInfo(false);
    }
  }

  async function handleChangePassword() {
    setPwError('');
    if (!currentPw) { setPwError('Current password is required.'); return; }
    if (newPw.length < 6) { setPwError('New password must be at least 6 characters.'); return; }
    if (newPw !== confirmPw) { setPwError('Passwords do not match.'); return; }

    setChangingPw(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) { setChangingPw(false); return; }

    const { error: reauthErr } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPw });
    if (reauthErr) { setPwError('Current password is incorrect.'); setChangingPw(false); return; }

    const { error } = await supabase.auth.updateUser({ password: newPw });
    setChangingPw(false);
    if (error) { setPwError(error.message); return; }

    setCurrentPw(''); setNewPw(''); setConfirmPw(''); setShowChangePw(false);
    Alert.alert('Password Updated', 'Your password has been changed successfully.');
  }

  async function handleSignOut() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: async () => { await signOut(); router.replace('/(auth)/login'); } },
    ]);
  }

  async function applyScheme(scheme: AppScheme) {
    setAppScheme(scheme);
    await AsyncStorage.setItem('colorScheme', scheme);
    nwColorScheme.set(scheme);
  }

  async function handleToggleNotifications(value: boolean) {
    setNotificationsEnabled(value);
  }

  async function handleToggleReminders(value: boolean) {
    setRemindersOn(value);
    await setRemindersEnabled(value);
  }

  const initials = profile?.fullName
    ?.split(' ')
    .filter(n => /^[a-zA-Z]/.test(n))
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? '?';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      <ScreenScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 20 }}
        showsVerticalScrollIndicator={false}>

        <Text className="text-[26px] font-black text-ink dark:text-ink-dk">Profile</Text>

        {/* Avatar */}
        <View className="items-center gap-1.5 py-2">
          <View className="w-20 h-20 rounded-full bg-ink dark:bg-ink-dk items-center justify-center">
            <Text className="text-canvas dark:text-canvas-dk text-[28px] font-bold">{initials}</Text>
          </View>
          <Text className="text-[22px] font-bold text-ink dark:text-ink-dk">{profile?.fullName}</Text>
          <Text className="text-sm text-dim dark:text-dim-dk">{profile?.email}</Text>
          <View className="bg-muted dark:bg-muted-dk px-3 py-1 rounded-full mt-1">
            <Text className="text-xs font-bold text-ink dark:text-ink-dk">Service Provider</Text>
          </View>
        </View>

        {/* Personal Info + Security */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <Pressable
            className="flex-row items-center px-4 py-3.5 active:opacity-75"
            onPress={() => { setFullName(profile?.fullName ?? ''); setPhone(profile?.phone ?? ''); setShowPersonalInfo(true); }}>
            <Ionicons name="person-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Personal Information</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">{profile?.fullName ?? '—'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={dimColor} />
          </Pressable>
          <View className="h-px bg-muted dark:bg-muted-dk mx-4" />
          <Pressable className="flex-row items-center px-4 py-3.5 active:opacity-75"
            onPress={() => { setPwError(''); setCurrentPw(''); setNewPw(''); setConfirmPw(''); setShowChangePw(true); }}>
            <Ionicons name="lock-closed-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Security</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">Change your password</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={dimColor} />
          </Pressable>
        </View>

        {/* View Notifications */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <Pressable className="flex-row items-center px-4 py-3.5 active:opacity-75" onPress={() => router.push('/notifications')}>
            <Ionicons name="notifications-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">View Notifications</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</Text>
            </View>
            {unreadCount > 0 && (
              <View style={{ backgroundColor: '#DC2626', borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, marginRight: 8 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#fff' }}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
            <Ionicons name="chevron-forward" size={16} color={dimColor} />
          </Pressable>
        </View>

        {/* Appearance + Notification controls */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <View className="flex-row items-center px-4 py-3.5">
            <Ionicons name={appScheme === 'dark' ? 'moon-outline' : 'sunny-outline'} size={20} color={dimColor} style={{ marginRight: 12 }} />
            <Text className="text-base font-semibold text-ink dark:text-ink-dk flex-1">Appearance</Text>
            <View
              onLayout={e => setAppearanceTabWidth(e.nativeEvent.layout.width)}
              style={{ flexDirection: 'row', backgroundColor: isDark ? '#2b2b2b' : '#ebebeb', borderRadius: 10, padding: 4, gap: 3, width: 120 }}>
              {appearanceTabWidth > 0 && (
                <Animated.View style={{
                  position: 'absolute', top: 4, bottom: 4, left: 4,
                  width: (appearanceTabWidth - 8 - 3 * 2) / 3,
                  borderRadius: 7,
                  backgroundColor: isDark ? '#e2e2e2' : '#fff',
                  shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 2, elevation: 2,
                  transform: [{ translateX: appearanceSlideAnim }],
                }} />
              )}
              {APPEARANCE_TABS.map(({ key, icon }) => (
                <Pressable key={key} onPress={() => applyScheme(key)} style={{ flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 7 }}>
                  <Ionicons name={icon as any} size={15} color={appScheme === key ? (isDark ? '#111827' : inkColor) : dimColor} />
                </Pressable>
              ))}
            </View>
          </View>

          <View className="h-px bg-muted dark:bg-muted-dk mx-4" />

          <View className="flex-row items-center px-4 py-3.5">
            <Ionicons name="notifications-circle-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Notifications</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">{notificationsEnabled ? 'Push notifications on' : 'Push notifications off'}</Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: isDark ? '#3a3a3a' : '#d1d5db', true: '#16A34A' }}
              thumbColor="#fff"
              ios_backgroundColor={isDark ? '#3a3a3a' : '#d1d5db'}
            />
          </View>

          <View className="h-px bg-muted dark:bg-muted-dk mx-4" />

          <View className="flex-row items-center px-4 py-3.5">
            <Ionicons name="alarm-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Reminders</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">
                {remindersOn ? 'Job reminders enabled' : 'Job reminders disabled'}
              </Text>
            </View>
            <Switch
              value={remindersOn}
              onValueChange={handleToggleReminders}
              trackColor={{ false: isDark ? '#3a3a3a' : '#d1d5db', true: '#16A34A' }}
              thumbColor="#fff"
              ios_backgroundColor={isDark ? '#3a3a3a' : '#d1d5db'}
            />
          </View>
        </View>

        {/* Help & Guide + About */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <Pressable className="flex-row items-center px-4 py-3.5 active:opacity-75" onPress={() => router.push('/help')}>
            <Ionicons name="help-circle-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Help & Guide</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">Learn how to use the app</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={dimColor} />
          </Pressable>

          <View className="h-px bg-muted dark:bg-muted-dk mx-4" />

          <Pressable className="flex-row items-center px-4 py-3.5 active:opacity-75" onPress={() => setShowAbout(v => !v)}>
            <Ionicons name="information-circle-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">About</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">Das Auto Spa</Text>
            </View>
            <Ionicons name={showAbout ? 'chevron-down' : 'chevron-forward'} size={16} color={dimColor} />
          </Pressable>

          {showAbout && (
            <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12, borderTopWidth: 1, borderTopColor: isDark ? '#2b2b2b' : '#f0f0f0', paddingTop: 14 }}>
              <Text className="text-xs text-dim dark:text-dim-dk leading-5">
                Premium door-to-door car wash and detailing services. Making luxury convenient for every car owner.
              </Text>
              <View style={{ gap: 10 }}>
                {[
                  { icon: 'mail-outline', text: 'support@dasautospa.com' },
                  { icon: 'call-outline', text: '011-222 3333' },
                  { icon: 'time-outline', text: 'Mon–Sun: 8AM–8PM' },
                ].map(item => (
                  <View key={item.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name={item.icon as any} size={14} color={dimColor} />
                    <Text style={{ fontSize: 12, color: dimColor }}>{item.text}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: 11, color: isDark ? '#555' : '#bbb', textAlign: 'center' }}>Version 1.0.0</Text>
            </View>
          )}
        </View>

        <Pressable className="bg-danger-bg rounded-2xl py-4 items-center active:opacity-75" onPress={handleSignOut}>
          <Text className="text-danger text-base font-bold">Sign Out</Text>
        </Pressable>

        <View style={{ height: 32 }} />
      </ScreenScrollView>

      {/* ── Personal Info Modal ── */}
      <Modal visible={showPersonalInfo} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior="height" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 16, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Personal Information</Text>
              <Pressable onPress={() => setShowPersonalInfo(false)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Full Name</Text>
                <TextInput style={inputStyle} value={fullName} onChangeText={setFullName} autoCapitalize="words" placeholder="Enter your name" placeholderTextColor={dimColor} />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Email</Text>
                <View style={[inputStyle, { justifyContent: 'center' }]}>
                  <Text style={{ fontSize: 15, color: dimColor }}>{profile?.email ?? '—'}</Text>
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Phone</Text>
                <TextInput style={inputStyle} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+60 1X-XXXX XXXX" placeholderTextColor={dimColor} />
              </View>
              <Pressable onPress={handleSave} disabled={saving} style={{ paddingVertical: 14, borderRadius: 16, alignItems: 'center', backgroundColor: inkColor, marginTop: 4 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#111827' : '#fff' }}>
                  {saving ? 'Saving…' : 'Save Changes'}
                </Text>
              </Pressable>
              <View style={{ height: 16 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Change Password Modal ── */}
      <Modal visible={showChangePw} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior="height" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 16, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Change Password</Text>
              <Pressable onPress={() => setShowChangePw(false)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
              {([
                { label: 'Current Password', value: currentPw, set: setCurrentPw, show: showCurrent, toggle: () => setShowCurrent(v => !v) },
                { label: 'New Password',     value: newPw,     set: setNewPw,     show: showNew,     toggle: () => setShowNew(v => !v)     },
                { label: 'Confirm New Password', value: confirmPw, set: setConfirmPw, show: showConfirm, toggle: () => setShowConfirm(v => !v) },
              ]).map(field => (
                <View key={field.label} style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>{field.label}</Text>
                  <View style={{ position: 'relative' }}>
                    <TextInput
                      style={[inputStyle, { paddingRight: 44 }]}
                      value={field.value}
                      onChangeText={text => { field.set(text); if (pwError) setPwError(''); }}
                      secureTextEntry={!field.show}
                      autoCapitalize="none"
                      placeholder="••••••••"
                      placeholderTextColor={dimColor}
                    />
                    <Pressable onPress={field.toggle} style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}>
                      <Ionicons name={field.show ? 'eye-off-outline' : 'eye-outline'} size={18} color={dimColor} />
                    </Pressable>
                  </View>
                </View>
              ))}

              {pwError ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: isDark ? '#2a1a1a' : '#fff5f5', padding: 12, borderRadius: 10 }}>
                  <Ionicons name="alert-circle-outline" size={16} color="#ef4444" />
                  <Text style={{ fontSize: 13, color: '#ef4444', flex: 1 }}>{pwError}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={handleChangePassword}
                disabled={changingPw}
                style={{ paddingVertical: 14, borderRadius: 16, alignItems: 'center', backgroundColor: inkColor, marginTop: 4 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#111827' : '#fff' }}>
                  {changingPw ? 'Updating…' : 'Update Password'}
                </Text>
              </Pressable>
              <View style={{ height: 16 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
}
