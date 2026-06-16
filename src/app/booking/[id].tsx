import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SafeAreaView } from '@/components/safe-area';
import { MiniCalendar } from '@/components/mini-calendar';
import { StatusBadge } from '@/components/status-badge';
import {
  canScheduleReminders,
  cancelBookingReminders,
  getRemindersEnabled,
  hasReminder,
  requestNotificationPermission,
  scheduleBookingReminders,
} from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { BookingRow, BookingStatus } from '@/types';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const ACTIVE_STATUSES: BookingStatus[] = [
  'Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending',
];

const RESCHEDULABLE_STATUSES: BookingStatus[] = ['Pending', 'Confirmed', 'Assigned'];

const STATUS_STEPS: BookingStatus[] = [
  'Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending', 'Completed',
];

const TIME_SLOTS = [
  '08:00 AM - 09:00 AM',
  '09:00 AM - 10:00 AM',
  '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM',
  '12:00 PM - 01:00 PM',
  '01:00 PM - 02:00 PM',
  '02:00 PM - 03:00 PM',
  '03:00 PM - 04:00 PM',
  '04:00 PM - 05:00 PM',
  '05:00 PM - 06:00 PM',
];

function getMinDate() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function getMaxDate() {
  const d = new Date();
  d.setDate(d.getDate() + 60);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSlotTooSoon(slot: string, selectedDate: string): boolean {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  if (selectedDate !== todayStr) return false;
  const startStr = slot.split(' - ')[0].trim();
  const [timePart, period] = startStr.split(' ');
  const [h, m] = timePart.split(':').map(Number);
  let hour = h;
  if (period === 'PM' && h !== 12) hour += 12;
  if (period === 'AM' && h === 12) hour = 0;
  const slotTime = new Date();
  slotTime.setHours(hour, m, 0, 0);
  return today >= new Date(slotTime.getTime() - 60 * 60 * 1000);
}

interface Review {
  rating: number;
  comment: string | null;
}

function getReminderKeys(booking: BookingRow) {
  return Array.from(new Set([
    booking.booking_id,
    booking.id,
    booking.id.slice(0, 8).toUpperCase(),
  ].filter(Boolean)));
}

async function patchCustomerBooking(payloads: Record<string, unknown>[]) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error('Not authenticated');

  let lastError = 'Request failed';
  for (const payload of payloads) {
    const res = await fetch(`${API_URL}/api/customer/bookings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });

    if (res.ok) return;
    lastError = await res.text().catch(() => res.statusText);
  }

  throw new Error(lastError);
}

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [booking, setBooking] = useState<BookingRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [providerProfile, setProviderProfile] = useState<{ fullName: string; phone: string } | null>(null);

  const [review, setReview] = useState<Review | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [starRating, setStarRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [remindersEnabled, setRemindersEnabledState] = useState(false);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderToggling, setReminderToggling] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('');
  const [rescheduleBookedSlots, setRescheduleBookedSlots] = useState<Set<string>>(new Set());
  const [rescheduleLoadingSlots, setRescheduleLoadingSlots] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);

  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`booking-detail-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, () => {
        setRefreshKey(k => k + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    supabase
      .from('bookings')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) {
          setBooking(data as BookingRow);
          if ((data as BookingRow).assigned_to) {
            supabase
              .from('profiles')
              .select('full_name, phone')
              .eq('email', (data as BookingRow).assigned_to)
              .maybeSingle()
              .then(({ data: p }) => {
                if (p) setProviderProfile({ fullName: p.full_name, phone: p.phone });
              });
          }
        }
        setLoading(false);
      });
  }, [id, refreshKey]);

  useEffect(() => {
    if (!booking?.id || booking.status !== 'Completed') return;
    setReviewLoading(true);
    supabase
      .from('reviews')
      .select('rating, comment')
      .eq('booking_id', booking.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setReview(data as Review);
        setReviewLoading(false);
      });
  }, [booking?.id, booking?.status]);

  useEffect(() => {
    if (!booking) return;
    getRemindersEnabled().then(enabled => {
      setRemindersEnabledState(enabled);
      if (enabled) {
        Promise
          .all(getReminderKeys(booking).map(key => hasReminder(key)))
          .then(results => setReminderOn(results.some(Boolean)));
      } else {
        setReminderOn(false);
      }
    });
  }, [booking]);

  useEffect(() => {
    if (!rescheduleOpen || !rescheduleDate || !booking?.id) {
      setRescheduleBookedSlots(new Set());
      return;
    }

    let cancelled = false;
    setRescheduleLoadingSlots(true);
    supabase
      .from('bookings')
      .select('id, time_slot')
      .eq('scheduled_date', rescheduleDate)
      .neq('status', 'Cancelled')
      .then(({ data }) => {
        if (cancelled) return;
        const booked = new Set<string>(
          (data ?? [])
            .filter((r: { id: string; time_slot: string }) => r.id !== booking.id)
            .map((r: { id: string; time_slot: string }) => r.time_slot)
        );
        setRescheduleBookedSlots(booked);
        if (rescheduleSlot && booked.has(rescheduleSlot)) setRescheduleSlot('');
        setRescheduleLoadingSlots(false);
      });

    return () => { cancelled = true; };
  }, [rescheduleOpen, rescheduleDate, rescheduleSlot, booking?.id]);

  async function handleToggleReminder(value: boolean) {
    if (!booking || reminderToggling) return;
    setReminderToggling(true);
    if (value) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert('Permission Required', 'Enable notifications in your device settings to receive booking reminders.');
        setReminderToggling(false);
        return;
      }
      const ok = await scheduleBookingReminders(booking.booking_id, booking.scheduled_date, booking.time_slot, booking.service_name);
      if (!ok) {
        Alert.alert('Cannot Schedule', 'This booking time has already passed.');
      } else {
        setReminderOn(true);
      }
    } else {
      await Promise.all(getReminderKeys(booking).map(key => cancelBookingReminders(key)));
      setReminderOn(false);
    }
    setReminderToggling(false);
  }

  function openReschedule() {
    if (!booking) return;
    setRescheduleDate('');
    setRescheduleSlot('');
    setRescheduleBookedSlots(new Set());
    setRescheduleOpen(true);
  }

  async function handleReschedule() {
    if (!booking || !rescheduleDate || !rescheduleSlot || rescheduling) return;
    if (rescheduleDate === booking.scheduled_date && rescheduleSlot === booking.time_slot) {
      Alert.alert('Choose another slot', 'Please select a different date or time.');
      return;
    }

    setRescheduling(true);
    try {
      await patchCustomerBooking([
        {
          action: 'reschedule',
          id: booking.id,
          scheduledDate: rescheduleDate,
          timeSlot: rescheduleSlot,
          scheduled_date: rescheduleDate,
          time_slot: rescheduleSlot,
        },
        {
          action: 'updateSchedule',
          id: booking.id,
          scheduledDate: rescheduleDate,
          timeSlot: rescheduleSlot,
          scheduled_date: rescheduleDate,
          time_slot: rescheduleSlot,
        },
        {
          id: booking.id,
          scheduledDate: rescheduleDate,
          timeSlot: rescheduleSlot,
          scheduled_date: rescheduleDate,
          time_slot: rescheduleSlot,
        },
      ]);
    } catch {
      setRescheduling(false);
      Alert.alert('Error', 'Could not reschedule booking.');
      return;
    }

    if (reminderOn) {
      await Promise.all(getReminderKeys(booking).map(key => cancelBookingReminders(key)));
      const ok = await scheduleBookingReminders(booking.booking_id, rescheduleDate, rescheduleSlot, booking.service_name);
      setReminderOn(ok);
    }

    setBooking(prev => prev ? { ...prev, scheduled_date: rescheduleDate, time_slot: rescheduleSlot } : prev);
    setRescheduling(false);
    setRescheduleOpen(false);
    Alert.alert('Booking rescheduled', 'Your booking date and time have been updated.');
  }

  async function handleCancel() {
    Alert.alert('Are you sure?', 'Do you want to cancel this booking?', [
      { text: 'Keep Booking', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await patchCustomerBooking([
              { action: 'cancel', id },
              { action: 'cancelBooking', id },
              { action: 'updateStatus', id, status: 'Cancelled' },
              { id, status: 'Cancelled' },
            ]);
          } catch {
            setCancelling(false);
            Alert.alert('Error', 'Could not cancel booking.');
            return;
          }

          setCancelling(false);
          if (booking) await Promise.all(getReminderKeys(booking).map(key => cancelBookingReminders(key)));
          setBooking(prev => prev ? { ...prev, status: 'Cancelled' } : prev);
          setReminderOn(false);
          Alert.alert('Booking cancelled', 'Your booking has been cancelled.');
        },
      },
    ]);
  }

  async function handleSubmitReview() {
    if (!booking?.id || starRating === 0) return;
    setSubmittingReview(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Not authenticated');

      const res = await fetch(`${API_URL}/api/customer/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bookingId: booking.id, rating: starRating, comment: comment.trim() || null }),
      });

      if (!res.ok) throw new Error('Failed');
      setReview({ rating: starRating, comment: comment.trim() || null });
    } catch {
      Alert.alert('Error', 'Could not submit review. Please try again.');
    }
    setSubmittingReview(false);
  }

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
        <ActivityIndicator color="#030213" style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
        <Text className="text-[15px] text-ink dark:text-ink-dk text-center mt-20">Booking not found.</Text>
      </SafeAreaView>
    );
  }

  const isActive = ACTIVE_STATUSES.includes(booking.status);
  const isCompleted = booking.status === 'Completed';
  const canReschedule = RESCHEDULABLE_STATUSES.includes(booking.status);
  const rescheduleValid = Boolean(
    rescheduleDate &&
    rescheduleSlot &&
    (rescheduleDate !== booking.scheduled_date || rescheduleSlot !== booking.time_slot)
  );
  const currentStepIndex = STATUS_STEPS.indexOf(booking.status);

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <Text className="flex-1 text-[17px] font-bold text-ink dark:text-ink-dk text-center">Booking Details</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, gap: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">

        {/* Hero card */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-5 gap-2 border border-edge dark:border-edge-dk">
          <View className="flex-row justify-between items-start">
            <View>
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">#{booking.booking_id}</Text>
              <Text className="text-xl font-black text-ink dark:text-ink-dk mt-0.5">{booking.service_name}</Text>
            </View>
            <StatusBadge status={booking.status} />
          </View>
          <Text className="text-[28px] font-black text-ink dark:text-ink-dk">RM {booking.amount.toFixed(2)}</Text>
        </View>

        {/* Status timeline */}
        {booking.status !== 'Cancelled' && (
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
            <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Status Timeline</Text>
            {STATUS_STEPS.map((step, i) => {
              const isPast = i < currentStepIndex;
              const isCurrent = i === currentStepIndex;
              return (
                <View key={step} className="flex-row items-start gap-3">
                  <View className="items-center w-5">
                    <View
                      style={{
                        width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: isPast ? '#28A745' : isCurrent ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#555' : '#9ca3af'),
                      }}>
                      {isPast && <Ionicons name="checkmark" size={11} color="#fff" />}
                    </View>
                    {i < STATUS_STEPS.length - 1 && (
                      <View
                        style={{ marginTop: 2, width: 2, height: 20, backgroundColor: isPast ? '#28A745' : (isDark ? '#444' : '#d1d5db') }}
                      />
                    )}
                  </View>
                  <Text
                    style={{
                      fontSize: 14, paddingTop: 2,
                      fontWeight: isCurrent ? '700' : isPast ? '600' : '400',
                      color: isPast ? '#28A745' : isCurrent ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#888' : '#6b7280'),
                    }}>
                    {step}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Details card */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
          <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Booking Details</Text>

          <View className="flex-row gap-3 items-start">
            <Ionicons name="calendar-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Date</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.scheduled_date}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="time-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Time</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.time_slot}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="location-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Address</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.address}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="car-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Vehicle</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.car_details}</Text>
            </View>
          </View>

          {booking.special_instructions && (
            <>
              <View className="h-px bg-muted dark:bg-muted-dk" />
              <View className="flex-row gap-3 items-start">
                <Ionicons name="pencil-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
                <View className="flex-1 gap-[1px]">
                  <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Special Instructions</Text>
                  <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.special_instructions}</Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* Provider */}
        {booking.assigned_to && (
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
            <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Service Provider</Text>
            <View className="flex-row gap-3 items-start">
              <Ionicons name="person-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
              <View className="flex-1 gap-[1px]">
                <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Name</Text>
                <Text className="text-[15px] text-ink dark:text-ink-dk">
                  {providerProfile?.fullName ?? booking.assigned_to}
                </Text>
              </View>
            </View>
            {providerProfile?.phone ? (
              <>
                <View className="h-px bg-muted dark:bg-muted-dk" />
                <View className="flex-row gap-3 items-start">
                  <Ionicons name="call-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
                  <View className="flex-1 gap-[1px]">
                    <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Contact</Text>
                    <Text className="text-[15px] text-ink dark:text-ink-dk">{providerProfile.phone}</Text>
                  </View>
                </View>
              </>
            ) : null}
          </View>
        )}

        {/* Payment */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
          <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Payment</Text>
          <View className="flex-row gap-3 items-start">
            <Ionicons
              name={booking.payment_method === 'cash' ? 'cash-outline' : 'business-outline'}
              size={20}
              color={dimColor}
              style={{ marginTop: 1 }}
            />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Method</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">
                {booking.payment_method === 'cash' ? 'Cash' : 'Online Banking'}
              </Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />
          <View className="flex-row gap-3 items-start">
            <Ionicons name="wallet-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Status</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk">{booking.payment_status ?? 'Unpaid'}</Text>
            </View>
            <Text className="text-base font-bold text-ink dark:text-ink-dk">RM {booking.amount.toFixed(2)}</Text>
          </View>
        </View>

        {/* Proof of completion */}
        {booking.proof_of_completion_url && (
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
            <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Proof of Completion</Text>
            <Image
              source={{ uri: booking.proof_of_completion_url }}
              style={{ width: '100%', height: 220, borderRadius: 12 }}
              resizeMode="cover"
            />
          </View>
        )}

        {/* ── Review section ─────────────────────────────────── */}
        {isCompleted && (
          reviewLoading ? (
            <ActivityIndicator color={inkColor} style={{ marginVertical: 8 }} />
          ) : review ? (
            /* Already reviewed — show submitted review */
            <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
              <View className="flex-row items-center gap-2">
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Your Review</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Ionicons key={i} name={i <= review.rating ? 'star' : 'star-outline'} size={24} color={i <= review.rating ? '#F59E0B' : (isDark ? '#444' : '#DDD')} />
                ))}
              </View>
              {review.comment ? (
                <Text className="text-[15px] text-ink dark:text-ink-dk italic">
                  {review.comment}
                </Text>
              ) : null}
              <Text className="text-xs text-dim dark:text-dim-dk">Thank you for your feedback!</Text>
            </View>
          ) : (
            /* No review yet — show form */
            <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-4">
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  <Ionicons name="star-outline" size={14} color={dimColor} />
                  <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Leave a Review</Text>
                </View>
                <Text className="text-sm text-dim dark:text-dim-dk mt-1">How was your experience?</Text>
              </View>

              {/* Star selector */}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Pressable key={i} onPress={() => setStarRating(i)} hitSlop={6}>
                    <Ionicons
                      name={i <= starRating ? 'star' : 'star-outline'}
                      size={32}
                      color={i <= starRating ? '#F59E0B' : (isDark ? '#444' : '#DDD')}
                    />
                  </Pressable>
                ))}
              </View>

              {/* Label under stars */}
              {starRating > 0 && (
                <Text className="text-sm font-semibold text-ink dark:text-ink-dk -mt-1">
                  {starRating === 1 ? 'Poor' : starRating === 2 ? 'Fair' : starRating === 3 ? 'Good' : starRating === 4 ? 'Very Good' : 'Excellent'}
                </Text>
              )}

              {/* Comment input */}
              <TextInput
                className="bg-canvas dark:bg-canvas-dk rounded-xl px-4 py-3 text-[15px] text-ink dark:text-ink-dk border border-edge dark:border-edge-dk"
                style={{ height: 80, textAlignVertical: 'top' }}
                value={comment}
                onChangeText={setComment}
                placeholder="Share more about your experience (optional)"
                placeholderTextColor={dimColor}
                multiline
                numberOfLines={3}
              />

              {/* Submit */}
              <Pressable
                className={`rounded-2xl py-4 items-center active:opacity-75 ${starRating === 0 || submittingReview ? 'bg-muted dark:bg-muted-dk' : 'bg-ink dark:bg-ink-dk'}`}
                onPress={handleSubmitReview}
                disabled={starRating === 0 || submittingReview}>
                {submittingReview ? (
                  <ActivityIndicator color={isDark ? '#111827' : '#fff'} />
                ) : (
                  <Text className={`text-base font-bold ${starRating === 0 ? 'text-dim dark:text-dim-dk' : 'text-canvas dark:text-canvas-dk'}`}>
                    Submit Review
                  </Text>
                )}
              </Pressable>
            </View>
          )
        )}

        {/* Reminder */}
        {isActive && remindersEnabled && booking.scheduled_date && canScheduleReminders(booking.scheduled_date, booking.time_slot) && (
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4" style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alarm-outline" size={13} color={dimColor} />
              <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Reminder</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text className="text-[15px] text-ink dark:text-ink-dk">Booking Reminder</Text>
                <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">
                  {reminderOn ? 'Notified 1 day & 1 hour before' : 'Get notified 1 day and 1 hour before'}
                </Text>
              </View>
              <Switch
                value={reminderOn}
                onValueChange={handleToggleReminder}
                disabled={reminderToggling}
                trackColor={{ false: isDark ? '#3a3a3a' : '#d1d5db', true: '#16A34A' }}
                thumbColor="#fff"
                ios_backgroundColor={isDark ? '#3a3a3a' : '#d1d5db'}
              />
            </View>
          </View>
        )}

        {/* Reschedule button */}
        {canReschedule && (
          <Pressable
            className="bg-muted dark:bg-muted-dk rounded-2xl py-4 items-center active:opacity-75"
            onPress={openReschedule}>
            <Text className="text-ink dark:text-ink-dk text-base font-bold">Reschedule Booking</Text>
          </Pressable>
        )}

        {/* Cancel button */}
        {isActive && (
          <Pressable
            className="bg-[#FFF0F0] rounded-2xl py-4 items-center active:opacity-75"
            onPress={handleCancel}
            disabled={cancelling}>
            {cancelling
              ? <ActivityIndicator color="#C0392B" />
              : <Text className="text-[#C0392B] text-base font-bold">Cancel Booking</Text>}
          </Pressable>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={rescheduleOpen}
        animationType="slide"
        transparent
        presentationStyle="overFullScreen"
        onRequestClose={() => setRescheduleOpen(false)}>
        <View className="flex-1 justify-end bg-black/40">
          <Pressable className="flex-1" onPress={() => setRescheduleOpen(false)} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ maxHeight: '86%' }}>
            <View
              className="bg-canvas dark:bg-canvas-dk rounded-t-[28px] px-5 pt-5 gap-4"
              style={{ maxHeight: '100%', paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-[20px] font-black text-ink dark:text-ink-dk">Reschedule Booking</Text>
                  <Text className="text-xs text-dim dark:text-dim-dk mt-1">
                    Current: {booking.scheduled_date} · {booking.time_slot}
                  </Text>
                </View>
                <Pressable
                  className="w-10 h-10 rounded-full bg-surface dark:bg-surface-dk items-center justify-center active:opacity-75"
                  onPress={() => setRescheduleOpen(false)}>
                  <Ionicons name="close" size={22} color={inkColor} />
                </Pressable>
              </View>

              <ScrollView
                style={{ flexShrink: 1 }}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 16, paddingBottom: 4 }}>
                <View className="gap-2">
                  <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Select New Date</Text>
                  <MiniCalendar
                    value={rescheduleDate}
                    onChange={date => {
                      setRescheduleDate(date);
                      setRescheduleSlot('');
                    }}
                    minDate={getMinDate()}
                    maxDate={getMaxDate()}
                    accentColor={isDark ? '#e2e2e2' : '#030213'}
                    textColor={isDark ? '#e2e2e2' : '#030213'}
                    bgColor={isDark ? '#2b2b2b' : '#f3f3f5'}
                    mutedColor={isDark ? '#777' : '#9ca3af'}
                  />
                  <Text className="text-xs text-dim dark:text-dim-dk">
                    Past dates are unavailable. Select your current date to choose a different time.
                  </Text>
                </View>

                {rescheduleDate ? (
                  <View className="gap-2.5">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Select New Time</Text>
                      {rescheduleLoadingSlots && <ActivityIndicator size="small" color={inkColor} />}
                    </View>

                    <View className="gap-2">
                      {TIME_SLOTS.map(slot => {
                        const isBooked = rescheduleBookedSlots.has(slot);
                        const tooSoon = isSlotTooSoon(slot, rescheduleDate);
                        const isCurrentSlot = rescheduleDate === booking.scheduled_date && slot === booking.time_slot;
                        const isActiveSlot = slot === rescheduleSlot;
                        const disabled = isBooked || tooSoon || isCurrentSlot || rescheduleLoadingSlots;

                        return (
                          <Pressable
                            key={slot}
                            className={`rounded-xl px-4 flex-row items-center justify-between border-2 ${
                              isActiveSlot
                                ? 'bg-muted dark:bg-muted-dk border-ink dark:border-ink-dk'
                                : 'bg-surface dark:bg-surface-dk border-transparent'
                            } ${disabled ? 'opacity-40' : 'active:opacity-75'}`}
                            style={{ paddingVertical: 13 }}
                            onPress={() => !disabled && setRescheduleSlot(slot)}
                            disabled={disabled}>
                            <Text className={`text-[15px] font-semibold ${isActiveSlot ? 'text-ink dark:text-ink-dk' : 'text-dim dark:text-dim-dk'}`}>
                              {slot}
                            </Text>
                            {isActiveSlot ? (
                              <View className="w-5 h-5 rounded-full bg-ink dark:bg-ink-dk items-center justify-center">
                                <Ionicons name="checkmark" size={11} color={isDark ? '#111827' : '#fff'} />
                              </View>
                            ) : null}
                            {(isBooked || tooSoon || isCurrentSlot) && !isActiveSlot ? (
                              <Text className="text-[11px] font-bold text-[#E74C3C]">Unavailable</Text>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </ScrollView>

              <View className="pt-3 border-t border-edge dark:border-edge-dk">
                <Pressable
                  className={`rounded-2xl py-4 items-center ${rescheduleValid && !rescheduling ? 'bg-ink dark:bg-ink-dk active:opacity-75' : 'bg-surface dark:bg-surface-dk'}`}
                  onPress={handleReschedule}
                  disabled={!rescheduleValid || rescheduling}>
                  {rescheduling ? (
                    <ActivityIndicator color={isDark ? '#111827' : '#fff'} />
                  ) : (
                    <Text className={`text-base font-bold ${rescheduleValid ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
                      Save New Schedule
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
