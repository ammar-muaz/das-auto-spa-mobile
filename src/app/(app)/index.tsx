import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { formatDate } from '@/lib/format-date';
import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { ScreenScrollView } from '@/components/screen-scroll-view';
import { StatusBadge } from '@/components/status-badge';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';
import { BookingRow, Service } from '@/types';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = SCREEN_W - 40;


const WHY_US = [
  { icon: 'home-outline',             title: 'Doorstep Service',   desc: 'No need to drive anywhere — we come to you' },
  { icon: 'shield-checkmark-outline', title: 'Certified Washers',  desc: 'Professional, trained and verified staff'   },
  { icon: 'leaf-outline',             title: 'Eco-Friendly',       desc: 'Water-efficient methods and safe products'  },
  { icon: 'time-outline',             title: 'Flexible Scheduling',desc: 'Book any time slot that fits your day'      },
];

function getServiceIcon(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('exterior') || n.includes('wash')) return 'water-outline';
  if (n.includes('interior') || n.includes('clean')) return 'sparkles-outline';
  if (n.includes('detail') || n.includes('full')) return 'car-sport-outline';
  if (n.includes('premium') || n.includes('elite')) return 'diamond-outline';
  if (n.includes('polish') || n.includes('wax')) return 'color-palette-outline';
  if (n.includes('engine')) return 'construct-outline';
  return 'car-outline';
}

const BOOK_STEPS = [
  { icon: 'car-sport-outline', label: 'Car Details'     },
  { icon: 'sparkles-outline',  label: 'Service'         },
  { icon: 'calendar-outline',  label: 'Date & Location' },
  { icon: 'card-outline',      label: 'Payment'         },
];

