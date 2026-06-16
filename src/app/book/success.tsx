import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, Switch, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import {
  canScheduleReminders,
  cancelBookingReminders,
  getRemindersEnabled,
  hasReminder,
  requestNotificationPermission,
  scheduleBookingReminders,
} from '@/lib/reminders';


function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <Ionicons name={icon as any} size={18} color={dimColor} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 }}>{label}</Text>
        <Text style={{ fontSize: 14, fontWeight: '500', color: inkColor, lineHeight: 20 }}>{value}</Text>
      </View>
    </View>
  );
}

export default function BookingSuccessScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const dimColor = isDark ? '#b8b8b8' : '#717182';

  const params = useLocalSearchParams<{
    bookingRef: string;
    bookingId?: string;
    service: string;
    date: string;
    timeSlot: string;
    address: string;
    car: string;
    plate: string;
    color: string;
    total: string;
    payment: string;
  }>();

  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const [remindersEnabled, setRemindersEnabledState] = useState(false);
  const [reminderOn, setReminderOn] = useState(false);
  const [toggling, setToggling] = useState(false);
  const reminderKey = params.bookingRef;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
    ]).start();
    getRemindersEnabled().then(enabled => {
      setRemindersEnabledState(enabled);
      if (enabled && reminderKey) {
        hasReminder(reminderKey).then(setReminderOn);
      }
    });
  }, []);

  async function handleToggleReminder(value: boolean) {
    if (toggling) return;
    setToggling(true);
    if (value) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert('Permission Required', 'Enable notifications in your device settings to receive booking reminders.');
        setToggling(false);
        return;
      }
      const ok = await scheduleBookingReminders(reminderKey, params.date, params.timeSlot, params.service);
      if (!ok) {
        Alert.alert('Cannot Schedule', 'This booking time has already passed.');
      } else {
        setReminderOn(true);
      }
    } else {
      await cancelBookingReminders(reminderKey);
      setReminderOn(false);
    }
    setToggling(false);
  }

  const paymentLabel = params.payment === 'cash' ? 'Cash' : 'Online Banking';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 40, paddingBottom: insets.bottom + 32, gap: 24 }}
        showsVerticalScrollIndicator={false}>

        {/* Success icon */}
        <Animated.View style={{ alignItems: 'center', gap: 16, opacity, transform: [{ scale }] }}>
          <View style={{
            width: 88, height: 88, borderRadius: 44,
            backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center',
            shadowColor: '#16A34A', shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.35, shadowRadius: 16, elevation: 8,
          }}>
            <Ionicons name="checkmark" size={48} color="#fff" />
          </View>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 26, fontWeight: '900', color: inkColor }}>Booking Confirmed!</Text>
            <Text style={{ fontSize: 14, color: dimColor, textAlign: 'center', lineHeight: 20 }}>
              Your booking has been submitted successfully.{'\n'}We'll be in touch soon.
            </Text>
          </View>

          {/* Booking ref badge */}
          <View style={{
            backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
            borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10,
            flexDirection: 'row', alignItems: 'center', gap: 8,
          }}>
            <Ionicons name="receipt-outline" size={16} color={dimColor} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Booking Ref</Text>
            <Text style={{ fontSize: 14, fontWeight: '800', color: inkColor, letterSpacing: 0.5 }}>
              #{params.bookingRef}
            </Text>
          </View>
        </Animated.View>

        {/* Details card */}
        <View style={{
          backgroundColor: isDark ? '#2b2b2b' : '#fff',
          borderRadius: 20, padding: 20, gap: 16,
          borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
        }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.6 }}>
            Booking Details
          </Text>

          <DetailRow icon="sparkles-outline" label="Service" value={params.service} />
          <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />
          <DetailRow icon="calendar-outline" label="Date" value={params.date} />
          <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />
          <DetailRow icon="time-outline" label="Time Slot" value={params.timeSlot} />
          <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />
          <DetailRow icon="location-outline" label="Address" value={params.address} />
          <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />
          <DetailRow
            icon="car-outline"
            label="Vehicle"
            value={`${params.car}\n${params.color} · ${params.plate}`}
          />
          <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />
          <DetailRow
            icon={params.payment === 'cash' ? 'cash-outline' : 'business-outline'}
            label="Payment"
            value={paymentLabel}
          />
        </View>

        {/* Total */}
        <View style={{
          backgroundColor: isDark ? '#2b2b2b' : '#fff',
          borderRadius: 20, paddingHorizontal: 20, paddingVertical: 16,
          flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
          borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
        }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: inkColor }}>Total Paid</Text>
          <Text style={{ fontSize: 26, fontWeight: '900', color: inkColor }}>RM {Number(params.total).toFixed(0)}</Text>
        </View>

        {/* Reminder */}
        {remindersEnabled && canScheduleReminders(params.date, params.timeSlot) && (
          <View style={{
            backgroundColor: isDark ? '#2b2b2b' : '#fff',
            borderRadius: 20, padding: 20, gap: 12,
            borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alarm-outline" size={14} color={dimColor} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                Reminder
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: inkColor }}>Booking Reminder</Text>
                <Text style={{ fontSize: 12, color: dimColor, marginTop: 2 }}>
                  {reminderOn ? 'Notified 1 day & 1 hour before' : 'Get notified 1 day and 1 hour before'}
                </Text>
              </View>
              <Switch
                value={reminderOn}
                onValueChange={handleToggleReminder}
                disabled={toggling}
                trackColor={{ false: isDark ? '#3a3a3a' : '#d1d5db', true: '#16A34A' }}
                thumbColor="#fff"
                ios_backgroundColor={isDark ? '#3a3a3a' : '#d1d5db'}
              />
            </View>
          </View>
        )}

        {/* Actions */}
        <View style={{ gap: 10 }}>
          <ScalePressable
            onPress={() => router.replace('/(app)/bookings')}
            style={{ backgroundColor: inkColor, borderRadius: 16, paddingVertical: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#111827' : '#fff' }}>View My Bookings</Text>
          </ScalePressable>
          <ScalePressable
            onPress={() => router.replace('/(app)')}
            style={{ backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', borderRadius: 16, paddingVertical: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: inkColor }}>Back to Dashboard</Text>
          </ScalePressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
