import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
export const ONBOARDING_KEY = '@das_auto_spa:onboarding_seen';
type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const CX = 110, CY = 110, R = 80;
const ORBIT_ANGLES = [0, 72, 144, 216, 288];

function BookGraphic(_: { isActive: boolean }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {/* Phone card */}
        <View style={{
          width: 164, height: 210, borderRadius: 30,
          backgroundColor: '#0A0A0A',
          padding: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 14 },
          shadowOpacity: 0.22,
          shadowRadius: 28,
          elevation: 16,
        }}>
          {/* Status bar dots */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <View style={{ width: 30, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)' }} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)' }} />
          </View>

          {/* Service chip */}
          <View style={{ backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start', marginBottom: 10 }}>
            <Text style={{ fontSize: 9, color: 'rgba(255,255,255,0.55)', fontWeight: '700', letterSpacing: 0.8 }}>EXTERIOR WASH</Text>
          </View>

          {/* Price */}
          <Text style={{ fontSize: 30, fontWeight: '900', color: '#FFFFFF', letterSpacing: -1, marginBottom: 14 }}>RM 45</Text>

          {/* Time row */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 20 }}>
            <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.38)" />
            <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.38)', fontWeight: '500' }}>Today, 2:30 PM</Text>
          </View>

          {/* Book button */}
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 13, paddingVertical: 11, alignItems: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#0A0A0A' }}>Book Now</Text>
          </View>
        </View>

        {/* Floating chip — top right */}
        <View style={{
          position: 'absolute', top: -18, right: -28,
          backgroundColor: '#F4F4F4', borderRadius: 14,
          paddingHorizontal: 10, paddingVertical: 7,
          flexDirection: 'row', alignItems: 'center', gap: 5,
          shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 8, elevation: 4,
        }}>
          <Ionicons name="checkmark-circle" size={14} color="#0A0A0A" />
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0A0A0A' }}>Confirmed</Text>
        </View>

        {/* Floating chip — bottom left */}
        <View style={{
          position: 'absolute', bottom: -16, left: -26,
          backgroundColor: '#F4F4F4', borderRadius: 14,
          paddingHorizontal: 10, paddingVertical: 7,
          flexDirection: 'row', alignItems: 'center', gap: 5,
          shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 8, elevation: 4,
        }}>
          <Ionicons name="flash" size={14} color="#0A0A0A" />
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0A0A0A' }}>2 mins</Text>
        </View>
      </View>
    </View>
  );
}

function TrackGraphic(_: { isActive: boolean }) {
  const stops: { icon: IoniconName; label: string; sub?: string; active: boolean }[] = [
    { icon: 'home-outline', label: 'Your Location',   active: false },
    { icon: 'car-outline',  label: 'Washer En Route', sub: '5 mins away', active: true },
    { icon: 'location',     label: 'Arrival Point',   active: false },
  ];
  return (
    <View style={{ alignItems: 'flex-start', justifyContent: 'center', flex: 1, paddingHorizontal: 48 }}>
      {stops.map((s, i) => (
        <View key={i} style={{ alignItems: 'flex-start' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginLeft: s.active ? 20 : 0 }}>
            <View style={{
              width: s.active ? 60 : 48, height: s.active ? 60 : 48,
              borderRadius: s.active ? 18 : 14,
              backgroundColor: s.active ? '#0A0A0A' : '#F0F0F0',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <Ionicons name={s.icon} size={s.active ? 26 : 20} color={s.active ? '#FFF' : '#AAA'} />
            </View>
            <View>
              <Text style={{ fontSize: s.active ? 16 : 14, fontWeight: '700', color: s.active ? '#0A0A0A' : '#BBBBBB' }}>{s.label}</Text>
              {s.sub && <Text style={{ fontSize: 12, color: '#AAAAAA', marginTop: 2 }}>{s.sub}</Text>}
            </View>
          </View>
          {i < stops.length - 1 && (
            <View style={{ width: 2, height: 28, backgroundColor: '#E8E8E8', marginLeft: 23, marginVertical: 3 }} />
          )}
        </View>
      ))}
    </View>
  );
}

function TrustGraphic(_: { isActive: boolean }) {
  const items: { icon: IoniconName; label: string; dark: boolean }[] = [
    { icon: 'shield-checkmark-outline', label: 'Certified',    dark: true  },
    { icon: 'star-outline',             label: '5-Star Rated', dark: false },
    { icon: 'leaf-outline',             label: 'Eco-Friendly', dark: false },
    { icon: 'time-outline',             label: 'On Time',      dark: false },
  ];
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, width: 230, justifyContent: 'center' }}>
        {items.map((item, i) => (
          <View key={i} style={{
            width: 102, height: 102, borderRadius: 22,
            backgroundColor: item.dark ? '#0A0A0A' : '#F4F4F4',
            alignItems: 'center', justifyContent: 'center', gap: 8,
          }}>
            <Ionicons name={item.icon} size={26} color={item.dark ? '#FFF' : '#444'} />
            <Text style={{ fontSize: 11, fontWeight: '600', color: item.dark ? '#FFF' : '#555' }}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PayGraphic(_: { isActive: boolean }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1, paddingHorizontal: 32 }}>
      <View style={{ gap: 12, width: '100%' }}>
        <View style={{ backgroundColor: '#0A0A0A', borderRadius: 20, padding: 22, gap: 20 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 10, color: 'rgba(255,255,255,0.45)', letterSpacing: 1.5, marginBottom: 4 }}>TOTAL</Text>
              <Text style={{ fontSize: 30, fontWeight: '900', color: '#FFF', letterSpacing: -1 }}>RM 45</Text>
            </View>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="card-outline" size={22} color="#FFF" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>Exterior Wash</Text>
            <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', fontWeight: '600' }}>60 min</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4F4F4', borderRadius: 16, padding: 14 }}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={18} color="#FFF" />
          </View>
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#0A0A0A' }}>Booking Confirmed!</Text>
        </View>
      </View>
    </View>
  );
}