export default function HomeScreen() {
  const { profile } = useAuth();
  const router     = useRouter();
  const isDark     = useColorScheme() === 'dark';
  const dimColor   = isDark ? '#b8b8b8' : '#717182';
  const inkColor   = isDark ? '#e2e2e2' : '#111827';
  const surfaceColor = isDark ? '#2b2b2b' : '#fff';

  const [services,       setServices]       = useState<Service[]>([]);
  const [activeBooking,  setActiveBooking]  = useState<BookingRow | null>(null);
  const [loading,        setLoading]        = useState(true);
  const [refreshing,     setRefreshing]     = useState(false);
  const [activeIdx,  setActiveIdx]  = useState(0);

  const flatListRef = useRef<FlatList>(null);

  const fetchData = useCallback(async () => {
    const [{ data: svcData }, { data: bkData }] = await Promise.all([
      supabase.from('services').select('*').eq('is_active', true).order('price'),
      supabase
        .from('bookings')
        .select('*')
        .eq('user_id', profile?.id ?? '')
        .not('status', 'in', '("Completed","Cancelled")')
        .order('scheduled_date', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);
    if (svcData) setServices(svcData as Service[]);
    setActiveBooking((bkData as BookingRow) ?? null);
    setLoading(false);
  }, [profile?.id]);

  async function onRefresh() {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }

  useEffect(() => {
    if (profile?.id) fetchData();
  }, [fetchData, profile?.id]);

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>

      <AppNavBar />

      <ScreenScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>

        {/* Hero Banner */}
        <Pressable
          onPress={() => router.push('/book/car')}
          className="active:opacity-90"
          style={{ backgroundColor: isDark ? '#1C1C1E' : '#111111', borderRadius: 24, padding: 28, overflow: 'hidden' }}>

          {/* Decorative icon */}
          <View style={{ position: 'absolute', right: -10, bottom: -10, opacity: 0.06 }}>
            <Ionicons name="car-sport-outline" size={160} color="#fff" />
          </View>

          <Text style={{ fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.4)', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>
            Premium · Doorstep
          </Text>
          <Text style={{ fontSize: 28, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.8, lineHeight: 34, marginBottom: 10 }}>
            Your Car,{'\n'}Cleaned at Home.
          </Text>
          <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)' }}>
            We come to you — anywhere, anytime
          </Text>
        </Pressable>

        {/* Active / upcoming booking widget */}
        {activeBooking && (
          <Pressable
            onPress={() => router.push(`/booking/${activeBooking.id}`)}
            className="active:opacity-90"
            style={{
              backgroundColor: surfaceColor,
              borderRadius: 20, padding: 16,
              borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
              gap: 12,
            }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: dimColor, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                Active Booking
              </Text>
              <StatusBadge status={activeBooking.status} />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: inkColor }}>{activeBooking.service_name}</Text>
              <Text style={{ fontSize: 13, color: dimColor }}>{activeBooking.car_details}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="calendar-outline" size={13} color={dimColor} />
                <Text style={{ fontSize: 12, color: dimColor }}>
                  {formatDate(activeBooking.scheduled_date)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="time-outline" size={13} color={dimColor} />
                <Text style={{ fontSize: 12, color: dimColor }}>{activeBooking.time_slot}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="location-outline" size={13} color={dimColor} />
                <Text style={{ fontSize: 12, color: dimColor, maxWidth: 200 }} numberOfLines={1}>{activeBooking.address}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: inkColor }}>View Details</Text>
                <Ionicons name="chevron-forward" size={13} color={inkColor} />
              </View>
            </View>
          </Pressable>
        )}

        {/* Services Carousel */}
        <View style={{ gap: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: inkColor }}>Our Services</Text>
          {loading ? (
            <ActivityIndicator color={inkColor} style={{ marginTop: 16 }} />
          ) : (
            <>
              <FlatList
                ref={flatListRef}
                data={services}
                keyExtractor={item => item.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onMomentumScrollEnd={e => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / CARD_W);
                  setActiveIdx(idx);
                }}
                renderItem={({ item, index }) => (
                  <Pressable
                    onPress={() => router.push('/book/car')}
                    className="active:opacity-90"
                    style={{
                      width: CARD_W,
                      backgroundColor: isDark ? '#1C1C1E' : '#111111',
                      borderRadius: 24,
                      padding: 22,
                      overflow: 'hidden',
                    }}
                  >
                    {/* Decorative background icon */}
                    <View style={{ position: 'absolute', right: -16, top: -16, opacity: 0.055 }}>
                      <Ionicons name={getServiceIcon(item.name) as any} size={150} color="#fff" />
                    </View>

                    {/* Badge row */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                      {index === 0 ? (
                        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                          <Text style={{ fontSize: 10, fontWeight: '800', color: '#000', letterSpacing: 0.8, textTransform: 'uppercase' }}>Most Popular</Text>
                        </View>
                      ) : (
                        <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.45)', letterSpacing: 0.8, textTransform: 'uppercase' }}>Service {index + 1}</Text>
                        </View>
                      )}
                    </View>

                    {/* Name */}
                    <Text style={{ fontSize: 22, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.5, marginBottom: 8 }}>
                      {item.name}
                    </Text>

                    {/* Description */}
                    <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', lineHeight: 19, marginBottom: 22 }}>
                      {item.description}
                    </Text>

                    {/* Divider */}
                    <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.07)', marginBottom: 18 }} />

                    {/* Price + duration row */}
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 }}>
                      <View>
                        <Text style={{ fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.35)', marginBottom: 2, letterSpacing: 0.5 }}>STARTING FROM</Text>
                        <Text style={{ fontSize: 32, fontWeight: '900', color: '#FFFFFF', letterSpacing: -1 }}>
                          RM {item.price.toFixed(0)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 4 }}>
                        <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.45)" />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.5)' }}>{item.duration}</Text>
                      </View>
                    </View>

                    {/* Book button */}
                    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: '#000000' }}>Book This Service</Text>
                      <Ionicons name="arrow-forward" size={14} color="#000000" />
                    </View>
                  </Pressable>
                )}
              />
              {services.length > 1 && (
                <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
                  {services.map((_, i) => (
                    <View key={i} style={{ height: 6, borderRadius: 3, width: i === activeIdx ? 18 : 6, backgroundColor: i === activeIdx ? inkColor : (isDark ? '#4a4a4a' : '#d1d5db') }} />
                  ))}
                </View>
              )}
            </>
          )}
        </View>

        {/* How to Book preview */}
        <View style={{ backgroundColor: surfaceColor, borderRadius: 20, padding: 20, gap: 20, borderWidth: 1, borderColor: isDark ? '#2b2b2b' : '#EBEBEB' }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: inkColor }}>How It Works</Text>
            <Text style={{ fontSize: 13, color: dimColor }}>Get your car washed without leaving home</Text>
          </View>

          <View style={{ gap: 0 }}>
            {BOOK_STEPS.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
                <View style={{ alignItems: 'center', width: 36 }}>
                  <View style={{
                    width: 36, height: 36, borderRadius: 10,
                    backgroundColor: isDark ? '#2b2b2b' : '#F4F4F4',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: inkColor }}>{i + 1}</Text>
                  </View>
                  {i < BOOK_STEPS.length - 1 && (
                    <View style={{ width: 1, height: 28, backgroundColor: isDark ? '#3a3a3a' : '#E8E8E8', marginTop: 4 }} />
                  )}
                </View>
                <View style={{ flex: 1, paddingTop: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name={s.icon as any} size={16} color={dimColor} />
                    <Text style={{ fontSize: 14, fontWeight: '600', color: inkColor }}>{s.label}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => router.push('/book/car')}
            className="active:opacity-75"
            style={{ backgroundColor: inkColor, borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#111827' : '#fff' }}>Book a Service</Text>
          </Pressable>
        </View>

        {/* Why Choose Das Auto Spa */}
        <View style={{ gap: 14 }}>
          <View>
            <Text style={{ fontSize: 18, fontWeight: '700', color: inkColor }}>Why Choose Das Auto Spa</Text>
            <Text style={{ fontSize: 13, color: dimColor, marginTop: 2 }}>The smarter way to keep your car clean</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {WHY_US.map((item, i) => (
              <View key={i} style={{ width: (CARD_W - 10) / 2, backgroundColor: surfaceColor, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={item.icon as any} size={20} color={inkColor} />
                </View>
                <View style={{ gap: 3 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: inkColor }}>{item.title}</Text>
                  <Text style={{ fontSize: 11, color: dimColor, lineHeight: 16 }}>{item.desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* CTA Banner */}
        <Pressable
          onPress={() => router.push('/book/car')}
          className="active:opacity-90"
          style={{ backgroundColor: isDark ? '#e2e2e2' : '#111827', borderRadius: 20, paddingVertical: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: isDark ? '#111827' : '#fff' }}>Ready for a Spotless Ride?</Text>
            <Text style={{ fontSize: 12, color: isDark ? '#555' : '#b8b8b8', lineHeight: 17 }}>Book your wash in under 2 minutes. We'll handle the rest.</Text>
          </View>
          <View style={{ backgroundColor: isDark ? '#111827' : '#fff', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: isDark ? '#e2e2e2' : '#111827' }}>Book Now</Text>
          </View>
        </Pressable>

        <View style={{ height: 8 }} />
      </ScreenScrollView>
    </SafeAreaView>
  );
}
