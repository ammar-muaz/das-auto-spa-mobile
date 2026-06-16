import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { formatDate } from '@/lib/format-date';
import { AppNavBar } from '@/components/app-nav-bar';
import { MiniCalendar } from '@/components/mini-calendar';
import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { StatusBadge } from '@/components/status-badge';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';

type BookingStatus =
  | 'Pending' | 'Confirmed' | 'Assigned' | 'En Route'
  | 'In Progress' | 'Completion Pending' | 'Issue/Delayed'
  | 'Completed' | 'Cancelled';

interface Booking {
  id: string;
  bookingId: string;
  customerName: string;
  service: string;
  date: string;
  timeSlot: string;
  address: string;
  carDetails: string;
  amount: number;
  status: BookingStatus;
  rating?: number;
}

type FilterTab = 'all' | 'active' | 'completed' | 'cancelled';


function StarRow({ rating }: { rating: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <Ionicons key={i} name={i <= rating ? 'star' : 'star-outline'} size={13} color={i <= rating ? '#F59E0B' : '#DDD'} />
      ))}
    </View>
  );
}

function getCalendarBounds() {
  const min = new Date();
  min.setFullYear(min.getFullYear() - 2);
  min.setHours(0, 0, 0, 0);
  const max = new Date();
  max.setFullYear(max.getFullYear() + 1);
  max.setHours(0, 0, 0, 0);
  return { min, max };
}

