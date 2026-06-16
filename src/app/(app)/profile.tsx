import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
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
import { colorScheme as nwColorScheme } from 'nativewind';

import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { ScreenScrollView } from '@/components/screen-scroll-view';
import { useAuth } from '@/context/auth';
import { getRemindersEnabled, setRemindersEnabled } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';

const CAR_TYPES = ['Sedan', 'SUV', 'Hatchback', 'MPV', 'Pickup', 'Coupe'];

const APPEARANCE_TABS: { key: 'light' | 'dark' | 'system'; icon: string }[] = [
  { key: 'system', icon: 'phone-portrait-outline' },
  { key: 'light',  icon: 'sunny-outline'           },
  { key: 'dark',   icon: 'moon-outline'            },
];

const KLANG_ZONES = [
  { zone: 'Zone A', fee: 5, distanceRange: '0–10 km', areas: ['Cheras', 'Bandar Tun Razak', 'Ampang'] },
  { zone: 'Zone B', fee: 10, distanceRange: '10–20 km', areas: ['Kajang', 'Balakong', 'Seri Kembangan', 'KL City Centre', 'Setapak'] },
  { zone: 'Zone C', fee: 15, distanceRange: '20–30 km', areas: ['Petaling Jaya', 'Puchong', 'Subang Jaya', 'Damansara', 'Batu Caves', 'Gombak', 'Putrajaya', 'Wangsa Maju', 'Kepong'] },
  { zone: 'Zone D', fee: 20, distanceRange: '> 30 km', areas: ['Bandar Baru Bangi', 'Shah Alam', 'Klang', 'Cyberjaya', 'Kota Damansara', 'Semenyih', 'Selayang', 'Dengkil'] },
];

interface SavedCar {
  id: string;
  car_brand: string;
  car_model: string;
  car_type: string;
  plate_number: string;
  car_color: string;
}

interface SavedAddress {
  id: string;
  label: string;
  detailed_address: string;
  selected_area: string;
  postcode?: string;
}

type AppScheme = 'light' | 'dark' | 'system';

