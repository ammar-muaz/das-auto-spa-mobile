import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { colorScheme as nwColorScheme } from 'nativewind';
import { useCallback, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { useAuth } from '@/context/auth';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';

const LOGO_LIGHT = require('../../assets/images/logo.png');
const LOGO_DARK  = require('../../assets/images/logo-dark.png');

const PILL_CLOSED = 46;
const PILL_OPEN   = 196;

export function AppNavBar() {
  const { profile, signOut } = useAuth();
  const router       = useRouter();
  const isDark       = useColorScheme() === 'dark';
  const inkColor     = isDark ? '#e2e2e2' : '#111827';
  const dimColor     = isDark ? '#b8b8b8' : '#717182';
  const unreadCount  = useUnreadNotifications();

  const [menuOpen,   setMenuOpen]   = useState(false);
  const expandAnim = useRef(new Animated.Value(0)).current;

  useFocusEffect(useCallback(() => {
    return () => {
      expandAnim.setValue(0);
      setMenuOpen(false);
    };
  }, []));

  function openMenu() {
    setMenuOpen(true);
    Animated.spring(expandAnim, { toValue: 1, useNativeDriver: false, tension: 120, friction: 14 }).start();
  }

  function closeMenu() {
    Animated.spring(expandAnim, { toValue: 0, useNativeDriver: false, tension: 120, friction: 14 }).start(() => setMenuOpen(false));
  }

  async function cycleAppearance() {
    const next = isDark ? 'light' : 'dark';
    nwColorScheme.set(next);
    await AsyncStorage.setItem('colorScheme', next);
  }

  const pillWidth = expandAnim.interpolate({ inputRange: [0, 1], outputRange: [PILL_CLOSED, PILL_OPEN] });
  const pillBg    = expandAnim.interpolate({
    inputRange:  [0, 1],
    outputRange: [isDark ? '#e2e2e2' : '#111827', isDark ? '#3a3a3a' : '#f0f0f0'],
  });
  const hamburgerOpacity = expandAnim.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0] });
  const actionsOpacity   = expandAnim.interpolate({ inputRange: [0.55, 1], outputRange: [0, 1] });

  const hamburgerIconColor = isDark ? '#111827' : '#fff';
  const dividerColor       = isDark ? '#4a4a4a' : '#d1d5db';
  const firstName = profile?.fullName?.split(' ')[0] ?? 'there';

  return (
    <>
      {/* Nav bar */}
      <View style={{
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 20, paddingVertical: 10,
        zIndex: 20,
      }}>
        {/* Logo */}
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={isDark ? LOGO_DARK : LOGO_LIGHT} style={{ width: 28, height: 28 }} resizeMode="contain" />
        </View>

        {/* Title + greeting */}
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: inkColor, lineHeight: 20 }}>Das Auto Spa</Text>
          <Text style={{ fontSize: 12, color: dimColor, lineHeight: 17 }}>Hi, {firstName}!</Text>
        </View>

        {/* Animated pill */}
        <Animated.View style={{
          width: pillWidth, height: PILL_CLOSED, borderRadius: PILL_CLOSED / 2,
          backgroundColor: pillBg,
          overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
        }}>
          {/* Hamburger (closed) */}
          <Animated.View style={{ position: 'absolute', opacity: hamburgerOpacity, zIndex: 2 }}>
            <Pressable onPress={openMenu} style={{ width: PILL_CLOSED, height: PILL_CLOSED, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="menu-outline" size={22} color={hamburgerIconColor} />
            </Pressable>
          </Animated.View>

          {/* Actions (open) */}
          <Animated.View style={{ flexDirection: 'row', alignItems: 'center', opacity: actionsOpacity }}>

            {/* Appearance */}
            <Pressable onPress={cycleAppearance} style={{ width: 46, height: PILL_CLOSED, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={19} color={inkColor} />
            </Pressable>
            <View style={{ width: 1, height: 20, backgroundColor: dividerColor }} />

            {/* Notifications */}
            <Pressable onPress={() => { closeMenu(); router.push('/notifications'); }} style={{ width: 46, height: PILL_CLOSED, alignItems: 'center', justifyContent: 'center' }}>
              <View>
                <Ionicons name="notifications-outline" size={19} color={inkColor} />
                {unreadCount > 0 && (
                  <View style={{ position: 'absolute', top: -4, right: -5, backgroundColor: '#ef4444', borderRadius: 6, minWidth: 13, height: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
                    <Text style={{ fontSize: 8, fontWeight: '800', color: '#fff' }}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                  </View>
                )}
              </View>
            </Pressable>
            <View style={{ width: 1, height: 20, backgroundColor: dividerColor }} />

            {/* Logout */}
            <Pressable onPress={() => { closeMenu(); signOut(); }} style={{ width: 46, height: PILL_CLOSED, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="log-out-outline" size={19} color={inkColor} />
            </Pressable>
            <View style={{ width: 1, height: 20, backgroundColor: dividerColor }} />

            {/* Collapse */}
            <Pressable onPress={closeMenu} style={{ width: 46, height: PILL_CLOSED, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chevron-forward" size={19} color={inkColor} />
            </Pressable>

          </Animated.View>
        </Animated.View>
      </View>

      {/* Backdrop */}
      {menuOpen && (
        <Pressable
          onPress={closeMenu}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10 }}
        />
      )}
    </>
  );
}
