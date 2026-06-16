import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { formatDate } from '@/lib/format-date';
import { MiniCalendar } from '@/components/mini-calendar';
import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { ScreenScrollView } from '@/components/screen-scroll-view';
import { StatusBadge } from '@/components/status-badge';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';
import { BookingRow, BookingStatus } from '@/types';

const FILTER_TABS: { label: string; statuses: BookingStatus[] | 'all' }[] = [
  { label: 'All', statuses: 'all' },
  { label: 'Active', statuses: ['Pending', 'Confirmed', 'Assigned', 'En Route', 'In Progress', 'Completion Pending'] },
  { label: 'Completed', statuses: ['Completed'] },
  { label: 'Cancelled', statuses: ['Cancelled', 'Issue/Delayed'] },
];


function getCalendarBounds() {
  const min = new Date();
  min.setFullYear(min.getFullYear() - 2);
  min.setHours(0, 0, 0, 0);
  const max = new Date();
  max.setFullYear(max.getFullYear() + 1);
  max.setHours(0, 0, 0, 0);
  return { min, max };
}

export default function BookingsScreen() {
  const { profile } = useAuth();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingDate, setPendingDate] = useState<string>('');
  const [sortNewest, setSortNewest] = useState(true);
  const [sortOpen, setSortOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [visibleCount, setVisibleCount] = useState(5);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchBookings = useCallback(async () => {
    const { data } = await supabase
      .from('bookings')
      .select('*')
      .eq('user_id', profile?.id ?? '')
      .order('scheduled_date', { ascending: false });
    if (data) setBookings(data as BookingRow[]);
    setLoading(false);
  }, [profile?.id]);

  async function onRefresh() {
    setRefreshing(true);
    await fetchBookings();
    setRefreshing(false);
  }

  useEffect(() => {
    if (profile?.id) fetchBookings();
  }, [fetchBookings, profile?.id, refreshKey]);

  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase
      .channel(`bookings-customer-${profile.id}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `user_id=eq.${profile.id}` }, () => {
        setRefreshKey(k => k + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile?.id]);

  useEffect(() => {
    if (tabContainerWidth === 0) return;
    const N = FILTER_TABS.length;
    const tabWidth = (tabContainerWidth - 8 - 3 * (N - 1)) / N;
    Animated.spring(slideAnim, {
      toValue: activeFilter * (tabWidth + 3),
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  }, [activeFilter, tabContainerWidth]);

  useEffect(() => { setVisibleCount(5); }, [activeFilter, selectedDate, sortNewest]);

  const filter = FILTER_TABS[activeFilter];
  const filtered = useMemo(() => {
    let list = filter.statuses === 'all'
      ? bookings
      : bookings.filter(b => (filter.statuses as BookingStatus[]).includes(b.status));
    if (selectedDate) {
      list = list.filter(b => b.scheduled_date === selectedDate);
    }
    list = [...list].sort((a, b) =>
      sortNewest
        ? b.scheduled_date.localeCompare(a.scheduled_date)
        : a.scheduled_date.localeCompare(b.scheduled_date)
    );
    return list;
  }, [bookings, filter, selectedDate, sortNewest]);

  const { min: calMin, max: calMax } = getCalendarBounds();

  function openCalendar() {
    setSortOpen(false);
    setPendingDate(selectedDate);
    setCalendarOpen(true);
  }

  function applyDate() {
    setSelectedDate(pendingDate);
    setCalendarOpen(false);
  }

  function clearDate() {
    setSelectedDate('');
    setPendingDate('');
    setCalendarOpen(false);
  }

  const hasDateFilter = selectedDate !== '';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      {/* Header */}
      <View className="flex-row justify-between items-center px-5 pt-3 pb-4">
        <Text className="text-[26px] font-black text-ink dark:text-ink-dk">My Bookings</Text>
        <Pressable
          className="bg-ink dark:bg-ink-dk px-4 py-2 rounded-full active:opacity-75"
          onPress={() => router.push('/book/car')}>
          <Text className="text-canvas dark:text-canvas-dk font-bold text-sm">+ Book</Text>
        </Pressable>
      </View>

      {/* Status tabs */}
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
            width: (tabContainerWidth - 8 - 3 * (FILTER_TABS.length - 1)) / FILTER_TABS.length,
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
        {FILTER_TABS.map((tab, i) => {
          const isActive = activeFilter === i;
          return (
            <Pressable
              key={i}
              onPress={() => setActiveFilter(i)}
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
                {tab.label}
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
          <Ionicons
            name="calendar-outline"
            size={14}
            color={hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor}
          />
          <Text style={{
            fontSize: 13, fontWeight: '600', flex: 1,
            color: hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor,
          }}>
            {hasDateFilter ? formatDate(selectedDate) : 'Filter by Date'}
          </Text>
          {hasDateFilter && (
            <Ionicons name="chevron-down-outline" size={13} color={isDark ? '#111827' : '#fff'} />
          )}
          {!hasDateFilter && (
            <Ionicons name="chevron-down-outline" size={13} color={dimColor} />
          )}
        </Pressable>

        {hasDateFilter && (
          <Pressable
            onPress={clearDate}
            style={{
              width: 36, height: 36, borderRadius: 18,
              backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6',
              alignItems: 'center', justifyContent: 'center',
            }}>
            <Ionicons name="close" size={16} color={dimColor} />
          </Pressable>
        )}

        {/* Sort dropdown */}
        <View style={{ position: 'relative', zIndex: 30 }}>
          <Pressable
            onPress={() => setSortOpen(v => !v)}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              height: 36, paddingHorizontal: 12, borderRadius: 20,
              backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
            }}>
            <Ionicons
              name={sortNewest ? 'arrow-down-outline' : 'arrow-up-outline'}
              size={12}
              color={dimColor}
            />
            <Text style={{ fontSize: 12, fontWeight: '700', color: dimColor }}>
              {sortNewest ? 'Newest' : 'Oldest'}
            </Text>
            <Ionicons
              name={sortOpen ? 'chevron-up-outline' : 'chevron-down-outline'}
              size={12}
              color={dimColor}
            />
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
                  <Text style={{
                    fontSize: 14, fontWeight: sortNewest === opt.value ? '700' : '500',
                    color: inkColor,
                  }}>
                    {opt.label}
                  </Text>
                  {sortNewest === opt.value && (
                    <Ionicons name="checkmark" size={14} color={inkColor} />
                  )}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>

      <ScreenScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {loading ? (
          <ActivityIndicator color={inkColor} style={{ marginTop: 40 }} />
        ) : filtered.length === 0 ? (
          <View className="items-center pt-[60px] gap-3">
            <Ionicons name="clipboard-outline" size={56} color="#9ca3af" />
            <Text className="text-xl font-bold text-ink dark:text-ink-dk">No bookings found</Text>
            <Text className="text-sm text-dim dark:text-dim-dk text-center">
              {activeFilter === 0 && !hasDateFilter ? 'Book your first car wash!' : 'No bookings match this filter'}
            </Text>
            {activeFilter === 0 && !hasDateFilter && (
              <ScalePressable
                style={{ marginTop: 8, backgroundColor: isDark ? '#e2e2e2' : '#111827', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 16 }}
                onPress={() => router.push('/book/car')}>
                <Text style={{ color: isDark ? '#111827' : '#fff', fontWeight: '700', fontSize: 15 }}>Book a Service</Text>
              </ScalePressable>
            )}
          </View>
        ) : (
          filtered.slice(0, visibleCount).map(booking => (
            <ScalePressable
              key={booking.id}
              className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-2"
              onPress={() => router.push(`/booking/${booking.id}`)}>
              <View className="flex-row justify-between items-center">
                <View className="flex-row items-center gap-2">
                  <Text className="text-xs text-dim dark:text-dim-dk font-semibold">#{booking.booking_id}</Text>
                  <StatusBadge status={booking.status} />
                </View>
                <Text className="text-lg font-black text-ink dark:text-ink-dk">RM {booking.amount.toFixed(0)}</Text>
              </View>

              <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">{booking.service_name}</Text>

              <View className="flex-row gap-4">
                <View className="flex-row items-center gap-1 flex-1">
                  <Ionicons name="calendar-outline" size={12} color={dimColor} />
                  <Text className="text-xs text-dim dark:text-dim-dk flex-1">{formatDate(booking.scheduled_date)}</Text>
                </View>
                <View className="flex-row items-center gap-1 flex-1">
                  <Ionicons name="time-outline" size={12} color={dimColor} />
                  <Text className="text-xs text-dim dark:text-dim-dk flex-1">{booking.time_slot}</Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1">
                <Ionicons name="location-outline" size={12} color={dimColor} />
                <Text className="text-xs text-dim dark:text-dim-dk flex-1" numberOfLines={1}>{booking.address}</Text>
              </View>

              <View className="flex-row items-center gap-1">
                <Ionicons name="car-outline" size={12} color={dimColor} />
                <Text className="text-xs text-dim dark:text-dim-dk flex-1" numberOfLines={1}>{booking.car_details}</Text>
              </View>

              {booking.payment_method && (
                <View className="flex-row items-center justify-between mt-1">
                  <View className="flex-row items-center gap-1">
                    <Ionicons
                      name={booking.payment_method === 'cash' ? 'cash-outline' : 'business-outline'}
                      size={12}
                      color={dimColor}
                    />
                    <Text className="text-xs text-dim dark:text-dim-dk">
                      {booking.payment_method === 'cash' ? 'Cash' : 'Online Banking'}
                    </Text>
                  </View>
                  <View className={`px-2.5 py-0.5 rounded-full ${booking.payment_status === 'Paid' ? 'bg-[#D4EDDA]' : 'bg-[#FFF3CD]'}`}>
                    <Text className={`text-[11px] font-bold ${booking.payment_status === 'Paid' ? 'text-[#155724]' : 'text-[#856404]'}`}>
                      {booking.payment_status ?? 'Unpaid'}
                    </Text>
                  </View>
                </View>
              )}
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
      </ScreenScrollView>

      {/* Calendar modal */}
      <Modal visible={calendarOpen} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{
            backgroundColor: isDark ? '#1a1a1a' : '#fff',
            borderTopLeftRadius: 24, borderTopRightRadius: 24,
            paddingBottom: 32,
          }}>
            {/* Modal header */}
            <View style={{
              flexDirection: 'row', alignItems: 'center',
              paddingHorizontal: 20, paddingVertical: 16,
              borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0',
            }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>
                Select Date
              </Text>
              <Pressable
                onPress={() => setCalendarOpen(false)}
                style={{
                  width: 32, height: 32, borderRadius: 16,
                  backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                <Ionicons name="close" size={16} color={dimColor} />
              </Pressable>
            </View>

            {/* Calendar */}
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

            {/* Actions */}
            <View style={{ flexDirection: 'row', paddingHorizontal: 20, paddingTop: 16, gap: 10 }}>
              <Pressable
                onPress={clearDate}
                style={{
                  flex: 1, paddingVertical: 14, borderRadius: 16,
                  backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
                  alignItems: 'center',
                }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: dimColor }}>Clear</Text>
              </Pressable>
              <Pressable
                onPress={applyDate}
                disabled={!pendingDate}
                style={{
                  flex: 2, paddingVertical: 14, borderRadius: 16,
                  backgroundColor: pendingDate ? inkColor : (isDark ? '#3a3a3a' : '#e5e7eb'),
                  alignItems: 'center',
                }}>
                <Text style={{
                  fontSize: 15, fontWeight: '700',
                  color: pendingDate ? (isDark ? '#111827' : '#fff') : dimColor,
                }}>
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