const SLIDES = [
  { id: 'book',  Graphic: BookGraphic,  title: 'Book in\nMinutes.',       desc: 'Schedule a premium car wash at your doorstep with just a few taps.' },
  { id: 'track', Graphic: TrackGraphic, title: 'Track in\nReal-Time.',    desc: 'Watch your washer travel to you and get notified at every step.' },
  { id: 'trust', Graphic: TrustGraphic, title: 'Trusted\nProfessionals.', desc: 'Certified, eco-friendly washers rated 5 stars by thousands of customers.' },
  { id: 'pay',   Graphic: PayGraphic,   title: 'Pay &\nRelax.',           desc: 'Secure payment, instant confirmation. Your car is in good hands.' },
];

const PANEL_H = 240;

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const isLast = activeIndex === SLIDES.length - 1;
  const isFirst  = useRef(true);
  const prevIndex = useRef(0);

  const titleOpacity   = useRef(new Animated.Value(1)).current;
  const titleScale     = useRef(new Animated.Value(1)).current;
  const descOpacity    = useRef(new Animated.Value(1)).current;
  const descScale      = useRef(new Animated.Value(1)).current;
  const btnScale       = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return; }
    prevIndex.current = activeIndex;

    Animated.parallel([
      Animated.timing(titleOpacity, { toValue: 0, duration: 100, useNativeDriver: true }),
      Animated.timing(descOpacity,  { toValue: 0, duration: 100, useNativeDriver: true }),
    ]).start(() => {
      titleScale.setValue(0.92);
      descScale.setValue(0.92);
      Animated.parallel([
        Animated.timing(titleOpacity, { toValue: 1, duration: 260, delay: 60,  useNativeDriver: true }),
        Animated.spring(titleScale,   { toValue: 1, delay: 60,  useNativeDriver: true, tension: 80, friction: 10 }),
        Animated.timing(descOpacity,  { toValue: 1, duration: 260, delay: 100, useNativeDriver: true }),
        Animated.spring(descScale,    { toValue: 1, delay: 100, useNativeDriver: true, tension: 80, friction: 10 }),
      ]).start();
    });
  }, [activeIndex]);

  const onPressIn  = () => Animated.spring(btnScale, { toValue: 0.94, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  const onPressOut = () => Animated.spring(btnScale, { toValue: 1,    useNativeDriver: true, speed: 200, bounciness: 10 }).start();

  const finish = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    router.replace('/(auth)/login');
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const goNext = () => {
    if (!isLast) {
      scrollRef.current?.scrollTo({ x: (activeIndex + 1) * width, animated: true });
    } else {
      finish();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>

      {/* Progress segments */}
      <View style={{
        position: 'absolute', top: insets.top + 18,
        left: 24, right: 24, zIndex: 10,
        flexDirection: 'row', gap: 6,
      }}>
        {SLIDES.map((_, i) => (
          <View key={i} style={{
            flex: 1, height: 3, borderRadius: 2,
            backgroundColor: i <= activeIndex ? '#0A0A0A' : '#E8E8E8',
          }} />
        ))}
      </View>

      {/* Skip */}
      <Pressable
        onPress={finish}
        style={{ position: 'absolute', top: insets.top + 34, right: 24, zIndex: 10, padding: 8 }}
      >
        <Text style={{ color: '#BBBBBB', fontSize: 14, fontWeight: '500' }}>Skip</Text>
      </Pressable>

      {/* Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {SLIDES.map((slide, i) => (
          <View key={slide.id} style={{
            width, flex: 1,
            paddingTop: insets.top + 72,
            paddingBottom: PANEL_H + insets.bottom,
          }}>
              <slide.Graphic isActive={i === activeIndex} />
          </View>
        ))}
      </ScrollView>

      {/* Fixed bottom panel */}
      <View style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        height: PANEL_H + insets.bottom,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 28,
        paddingTop: 24,
        paddingBottom: insets.bottom + 20,
        justifyContent: 'space-between',
      }}>
        <View>
          <Animated.View style={{ opacity: titleOpacity, transform: [{ scale: titleScale }] }}>
            <Text style={{ fontSize: 38, fontWeight: '800', color: '#0A0A0A', letterSpacing: -1, lineHeight: 44, marginBottom: 10 }}>
              {SLIDES[activeIndex].title}
            </Text>
          </Animated.View>
          <Animated.View style={{ opacity: descOpacity, transform: [{ scale: descScale }] }}>
            <Text style={{ fontSize: 14, color: '#888888', lineHeight: 22 }}>
              {SLIDES[activeIndex].desc}
            </Text>
          </Animated.View>
        </View>

        <View style={{ gap: 12 }}>
          {isLast && (
            <Pressable onPress={goNext} onPressIn={onPressIn} onPressOut={onPressOut} style={{ alignSelf: 'flex-end' }}>
              <Animated.View style={{
                width: 44, height: 44, borderRadius: 22,
                backgroundColor: '#0A0A0A',
                alignItems: 'center', justifyContent: 'center',
                transform: [{ scale: btnScale }],
              }}>
                <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
              </Animated.View>
            </Pressable>
          )}

          {isLast && (
            <Pressable onPress={finish} style={{ alignItems: 'center' }}>
              <Text style={{ color: '#BBBBBB', fontSize: 14 }}>
                Already have an account?{' '}
                <Text style={{ color: '#0A0A0A', fontWeight: '700' }}>Login</Text>
              </Text>
            </Pressable>
          )}
        </View>
      </View>

    </View>
  );
}
