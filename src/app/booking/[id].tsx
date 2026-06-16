import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { StatusBadge } from '@/components/status-badge';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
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

const ACTIVE_STATUSES: BookingStatus[] = [
  'Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending',
];

const STATUS_STEPS: BookingStatus[] = [
  'Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending', 'Completed',
];

interface Review {
  rating: number;
  comment: string | null;
}

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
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
    if (!booking?.booking_id) return;
    getRemindersEnabled().then(enabled => {
      setRemindersEnabledState(enabled);
      if (enabled) hasReminder(booking.booking_id).then(setReminderOn);
    });
  }, [booking?.booking_id]);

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
      await cancelBookingReminders(booking.booking_id);
      setReminderOn(false);
    }
    setReminderToggling(false);
  }

  async function handleCancel() {
    Alert.alert('Cancel Booking', 'Are you sure you want to cancel this booking?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Booking',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          const { error } = await supabase
            .from('bookings')
            .update({ status: 'Cancelled' })
            .eq('id', id);
          setCancelling(false);
          if (error) {
            Alert.alert('Error', 'Could not cancel booking.');
          } else {
            setBooking(prev => prev ? { ...prev, status: 'Cancelled' } : prev);
          }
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
                <Text className="text-[15px] text-ink dark:text-ink-dk italic">"{review.comment}"</Text>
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
    </SafeAreaView>
  );
}
