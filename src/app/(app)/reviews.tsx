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
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';

interface CompletedBooking {
  id: string;
  bookingId: string;
  serviceName: string;
  scheduledDate: string;
  carDetails: string;
  amount: number;
  review: { rating: number; comment: string | null } | null;
}

type FilterTab = 'all' | 'pending' | 'reviewed';

const FILTERS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending Review' },
  { key: 'reviewed', label: 'Reviewed' },
];

function StarRow({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <Ionicons key={i} name={i <= rating ? 'star' : 'star-outline'} size={size}
          color={i <= rating ? '#F59E0B' : '#DDD'} />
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

export default function ReviewsScreen() {
  const { profile } = useAuth();
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [items, setItems] = useState<CompletedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [sortOpen, setSortOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [visibleCount, setVisibleCount] = useState(5);
  const [sortNewest, setSortNewest] = useState(true);
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingDate, setPendingDate] = useState('');

  const load = useCallback(async () => {
    if (!profile?.id) return;
    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, booking_id, service_name, scheduled_date, car_details, amount')
      .eq('user_id', profile.id)
      .eq('status', 'Completed')
      .order('scheduled_date', { ascending: false });

    if (!bookings || bookings.length === 0) {
      setItems([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const ids = bookings.map((b: { id: string }) => b.id);
    const { data: reviews } = await supabase
      .from('reviews')
      .select('booking_id, rating, comment')
      .in('booking_id', ids);

    const reviewMap: Record<string, { rating: number; comment: string | null }> = {};
    (reviews ?? []).forEach((r: { booking_id: string; rating: number; comment: string | null }) => {
      reviewMap[r.booking_id] = { rating: r.rating, comment: r.comment };
    });

    setItems(bookings.map((b: { id: string; booking_id: string; service_name: string; scheduled_date: string; car_details: string; amount: number }) => ({
      id: b.id,
      bookingId: b.booking_id,
      serviceName: b.service_name,
      scheduledDate: b.scheduled_date,
      carDetails: b.car_details,
      amount: Number(b.amount),
      review: reviewMap[b.id] ?? null,
    })));

    setLoading(false);
    setRefreshing(false);
  }, [profile?.id]);

  useEffect(() => { load(); }, [load]);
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
    let list = items.filter(item => {
      if (filter === 'pending') return item.review === null;
      if (filter === 'reviewed') return item.review !== null;
      return true;
    });
    if (selectedDate) list = list.filter(i => i.scheduledDate === selectedDate);
    list = [...list].sort((a, b) =>
      sortNewest
        ? b.scheduledDate.localeCompare(a.scheduledDate)
        : a.scheduledDate.localeCompare(b.scheduledDate)
    );
    return list;
  }, [items, filter, selectedDate, sortNewest]);

  const pendingCount = items.filter(i => i.review === null).length;
  const hasDateFilter = selectedDate !== '';
  const { min: calMin, max: calMax } = getCalendarBounds();

  function openCalendar() {
    setSortOpen(false);
    setPendingDate(selectedDate);
    setCalendarOpen(true);
  }
  function applyDate() { setSelectedDate(pendingDate); setCalendarOpen(false); }
  function clearDate() { setSelectedDate(''); setPendingDate(''); setCalendarOpen(false); }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      {/* Header */}
      <View className="px-5 pt-3 pb-4 gap-0.5">
        <Text className="text-[26px] font-black text-ink dark:text-ink-dk">Reviews</Text>
        <Text className="text-sm text-dim dark:text-dim-dk">
          {pendingCount > 0 ? `${pendingCount} booking${pendingCount > 1 ? 's' : ''} awaiting your review` : 'All bookings reviewed'}
        </Text>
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
        {FILTERS.map(tab => {
          const isActive = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setFilter(tab.key)}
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
                minimumFontScale={0.72}
                style={{ fontSize: 12, fontWeight: '700', color: isActive ? '#111827' : dimColor }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date + Sort row */}
      <View className="px-5 pb-3 flex-row items-center gap-2" style={{ zIndex: 20 }}>

        {/* Date filter */}
        <Pressable
          onPress={openCalendar}
          style={{
            flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingHorizontal: 14, height: 36, borderRadius: 20, flex: 1,
            backgroundColor: hasDateFilter ? inkColor : (isDark ? '#2b2b2b' : '#f3f4f6'),
          }}>
          <Ionicons name="calendar-outline" size={14}
            color={hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor} />
          <Text style={{ fontSize: 13, fontWeight: '600', flex: 1,
            color: hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor }}>
            {hasDateFilter ? formatDate(selectedDate) : 'Filter by Date'}
          </Text>
          <Ionicons name="chevron-down-outline" size={13}
            color={hasDateFilter ? (isDark ? '#111827' : '#fff') : dimColor} />
        </Pressable>

        {hasDateFilter && (
          <Pressable onPress={clearDate} style={{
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
            <Ionicons name={sortNewest ? 'arrow-down-outline' : 'arrow-up-outline'} size={12} color={dimColor} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: dimColor }}>
              {sortNewest ? 'Newest' : 'Oldest'}
            </Text>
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
                  <Text style={{ fontSize: 14, fontWeight: sortNewest === opt.value ? '700' : '500', color: inkColor }}>
                    {opt.label}
                  </Text>
                  {sortNewest === opt.value && <Ionicons name="checkmark" size={14} color={inkColor} />}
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
          <View className="items-center py-16 gap-3">
            <Ionicons name="star-outline" size={52} color="#9ca3af" />
            <Text className="text-base font-bold text-ink dark:text-ink-dk">
              {filter === 'pending' ? 'No pending reviews' : filter === 'reviewed' ? 'No reviews yet' : 'No completed bookings'}
            </Text>
            <Text className="text-sm text-dim dark:text-dim-dk text-center">
              {filter === 'all' && !hasDateFilter ? 'Complete a booking to leave a review' : 'No results match this filter'}
            </Text>
          </View>
        ) : (
          filtered.slice(0, visibleCount).map(item => (
            <ScalePressable
              key={item.id}
              className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3"
              onPress={() => router.push(`/booking/${item.id}`)}>

              <View className="flex-row justify-between items-start">
                <View className="flex-1 mr-3 gap-0.5">
                  <Text className="text-[16px] font-bold text-ink dark:text-ink-dk">{item.serviceName}</Text>
                  <Text className="text-xs text-dim dark:text-dim-dk font-semibold">#{item.bookingId}</Text>
                </View>
                <Text className="text-base font-black text-ink dark:text-ink-dk">RM {item.amount.toFixed(0)}</Text>
              </View>

              <View style={{ flexDirection: 'row', gap: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="calendar-outline" size={12} color={dimColor} />
                  <Text className="text-xs text-dim dark:text-dim-dk">{formatDate(item.scheduledDate)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                  <Ionicons name="car-outline" size={12} color={dimColor} />
                  <Text className="text-xs text-dim dark:text-dim-dk flex-1" numberOfLines={1}>{item.carDetails}</Text>
                </View>
              </View>

              {item.review ? (
                <View style={{ gap: 6 }}>
                  <View className="h-px bg-muted dark:bg-muted-dk" />
                  <StarRow rating={item.review.rating} />
                  {item.review.comment ? (
                    <Text className="text-sm text-dim dark:text-dim-dk italic" numberOfLines={2}>
                      "{item.review.comment}"
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="checkmark-circle" size={13} color="#28A745" />
                    <Text className="text-xs font-semibold text-[#28A745]">Review submitted</Text>
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="star-outline" size={13} color="#F59E0B" />
                    <Text className="text-xs font-semibold text-[#856404]">Awaiting your review</Text>
                  </View>
                  <View style={{
                    backgroundColor: isDark ? '#e2e2e2' : '#111827',
                    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
                  }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#111827' : '#fff' }}>
                      Leave Review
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
            borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 32,
          }}>
            <View style={{
              flexDirection: 'row', alignItems: 'center',
              paddingHorizontal: 20, paddingVertical: 16,
              borderBottomWidth: 1, borderBottomColor: isDark ? '#3a3a3a' : '#f0f0f0',
            }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: inkColor }}>Select Date</Text>
              <Pressable onPress={() => setCalendarOpen(false)} style={{
                width: 32, height: 32, borderRadius: 16,
                backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6',
                alignItems: 'center', justifyContent: 'center',
              }}>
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
              <Pressable onPress={clearDate} style={{
                flex: 1, paddingVertical: 14, borderRadius: 16,
                backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', alignItems: 'center',
              }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: dimColor }}>Clear</Text>
              </Pressable>
              <Pressable onPress={applyDate} disabled={!pendingDate} style={{
                flex: 2, paddingVertical: 14, borderRadius: 16, alignItems: 'center',
                backgroundColor: pendingDate ? inkColor : (isDark ? '#3a3a3a' : '#e5e7eb'),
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