export default function ProfileScreen() {
  const { profile, signOut, refreshProfile } = useAuth();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  // Personal info modal
  const [showPersonalInfo, setShowPersonalInfo] = useState(false);
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [saving, setSaving] = useState(false);

  // Saved cars
  const [savedCars, setSavedCars] = useState<SavedCar[]>([]);
  const [showAddCar, setShowAddCar] = useState(false);
  const [newBrand, setNewBrand] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newType, setNewType] = useState('');
  const [newPlate, setNewPlate] = useState('');
  const [newColor, setNewColor] = useState('');
  const [addingCar, setAddingCar] = useState(false);

  // Saved addresses
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [newDetailed, setNewDetailed] = useState('');
  const [newPostcode, setNewPostcode] = useState('');
  const [newArea, setNewArea] = useState('');
  const [expandedZone, setExpandedZone] = useState<string | null>(null);
  const [addingAddr, setAddingAddr] = useState(false);

  // Security / Preferences modals
  const [showChangePw, setShowChangePw] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showBookingInfo, setShowBookingInfo] = useState(false);
  const [returnToBookingInfo, setReturnToBookingInfo] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [showAbout, setShowAbout] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwError, setPwError] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  // Preferences
  const [appScheme, setAppScheme] = useState<AppScheme>('system');
  const [remindersOn, setRemindersOn] = useState(true);
  const appearanceSlideAnim = useRef(new Animated.Value(0)).current;
  const [appearanceTabWidth, setAppearanceTabWidth] = useState(0);

  useEffect(() => {
    if (!profile?.id) return;
    supabase.from('saved_cars').select('*').eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setSavedCars(data as SavedCar[]); });
    supabase.from('saved_addresses').select('*').eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setSavedAddresses(data as SavedAddress[]); });

    // Load stored preferences
    AsyncStorage.getItem('colorScheme').then(v => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppScheme(v as AppScheme);
    });
    getRemindersEnabled().then(setRemindersOn);
    AsyncStorage.getItem('notificationsEnabled').then(v => { if (v === 'false') setNotificationsEnabled(false); });
  }, [profile?.id]);

  // Re-sync appearance whenever this screen comes into focus (e.g. changed from home hamburger)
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
    Animated.spring(appearanceSlideAnim, {
      toValue: idx * (tabW + 3),
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  }, [appScheme, appearanceTabWidth]);

  async function handleSave() {
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone, address })
      .eq('id', profile?.id ?? '');
    setSaving(false);
    if (error) {
      Alert.alert('Error', 'Could not save changes.');
    } else {
      await refreshProfile();
      setShowPersonalInfo(false);
    }
  }

  async function handleSignOut() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: async () => { await signOut(); router.replace('/(auth)/login'); } },
    ]);
  }

  // Cars
  const carValid = newBrand && newModel && newType && newPlate && newColor;
  function resetCarForm() { setNewBrand(''); setNewModel(''); setNewType(''); setNewPlate(''); setNewColor(''); }
  async function handleAddCar() {
    if (!profile?.id || !carValid) return;
    setAddingCar(true);
    const { data } = await supabase.from('saved_cars').insert({
      user_id: profile.id, car_brand: newBrand, car_model: newModel,
      car_type: newType, plate_number: newPlate.toUpperCase(), car_color: newColor,
    }).select().single();
    if (data) setSavedCars(prev => [data as SavedCar, ...prev]);
    resetCarForm(); setAddingCar(false); setShowAddCar(false);
    if (returnToBookingInfo) { setReturnToBookingInfo(false); setTimeout(() => setShowBookingInfo(true), 350); }
  }
  function confirmDeleteCar(id: string) {
    Alert.alert('Remove Car', 'Remove this car from your saved list?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        await supabase.from('saved_cars').delete().eq('id', id);
        setSavedCars(prev => prev.filter(c => c.id !== id));
      }},
    ]);
  }

  // Addresses
  const addrValid = newDetailed.trim() && newPostcode.trim() && newArea;
  function resetAddrForm() { setNewDetailed(''); setNewPostcode(''); setNewArea(''); setExpandedZone(null); }
  async function handleAddAddr() {
    if (!profile?.id || !addrValid) return;
    setAddingAddr(true);
    const { data } = await supabase.from('saved_addresses').insert({
      user_id: profile.id, label: newArea,
      detailed_address: newDetailed.trim(), selected_area: newArea,
      postcode: newPostcode.trim(),
    }).select().single();
    if (data) setSavedAddresses(prev => [data as SavedAddress, ...prev]);
    resetAddrForm(); setAddingAddr(false); setShowAddAddr(false);
    if (returnToBookingInfo) { setReturnToBookingInfo(false); setTimeout(() => setShowBookingInfo(true), 350); }
  }
  function confirmDeleteAddr(id: string) {
    Alert.alert('Remove Address', 'Remove this address from your saved list?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        await supabase.from('saved_addresses').delete().eq('id', id);
        setSavedAddresses(prev => prev.filter(a => a.id !== id));
      }},
    ]);
  }

  // Security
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

  // Preferences
  async function applyScheme(scheme: AppScheme) {
    setAppScheme(scheme);
    await AsyncStorage.setItem('colorScheme', scheme);
    nwColorScheme.set(scheme);
  }

  async function handleToggleReminders(value: boolean) {
    setRemindersOn(value);
    await setRemindersEnabled(value);
  }

  async function handleToggleNotifications(value: boolean) {
    setNotificationsEnabled(value);
    await AsyncStorage.setItem('notificationsEnabled', value ? 'true' : 'false');
  }

  const unreadCount = useUnreadNotifications();

  const initials = profile?.fullName
    ?.split(' ')
    .filter(n => /^[a-zA-Z]/.test(n))
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? '??';

  const inputStyle = {
    backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: inkColor,
  } as const;

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      <ScreenScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 20 }}
        showsVerticalScrollIndicator={false}>

        {/* Header */}
        <Text className="text-[26px] font-black text-ink dark:text-ink-dk">Profile</Text>

        {/* Avatar */}
        <View className="items-center gap-1.5 py-2">
          <View className="w-20 h-20 rounded-full bg-ink dark:bg-ink-dk items-center justify-center">
            <Text className="text-canvas dark:text-canvas-dk text-[28px] font-bold">{initials}</Text>
          </View>
          <Text className="text-[22px] font-bold text-ink dark:text-ink-dk">{profile?.fullName}</Text>
          <Text className="text-sm text-dim dark:text-dim-dk">{profile?.email}</Text>
          <View className="bg-muted dark:bg-muted-dk px-3 py-1 rounded-full mt-1">
            <Text className="text-xs font-bold text-ink dark:text-ink-dk">Customer</Text>
          </View>
        </View>

        {/* Personal info + Security */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <Pressable
            className="flex-row items-center px-4 py-3.5 active:opacity-75"
            onPress={() => {
              setFullName(profile?.fullName ?? '');
              setPhone(profile?.phone ?? '');
              setAddress(profile?.address ?? '');
              setShowPersonalInfo(true);
            }}>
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

        {/* Booking Information + View Notifications */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl overflow-hidden">
          <Pressable className="flex-row items-center px-4 py-3.5 active:opacity-75" onPress={() => setShowBookingInfo(true)}>
            <Ionicons name="car-outline" size={20} color={dimColor} style={{ marginRight: 12 }} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink dark:text-ink-dk">Booking Information</Text>
              <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">{savedCars.length} car{savedCars.length !== 1 ? 's' : ''} · {savedAddresses.length} address{savedAddresses.length !== 1 ? 'es' : ''}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={dimColor} />
          </Pressable>

          <View className="h-px bg-muted dark:bg-muted-dk mx-4" />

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
                {remindersOn ? 'Booking reminders enabled' : 'Booking reminders disabled'}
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
                  { icon: 'location-outline', text: 'Currently serving the Klang Valley' },
                ].map(item => (
                  <View key={item.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name={item.icon as any} size={14} color={dimColor} />
                    <Text className="text-xs text-dim dark:text-dim-dk">{item.text}</Text>
                  </View>
                ))}
              </View>
              <Text className="text-xs text-dim dark:text-dim-dk" style={{ opacity: 0.5 }}>© 2026 Das Auto Spa. All rights reserved.</Text>
            </View>
          )}
        </View>

        {/* Sign out */}
        <Pressable className="bg-danger-bg rounded-2xl py-4 items-center active:opacity-75" onPress={handleSignOut}>
          <Text className="text-danger text-base font-bold">Sign Out</Text>
        </Pressable>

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
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Address</Text>
                <TextInput style={[inputStyle, { height: 80, textAlignVertical: 'top' }]} value={address} onChangeText={setAddress} multiline placeholder="Enter your address" placeholderTextColor={dimColor} />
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
                { label: 'New Password', value: newPw, set: setNewPw, show: showNew, toggle: () => setShowNew(v => !v) },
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
                    <Pressable
                      onPress={field.toggle}
                      style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}>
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

      {/* ── Preferences Modal ── */}
      <Modal visible={showPreferences} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Appearance</Text>
              <Pressable onPress={() => setShowPreferences(false)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, gap: 10 }}>
              {([
                { key: 'system' as AppScheme, icon: 'phone-portrait-outline', label: 'System', sub: 'Follow device setting' },
                { key: 'light' as AppScheme, icon: 'sunny-outline', label: 'Light', sub: 'Always use light mode' },
                { key: 'dark' as AppScheme, icon: 'moon-outline', label: 'Dark', sub: 'Always use dark mode' },
              ] as const).map(opt => (
                <Pressable
                  key={opt.key}
                  onPress={() => applyScheme(opt.key)}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: 14,
                    padding: 14, borderRadius: 14,
                    backgroundColor: appScheme === opt.key ? inkColor : (isDark ? '#2b2b2b' : '#f3f4f6'),
                  }}>
                  <Ionicons name={opt.icon as any} size={20} color={appScheme === opt.key ? (isDark ? '#111827' : '#fff') : dimColor} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: appScheme === opt.key ? (isDark ? '#111827' : '#fff') : inkColor }}>{opt.label}</Text>
                    <Text style={{ fontSize: 12, color: appScheme === opt.key ? (isDark ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)') : dimColor, marginTop: 1 }}>{opt.sub}</Text>
                  </View>
                  {appScheme === opt.key && <Ionicons name="checkmark-circle" size={20} color={isDark ? '#111827' : '#fff'} />}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Booking Information Modal ── */}
      <Modal visible={showBookingInfo} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 40, maxHeight: '85%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Booking Information</Text>
              <Pressable onPress={() => setShowBookingInfo(false)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, gap: 20 }} showsVerticalScrollIndicator={false}>
              {/* Saved Cars */}
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.5 }}>Saved Cars</Text>
                  <Pressable onPress={() => { setShowBookingInfo(false); setReturnToBookingInfo(true); setTimeout(() => setShowAddCar(true), 350); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="add-circle-outline" size={16} color={inkColor} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: inkColor }}>Add Car</Text>
                  </Pressable>
                </View>
                {savedCars.length === 0 ? (
                  <View style={{ paddingVertical: 16, alignItems: 'center', gap: 6 }}>
                    <Ionicons name="car-outline" size={28} color={dimColor} />
                    <Text style={{ fontSize: 14, color: dimColor }}>No saved cars yet</Text>
                  </View>
                ) : savedCars.map((car, i) => (
                  <View key={car.id}>
                    {i > 0 && <View style={{ height: 1, backgroundColor: isDark ? '#2b2b2b' : '#f0f0f0', marginVertical: 4 }} />}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="car-outline" size={18} color={dimColor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: '600', color: inkColor }}>{car.car_brand} {car.car_model}</Text>
                        <Text style={{ fontSize: 12, color: dimColor, marginTop: 2 }}>{car.plate_number} · {car.car_type} · {car.car_color}</Text>
                      </View>
                      <Pressable onPress={() => confirmDeleteCar(car.id)} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="trash-outline" size={16} color={dimColor} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>

              {/* Saved Addresses */}
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.5 }}>Saved Addresses</Text>
                  <Pressable onPress={() => { setShowBookingInfo(false); setReturnToBookingInfo(true); setTimeout(() => setShowAddAddr(true), 350); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="add-circle-outline" size={16} color={inkColor} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: inkColor }}>Add Address</Text>
                  </Pressable>
                </View>
                {savedAddresses.length === 0 ? (
                  <View style={{ paddingVertical: 16, alignItems: 'center', gap: 6 }}>
                    <Ionicons name="location-outline" size={28} color={dimColor} />
                    <Text style={{ fontSize: 14, color: dimColor }}>No saved addresses yet</Text>
                  </View>
                ) : savedAddresses.map((addr, i) => (
                  <View key={addr.id}>
                    {i > 0 && <View style={{ height: 1, backgroundColor: isDark ? '#2b2b2b' : '#f0f0f0', marginVertical: 4 }} />}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="location-outline" size={18} color={dimColor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: '600', color: inkColor }}>{addr.selected_area}</Text>
                        <Text style={{ fontSize: 12, color: dimColor, marginTop: 2 }} numberOfLines={1}>{[addr.detailed_address, addr.postcode].filter(Boolean).join(', ')}</Text>
                      </View>
                      <Pressable onPress={() => confirmDeleteAddr(addr.id)} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name="trash-outline" size={16} color={dimColor} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
              <View style={{ height: 8 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Add Car Modal ── */}
      <Modal visible={showAddCar} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior="height" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 16, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Add Car</Text>
              <Pressable onPress={() => { resetCarForm(); setShowAddCar(false); if (returnToBookingInfo) { setReturnToBookingInfo(false); setTimeout(() => setShowBookingInfo(true), 350); } }} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Car Brand</Text>
                <TextInput style={inputStyle} value={newBrand} onChangeText={setNewBrand} placeholder="e.g. Toyota, Honda" placeholderTextColor={dimColor} autoCapitalize="words" />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Car Model</Text>
                <TextInput style={inputStyle} value={newModel} onChangeText={setNewModel} placeholder="e.g. Camry, Civic" placeholderTextColor={dimColor} autoCapitalize="words" />
              </View>
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Car Type</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {CAR_TYPES.map(type => (
                    <Pressable key={type} onPress={() => setNewType(type)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: newType === type ? inkColor : (isDark ? '#2b2b2b' : '#f3f4f6') }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: newType === type ? (isDark ? '#111827' : '#fff') : dimColor }}>{type}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Plate Number</Text>
                <TextInput style={inputStyle} value={newPlate} onChangeText={t => setNewPlate(t.toUpperCase())} placeholder="e.g. WXY 1234" placeholderTextColor={dimColor} autoCapitalize="characters" />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Car Color</Text>
                <TextInput style={inputStyle} value={newColor} onChangeText={setNewColor} placeholder="e.g. White, Black" placeholderTextColor={dimColor} autoCapitalize="words" />
              </View>
              <Pressable onPress={handleAddCar} disabled={!carValid || addingCar} style={{ marginTop: 4, paddingVertical: 14, borderRadius: 16, alignItems: 'center', backgroundColor: carValid ? inkColor : (isDark ? '#3a3a3a' : '#e5e7eb') }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: carValid ? (isDark ? '#111827' : '#fff') : dimColor }}>{addingCar ? 'Saving…' : 'Save Car'}</Text>
              </Pressable>
              <View style={{ height: 16 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Add Address Modal ── */}
      <Modal visible={showAddAddr} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior="height" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 16, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Add Address</Text>
              <Pressable onPress={() => { resetAddrForm(); setShowAddAddr(false); if (returnToBookingInfo) { setReturnToBookingInfo(false); setTimeout(() => setShowBookingInfo(true), 350); } }} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Detailed Address</Text>
                <TextInput style={[inputStyle, { height: 80, textAlignVertical: 'top' }]} value={newDetailed} onChangeText={setNewDetailed} placeholder="e.g. No. 12, Jalan Bunga Raya" placeholderTextColor={dimColor} multiline />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Postcode</Text>
                <TextInput style={inputStyle} value={newPostcode} onChangeText={t => setNewPostcode(t.replace(/\D/g, '').slice(0, 5))} placeholder="e.g. 47300" placeholderTextColor={dimColor} keyboardType="numeric" />
              </View>
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Area</Text>
                {KLANG_ZONES.map(zone => {
                  const zoneHasSelection = zone.areas.includes(newArea);
                  return (
                  <View key={zone.zone} style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', borderWidth: zoneHasSelection ? 2 : 0, borderColor: inkColor }}>
                    <Pressable onPress={() => setExpandedZone(expandedZone === zone.zone ? null : zone.zone)} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: inkColor }}>{zone.zone}</Text>
                        <Text style={{ fontSize: 11, color: dimColor }}>{zone.distanceRange} · RM {zone.fee} travel fee</Text>
                      </View>
                      {zoneHasSelection && expandedZone !== zone.zone && (
                        <Text style={{ fontSize: 12, fontWeight: '600', color: inkColor, marginRight: 6 }}>{newArea}</Text>
                      )}
                      <Text style={{ fontSize: 18, color: dimColor, width: 20, textAlign: 'center', lineHeight: 22 }}>{expandedZone === zone.zone ? '−' : '+'}</Text>
                    </Pressable>
                    {expandedZone === zone.zone && (
                      <View style={{ paddingHorizontal: 14, paddingBottom: 10, gap: 6 }}>
                        {zone.areas.map(area => (
                          <Pressable key={area} onPress={() => setNewArea(area)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: newArea === area ? inkColor : (isDark ? '#3a3a3a' : '#e9eaeb') }}>
                            <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: newArea === area ? (isDark ? '#111827' : '#fff') : inkColor }}>{area}</Text>
                            {newArea === area && <Ionicons name="checkmark" size={14} color={isDark ? '#111827' : '#fff'} />}
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                  );
                })}
              </View>
              <Pressable onPress={handleAddAddr} disabled={!addrValid || addingAddr} style={{ marginTop: 4, paddingVertical: 14, borderRadius: 16, alignItems: 'center', backgroundColor: addrValid ? inkColor : (isDark ? '#3a3a3a' : '#e5e7eb') }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: addrValid ? (isDark ? '#111827' : '#fff') : dimColor }}>{addingAddr ? 'Saving…' : 'Save Address'}</Text>
              </Pressable>
              <View style={{ height: 16 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
