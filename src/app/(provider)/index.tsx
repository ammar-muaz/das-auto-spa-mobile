import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { formatDate } from '@/lib/format-date';
import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { StatusBadge } from '@/components/status-badge';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';

const { width: SCREEN_W } = Dimensions.get('window');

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
}

const TODAY = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();

const ACTIVE_STATUSES: BookingStatus[] = ['Assigned', 'Confirmed', 'En Route', 'In Progress', 'Completion Pending'];



export default function ProviderHome() {
  const router = useRouter();
  const { profile } = useAuth();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const surfaceColor = isDark ? '#2b2b2b' : '#fff';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'today' | 'active'>('today');
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const tabSlideAnim = useRef(new Animated.Value(0)).current;
  const [tabContainerWidth, setTabContainerWidth] = useState(0);

  useEffect(() => {
    if (tabContainerWidth === 0) return;
    const tabWidth = (tabContainerWidth - 8 - 4) / 2;
    Animated.spring(tabSlideAnim, {
      toValue: tab === 'today' ? 0 : tabWidth + 4,
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  }, [tab, tabContainerWidth]);

  const load = useCallback(async () => {
    if (!profile?.id || !profile?.email) return;
    const { data } = await supabase
      .from('bookings')
      .select('id, booking_id, customer_name, service_name, scheduled_date, time_slot, address, car_details, amount, status')
      .or(`assigned_provider_id.eq.${profile.id},assigned_to.ilike.${profile.email}`)
      .order('created_at', { ascending: false });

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
      setBookings(mapped);

      const completedIds = mapped.filter(b => b.status === 'Completed').map(b => b.id);
      if (completedIds.length > 0) {
        const { data: reviews } = await supabase
          .from('reviews')
          .select('rating')
          .in('booking_id', completedIds);
        if (reviews && reviews.length > 0) {
          const sum = reviews.reduce((acc: number, r: { rating: number }) => acc + r.rating, 0);
          setAvgRating(Math.round((sum / reviews.length) * 10) / 10);
        }
      }
    }
    setLoading(false);
    setRefreshing(false);
  }, [profile?.id, profile?.email]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const todayJobs      = bookings.filter(b => b.date === TODAY);
  const activeJobs     = bookings.filter(b => ACTIVE_STATUSES.includes(b.status));
  const totalCompleted = bookings.filter(b => b.status === 'Completed').length;
  const inProgressCount = activeJobs.length;
  const displayed      = tab === 'today' ? todayJobs : activeJobs;
  const firstName      = profile?.fullName?.split(' ')[0] ?? 'Provider';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 16 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>

        {/* Greeting */}
        <View>
          <Text style={{ fontSize: 22, fontWeight: '900', color: inkColor }}>
            Good day, {firstName}
          </Text>
          <Text style={{ fontSize: 14, color: dimColor, marginTop: 2 }}>Here's your overview for today</Text>
        </View>

        {/* Stats — 2×2 grid */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: surfaceColor, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: dimColor }}>Today's Jobs</Text>
                <Ionicons name="calendar-outline" size={15} color={dimColor} />
              </View>
              <Text style={{ fontSize: 28, fontWeight: '900', color: inkColor, marginTop: 8 }}>{todayJobs.length}</Text>
              <Text style={{ fontSize: 11, color: dimColor, marginTop: 2 }}>Scheduled for today</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: surfaceColor, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: dimColor }}>In Progress</Text>
                <Ionicons name="time-outline" size={15} color={dimColor} />
              </View>
              <Text style={{ fontSize: 28, fontWeight: '900', color: inkColor, marginTop: 8 }}>{inProgressCount}</Text>
              <Text style={{ fontSize: 11, color: dimColor, marginTop: 2 }}>Currently active jobs</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: surfaceColor, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: dimColor }}>Completed</Text>
                <Ionicons name="checkmark-circle-outline" size={15} color={dimColor} />
              </View>
              <Text style={{ fontSize: 28, fontWeight: '900', color: inkColor, marginTop: 8 }}>{totalCompleted}</Text>
              <Text style={{ fontSize: 11, color: dimColor, marginTop: 2 }}>Total jobs finished</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: surfaceColor, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: dimColor }}>My Rating</Text>
                <Ionicons name="star-outline" size={15} color={dimColor} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 8 }}>
                <Text style={{ fontSize: 28, fontWeight: '900', color: inkColor }}>{avgRating ?? '—'}</Text>
                {avgRating && <Text style={{ fontSize: 13, fontWeight: '700', color: dimColor }}>/5</Text>}
              </View>
              <Text style={{ fontSize: 11, color: dimColor, marginTop: 2 }}>Based on reviews</Text>
            </View>
          </View>
        </View>

        {/* Tab switcher */}
        <View
          onLayout={e => setTabContainerWidth(e.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', borderRadius: 16, padding: 4, gap: 4 }}>
          {tabContainerWidth > 0 && (
            <Animated.View style={{
              position: 'absolute',
              top: 4, bottom: 4, left: 4,
              width: (tabContainerWidth - 8 - 4) / 2,
              borderRadius: 12,
              backgroundColor: inkColor,
              transform: [{ translateX: tabSlideAnim }],
            }} />
          )}
          <Pressable
            onPress={() => setTab('today')}
            style={{ flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: tab === 'today' ? (isDark ? '#111827' : '#fff') : dimColor }}>
              Today ({todayJobs.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('active')}
            style={{ flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: tab === 'active' ? (isDark ? '#111827' : '#fff') : dimColor }}>
              Active ({activeJobs.length})
            </Text>
          </Pressable>
        </View>

        {/* Job list */}
        {loading ? (
          <ActivityIndicator color={inkColor} style={{ marginTop: 32 }} />
        ) : displayed.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 64, gap: 10 }}>
            <Ionicons name={tab === 'today' ? 'calendar-outline' : 'checkmark-circle-outline'} size={48} color="#9ca3af" />
            <Text style={{ fontSize: 16, fontWeight: '700', color: inkColor }}>
              {tab === 'today' ? 'No jobs today' : 'No active jobs'}
            </Text>
            <Text style={{ fontSize: 13, color: dimColor }}>Pull down to refresh</Text>
          </View>
        ) : (
          displayed.map(booking => (
            <ScalePressable
              key={booking.id}
              style={{ backgroundColor: surfaceColor, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}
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

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, marginRight: 12 }}>
                  <Ionicons name="car-outline" size={12} color={dimColor} />
                  <Text style={{ fontSize: 12, color: dimColor, flex: 1 }} numberOfLines={1}>{booking.carDetails}</Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '900', color: inkColor }}>RM {booking.amount.toFixed(0)}</Text>
              </View>
            </ScalePressable>
          ))
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}
