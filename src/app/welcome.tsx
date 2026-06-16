import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const LOGO_DARK = require('../../assets/images/logo-dark.png');

const BLOB_STYLES = [
  { w: 320, h: 220, br: 160, color: '#D4D4D4', op: 0.55, top: -70,  left: -90 as number | undefined, right: undefined as number | undefined, rotate: '-18deg' },
  { w: 240, h: 180, br: 120, color: '#CCCCCC', op: 0.5,  top: -40,  left: undefined,                  right: -70,                              rotate:  '22deg' },
  { w: 360, h: 140, br: 180, color: '#D8D8D8', op: 0.45, top: 120,  left: -60,                        right: undefined,                        rotate:  '-6deg' },
  { w: 200, h: 260, br: 130, color: '#CFCFCF', op: 0.48, top: 220,  left: undefined,                  right: -70,                              rotate:  '14deg' },
  { w: 180, h: 240, br: 120, color: '#D6D6D6', op: 0.42, top: 280,  left: -60,                        right: undefined,                        rotate: '-10deg' },
  { w: 340, h: 160, br: 160, color: '#D0D0D0', op: 0.4,  top: 440,  left: 10,                         right: undefined,                        rotate:   '8deg' },
];

const BLOB_ANIM_CONFIGS = [
  { fromX:  -8, toX:   8, fromY: -10, toY:   6, fromS: 0.97, toS: 1.03, durX:  7200, durY:  8800, durS: 11200, delay:    0 },
  { fromX:   6, toX: -10, fromY:  -6, toY:  10, fromS: 0.99, toS: 1.04, durX:  8800, durY:  7200, durS: 12800, delay: 1400 },
  { fromX: -10, toX:   6, fromY:   8, toY:  -8, fromS: 0.96, toS: 1.02, durX: 10400, durY:  8000, durS:  9600, delay:  900 },
  { fromX:   8, toX:  -6, fromY:  -8, toY:  10, fromS: 0.98, toS: 1.03, durX:  8000, durY: 10400, durS: 12000, delay: 2200 },
  { fromX:  -6, toX:  10, fromY:  10, toY:  -6, fromS: 1.01, toS: 0.97, durX:  9600, durY:  7600, durS: 10400, delay:  600 },
  { fromX:   7, toX:  -8, fromY: -10, toY:   7, fromS: 0.98, toS: 1.02, durX:  7600, durY:  9600, durS:  8800, delay: 1800 },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const screenOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity   = useRef(new Animated.Value(0)).current;
  const logoScale     = useRef(new Animated.Value(0.72)).current;
  const btnScale      = useRef(new Animated.Value(1)).current;
  const blobAnims = useRef(
    BLOB_ANIM_CONFIGS.map(cfg => ({
      x: new Animated.Value(cfg.fromX),
      y: new Animated.Value(cfg.fromY),
      s: new Animated.Value(cfg.fromS),
    }))
  ).current;

  const goNext = () => {
    animRef.current?.stop();
    Animated.timing(screenOpacity, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
      router.replace('/onboarding');
    });
  };

  const onPressIn = () => {
    Animated.spring(btnScale, { toValue: 0.94, useNativeDriver: true, speed: 300, bounciness: 0 }).start();
  };

  const onPressOut = () => {
    Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 200, bounciness: 10 }).start();
  };

  useEffect(() => {
    animRef.current = Animated.parallel([
      Animated.timing(logoOpacity, { toValue: 1, duration: 480, useNativeDriver: true }),
      Animated.spring(logoScale,   { toValue: 1, useNativeDriver: true, tension: 70, friction: 8 }),
    ]);
    animRef.current.start();

    const ease = Easing.inOut(Easing.ease);
    const makeLoop = (val: Animated.Value, from: number, to: number, dur: number) =>
      Animated.loop(Animated.sequence([
        Animated.timing(val, { toValue: to,   duration: dur, useNativeDriver: true, easing: ease }),
        Animated.timing(val, { toValue: from, duration: dur, useNativeDriver: true, easing: ease }),
      ]));

    const timers = BLOB_ANIM_CONFIGS.map((cfg, i) =>
      setTimeout(() => {
        makeLoop(blobAnims[i].x, cfg.fromX, cfg.toX, cfg.durX).start();
        makeLoop(blobAnims[i].y, cfg.fromY, cfg.toY, cfg.durY).start();
        makeLoop(blobAnims[i].s, cfg.fromS, cfg.toS, cfg.durS).start();
      }, cfg.delay)
    );

    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#F0F0F0' }}>
      <Animated.View style={{ flex: 1, opacity: screenOpacity }}>

        {/* Animated blob background */}
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
          {BLOB_STYLES.map((b, i) => (
            <Animated.View key={i} style={{
              position: 'absolute',
              width: b.w, height: b.h, borderRadius: b.br,
              backgroundColor: b.color, opacity: b.op,
              top: b.top, left: b.left, right: b.right,
              transform: [
                { translateX: blobAnims[i].x },
                { translateY: blobAnims[i].y },
                { scale: blobAnims[i].s },
                { rotate: b.rotate },
              ],
            }} />
          ))}
        </View>

        {/* Logo + wordmark */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }], alignItems: 'center' }}>
            <View style={{
              width: 108, height: 108, borderRadius: 54,
              backgroundColor: '#0A0A0A',
              alignItems: 'center', justifyContent: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.14,
              shadowRadius: 24,
              elevation: 14,
            }}>
              <Image source={LOGO_DARK} style={{ width: 70, height: 70 }} resizeMode="contain" />
            </View>
            <Text style={{
              marginTop: 20,
              fontSize: 11,
              fontWeight: '800',
              color: '#0A0A0A',
              letterSpacing: 6,
              textTransform: 'uppercase',
              opacity: 0.85,
            }}>
              Das Auto Spa
            </Text>
          </Animated.View>
        </View>

        {/* Bottom panel */}
        <View style={{
          backgroundColor: '#FFFFFF',
          paddingHorizontal: 28,
          paddingTop: 28,
          paddingBottom: insets.bottom + 16,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.05,
          shadowRadius: 16,
          elevation: 10,
        }}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: '#0A0A0A', textAlign: 'center', marginBottom: 12, letterSpacing: -0.5 }}>
            Welcome to Das Auto Spa
          </Text>
          <Text style={{ fontSize: 15, color: '#999999', textAlign: 'center', lineHeight: 24, marginBottom: 18, paddingHorizontal: 12 }}>
            Experience premium doorstep car care with a seamless booking process, professional service, and a polished finish — all delivered conveniently to your door.
          </Text>
          <Text style={{ fontSize: 14, color: '#999999', textAlign: 'center', marginBottom: 28, letterSpacing: 0.2 }}>
            Fast booking{'  ·  '}Premium finish
          </Text>
          <Pressable onPress={goNext} onPressIn={onPressIn} onPressOut={onPressOut}>
            <Animated.View style={{
              backgroundColor: '#0A0A0A',
              borderRadius: 18,
              paddingVertical: 20,
              alignItems: 'center',
              transform: [{ scale: btnScale }],
            }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.4 }}>Get Started</Text>
            </Animated.View>
          </Pressable>
        </View>

      </Animated.View>
    </View>
  );
}