const FILTERS: { key: FilterTab; label: string }[] = [
  { key: 'all',       label: 'All'       },
  { key: 'active',    label: 'Active'    },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const ACTIVE_STATUSES: BookingStatus[] = ['Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending'];

export default function ProviderJobsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter]     = useState<FilterTab>('all');
  const slideAnim = useRef(new Animated.Value(0)).current;
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [visibleCount, setVisibleCount] = useState(5);

  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingDate, setPendingDate]   = useState('');
  const [sortNewest, setSortNewest]     = useState(true);
  const [sortOpen, setSortOpen]         = useState(false);
  const [refreshKey, setRefreshKey]     = useState(0);

  const load = useCallback(async () => {
    if (!profile?.id || !profile?.email) return;
    const { data } = await supabase
      .from('bookings')
      .select('id, booking_id, customer_name, service_name, scheduled_date, time_slot, address, car_details, amount, status')
      .or(`assigned_provider_id.eq.${profile.id},assigned_to.ilike.${profile.email}`)
      .order('scheduled_date', { ascending: false });

    if (data) {
      const mapped: Booking[] = data.map((r: Record<string, unknown>) => ({
        id: r.id as string,
        bookingId: r.booking_id as string,
        customerName: r.customer_name as string,
        service: r.service_name as string,
        date: r.scheduled_date as string,
        timeSlot: r.time_slot as string,
        address: r.address as string,
        carDetails: r.car_details as string,
        amount: Number(r.amount),
        status: r.status as BookingStatus,
      }));

      const completedIds = mapped.filter(b => b.status === 'Completed').map(b => b.id);
      let ratingMap: Record<string, number> = {};
      if (completedIds.length > 0) {
        const { data: reviews } = await supabase
          .from('reviews')
          .select('booking_id, rating')
          .in('booking_id', completedIds);
        if (reviews) {
          reviews.forEach((r: { booking_id: string; rating: number }) => {
            ratingMap[r.booking_id] = r.rating;
          });
        }
      }
      setBookings(mapped.map(b => ({ ...b, rating: ratingMap[b.id] })));
    }
    setLoading(false);
    setRefreshing(false);
  }, [profile?.id, profile?.email]);

  useEffect(() => { load(); }, [load, refreshKey]);

  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase
      .channel(`bookings-provider-${profile.id}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        setRefreshKey(k => k + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile?.id]);

  const onRefresh = useCallback(() => { setRefreshing(true); load(); }, [load]);

  useEffect(() => {
    if (tabContainerWidth === 0) return;
    const N = FILTERS.length;
    const tabWidth = (tabContainerWidth - 8 - 3 * (N - 1)) / N;
    const idx = FILTERS.findIndex(f => f.key === filter);
    Animated.spring(slideAnim, {
      toValue: idx * (tabWidth + 3),
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  }, [filter, tabContainerWidth]);

  useEffect(() => { setVisibleCount(5); }, [filter, selectedDate, sortNewest]);

  const filtered = useMemo(() => {
    let list = bookings.filter(b => {
      if (filter === 'active') return ACTIVE_STATUSES.includes(b.status);
      if (filter === 'completed') return b.status === 'Completed';
      if (filter === 'cancelled') return b.status === 'Cancelled' || b.status === 'Issue/Delayed';
      return true;
    });
    if (selectedDate) list = list.filter(b => b.date === selectedDate);
    return [...list].sort((a, b) =>
      sortNewest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
  }, [bookings, filter, selectedDate, sortNewest]);

  const { min: calMin, max: calMax } = getCalendarBounds();
  const hasDateFilter = selectedDate !== '';

  function openCalendar() { setSortOpen(false); setPendingDate(selectedDate); setCalendarOpen(true); }
  function applyDate() { setSelectedDate(pendingDate); setCalendarOpen(false); }
  function clearDate() { setSelectedDate(''); setPendingDate(''); setCalendarOpen(false); }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      {/* Header */}
      <View className="px-5 pt-3 pb-4 gap-0.5">
        <Text className="text-[26px] font-black text-ink dark:text-ink-dk">My Jobs</Text>
        <Text className="text-sm text-dim dark:text-dim-dk">{bookings.length} total assignments</Text>
      </View>

      {/* Segmented filter tabs */}
      <View
        onLayout={e => setTabContainerWidth(e.nativeEvent.layout.width)}
        style={{
          flexDirection: 'row', marginHorizontal: 20, marginBottom: 10,
          backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
          borderRadius: 14, padding: 4, gap: 3,
        }}>
        {tabContainerWidth > 0 && (
          <Animated.View style={{
            position: 'absolute',
            top: 4, bottom: 4, left: 4,
            width: (tabContainerWidth - 8 - 3 * (FILTERS.length - 1)) / FILTERS.length,
            borderRadius: 10,
            backgroundColor: isDark ? '#e2e2e2' : '#fff',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.08,
            shadowRadius: 2,
            elevation: 2,
            transform: [{ translateX: slideAnim }],
          }} />
        )}
        {FILTERS.map(f => {
          const isActive = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={{
                flex: 1,
                minHeight: 36,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 4,
              }}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                style={{ fontSize: 12, fontWeight: '700', color: isActive ? '#111827' : dimColor }}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date + Sort row */}
      <View className="px-5 pb-3 flex-row items-center gap-2" style={{ zIndex: 20 }}>
        <Pressable
          onPress={openCalendar}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingHorizontal: 14, height: 36, borderRadius: 20,
            backgroundColor: hasDateFilter ? inkColor : (isDark ? '#2b2b2b' : '#f3f4f6'),
            flex: 1,
          }}>
          <Ionicons name="calendar-outline" size={14} color={hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor} />
          <Text style={{ fontSize: 13, fontWeight: '600', flex: 1, color: hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor }}>
            {hasDateFilter ? formatDate(selectedDate) : 'Filter by Date'}
          </Text>
          <Ionicons name="chevron-down-outline" size={13} color={hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor} />
        </Pressable>

        {hasDateFilter && (
          <Pressable
            onPress={clearDate}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={16} color={dimColor} />
          </Pressable>
        )}

        <View style={{ position: 'relative', zIndex: 30 }}>
          <Pressable
            onPress={() => setSortOpen(v => !v)}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              height: 36, paddingHorizontal: 12, borderRadius: 20,
              backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
            }}>
            <Ionicons name={sortNewest ? 'arrow-down-outline' : 'arrow-up-outline'} size={12} color={dimColor} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: dimColor }}>{sortNewest ? 'Newest' : 'Oldest'}</Text>
            <Ionicons name={sortOpen ? 'chevron-up-outline' : 'chevron-down-outline'} size={12} color={dimColor} />
          </Pressable>

          {sortOpen && (
            <View style={{
              position: 'absolute', top: 42, right: 0, minWidth: 130,
              backgroundColor: isDark ? '#2b2b2b' : '#fff',
              borderRadius: 16, overflow: 'hidden',
              shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.15, shadowRadius: 12, elevation: 8,
              borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
            }}>
              {[{ label: 'Newest', value: true }, { label: 'Oldest', value: false }].map(opt => (
                <Pressable
                  key={opt.label}
                  onPress={() => { setSortNewest(opt.value); setSortOpen(false); }}
                  style={{
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                    paddingHorizontal: 16, paddingVertical: 13,
                    borderBottomWidth: opt.value ? 1 : 0,
                    borderBottomColor: isDark ? '#3a3a3a' : '#f5f5f5',
                    backgroundColor: sortNewest === opt.value ? (isDark ? '#3a3a3a' : '#f9fafb') : 'transparent',
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: sortNewest === opt.value ? '700' : '500', color: inkColor }}>{opt.label}</Text>
                  {sortNewest === opt.value && <Ionicons name="checkmark" size={14} color={inkColor} />}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>

        {loading ? (
          <ActivityIndicator color={inkColor} style={{ marginTop: 40 }} />
        ) : filtered.length === 0 ? (
          <View className="items-center py-16 gap-3">
            <Ionicons name="clipboard-outline" size={48} color="#9ca3af" />
            <Text className="text-base font-bold text-ink dark:text-ink-dk">No jobs found</Text>
            <Text className="text-sm text-dim dark:text-dim-dk">Pull down to refresh</Text>
          </View>
        ) : (
          filtered.slice(0, visibleCount).map(booking => (
            <ScalePressable
              key={booking.id}
              style={{
                backgroundColor: isDark ? '#2b2b2b' : '#fff',
                borderRadius: 20, padding: 16, gap: 12,
                borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
              }}
              onPress={() => router.push(`/job/${booking.id}`)}>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 2, marginRight: 12 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: inkColor }}>{booking.service}</Text>
                  <Text style={{ fontSize: 13, color: dimColor }}>{booking.customerName}</Text>
                </View>
                <StatusBadge status={booking.status} />
              </View>

              <View style={{ flexDirection: 'row', gap: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="calendar-outline" size={12} color={dimColor} />
                  <Text style={{ fontSize: 12, color: dimColor }}>{formatDate(booking.date)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="time-outline" size={12} color={dimColor} />
                  <Text style={{ fontSize: 12, color: dimColor }}>{booking.timeSlot}</Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="location-outline" size={12} color={dimColor} />
                <Text style={{ fontSize: 12, color: dimColor, flex: 1 }} numberOfLines={1}>{booking.address}</Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="car-outline" size={12} color={dimColor} />
                <Text style={{ fontSize: 12, color: dimColor, flex: 1 }} numberOfLines={1}>{booking.carDetails}</Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                {booking.rating ? <StarRow rating={booking.rating} /> : <View />}
                <Text style={{ fontSize: 15, fontWeight: '900', color: inkColor }}>RM {booking.amount.toFixed(0)}</Text>
              </View>
            </ScalePressable>
          ))
        )}
        {filtered.length > visibleCount && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Pressable
              onPress={() => setVisibleCount(v => v + 5)}
              style={{
                flex: 1, paddingVertical: 14, borderRadius: 16,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
                flexDirection: 'row', gap: 6,
              }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: dimColor }}>Load More</Text>
              <Ionicons name="chevron-down-outline" size={14} color={dimColor} />
            </Pressable>
            <Pressable
              onPress={() => setVisibleCount(filtered.length)}
              style={{
                flex: 1, paddingVertical: 14, borderRadius: 16,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
                flexDirection: 'row', gap: 6,
              }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: dimColor }}>Show All</Text>
              <Ionicons name="list-outline" size={14} color={dimColor} />
            </Pressable>
          </View>
        )}
        {filtered.length > 0 && (
          <Text style={{ textAlign: 'center', fontSize: 12, color: dimColor, marginTop: 4 }}>
            Showing {Math.min(visibleCount, filtered.length)} of {filtered.length}
          </Text>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Calendar modal */}
      <Modal visible={calendarOpen} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Select Date</Text>
              <Pressable onPress={() => setCalendarOpen(false)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>
            <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
              <MiniCalendar
                value={pendingDate}
                onChange={setPendingDate}
                minDate={calMin}
                maxDate={calMax}
                accentColor={inkColor}
                textColor={inkColor}
                bgColor={isDark ? '#2b2b2b' : '#f9fafb'}
                mutedColor={dimColor}
              />
            </View>
            <View style={{ flexDirection: 'row', paddingHorizontal: 20, paddingTop: 16, gap: 10 }}>
              <Pressable
                onPress={clearDate}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 16, backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', alignItems: 'center' }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: dimColor }}>Clear</Text>
              </Pressable>
              <Pressable
                onPress={applyDate}
                disabled={!pendingDate}
                style={{ flex: 2, paddingVertical: 14, borderRadius: 16, backgroundColor: pendingDate ? inkColor : (isDark ? '#3a3a3a' : '#e5e7eb'), alignItems: 'center' }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: pendingDate ? (isDark ? '#111827' : '#fff') : dimColor }}>
                  {pendingDate ? `Show ${formatDate(pendingDate)}` : 'Select a date'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
