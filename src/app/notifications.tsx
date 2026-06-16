import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDate } from '@/lib/format-date';
import { SafeAreaView } from '@/components/safe-area';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  booking_id?: string;
  created_at: string;
}

interface TypeConfig {
  icon: string;
  color: string;
  bg: string;
  bgDark: string;
}

const TYPE_CONFIG: Record<string, TypeConfig> = {
  booking:      { icon: 'clipboard-outline',      color: '#2563EB', bg: '#EFF6FF', bgDark: '#1e2d4a' },
  assignment:   { icon: 'person-outline',          color: '#7C3AED', bg: '#F5F3FF', bgDark: '#221a3a' },
  status:       { icon: 'refresh-outline',         color: '#16A34A', bg: '#F0FDF4', bgDark: '#1a2e20' },
  cancellation: { icon: 'close-circle-outline',    color: '#DC2626', bg: '#FEF2F2', bgDark: '#2e1a1a' },
  payment:      { icon: 'card-outline',            color: '#16A34A', bg: '#F0FDF4', bgDark: '#1a2e20' },
  leave:        { icon: 'calendar-outline',        color: '#D97706', bg: '#FFFBEB', bgDark: '#2e2410' },
};

const DEFAULT_CONFIG: TypeConfig = {
  icon: 'notifications-outline', color: '#6B7280', bg: '#F9FAFB', bgDark: '#2b2b2b',
};

function getConfig(type: string): TypeConfig {
  return TYPE_CONFIG[type] ?? DEFAULT_CONFIG;
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return 'Yesterday';
  return formatDate(dateStr);
}

function groupByDay(notifications: Notification[]) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const groups: { label: string; items: Notification[] }[] = [];
  const todayItems = notifications.filter(n => new Date(n.created_at) >= today);
  const yesterdayItems = notifications.filter(n => { const d = new Date(n.created_at); return d >= yesterday && d < today; });
  const earlierItems = notifications.filter(n => new Date(n.created_at) < yesterday);
  if (todayItems.length) groups.push({ label: 'Today', items: todayItems });
  if (yesterdayItems.length) groups.push({ label: 'Yesterday', items: yesterdayItems });
  if (earlierItems.length) groups.push({ label: 'Earlier', items: earlierItems });
  return groups;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const unreadCount = notifications.filter(n => !n.read).length;
  const groups = groupByDay(notifications);

  useEffect(() => {
    if (!profile?.id) return;

    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (data) setNotifications(data as Notification[]);
        setLoading(false);
      });

    const channel = supabase
      .channel(`notifications-screen-${profile.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'notifications',
        filter: `user_id=eq.${profile.id}`,
      }, payload => setNotifications(prev => [payload.new as Notification, ...prev]))
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [profile?.id]);

  async function markRead(id: string) {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }

  async function markAllRead() {
    if (!profile?.id) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', profile.id).eq('read', false);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
        <Pressable
          onPress={() => router.back()}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={24} color={inkColor} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: inkColor }}>Notifications</Text>
          <Text style={{ fontSize: 11, color: dimColor, marginTop: 1 }}>
            {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
          </Text>
        </View>
        {unreadCount > 0 && (
          <Pressable onPress={markAllRead} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#2563EB' }}>Mark all as read</Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: dimColor, fontSize: 14 }}>Loading…</Text>
        </View>
      ) : notifications.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 60 }}>
          <View style={{
            width: 72, height: 72, borderRadius: 36,
            backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Ionicons name="notifications-off-outline" size={32} color={dimColor} />
          </View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: inkColor }}>No notifications yet</Text>
          <Text style={{ fontSize: 13, color: dimColor, textAlign: 'center', paddingHorizontal: 40, lineHeight: 20 }}>
            We'll notify you when something happens with your bookings.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 24, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}>

          {groups.map(group => (
            <View key={group.label} style={{ gap: 8 }}>
              {/* Group label */}
              <Text style={{ fontSize: 11, fontWeight: '800', color: dimColor, textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 4 }}>
                {group.label}
              </Text>

              {/* Notification cards */}
              <View style={{
                backgroundColor: isDark ? '#2b2b2b' : '#fff',
                borderRadius: 18, borderWidth: 1,
                borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
                overflow: 'hidden',
              }}>
                {group.items.map((n, i) => {
                  const cfg = getConfig(n.type);
                  return (
                    <Pressable
                      key={n.id}
                      onPress={() => { if (!n.read) markRead(n.id); }}
                      style={{
                        flexDirection: 'row', alignItems: 'flex-start', gap: 12,
                        paddingHorizontal: 16, paddingVertical: 14,
                        backgroundColor: !n.read
                          ? (isDark ? 'rgba(37,99,235,0.08)' : 'rgba(219,234,254,0.4)')
                          : 'transparent',
                        borderTopWidth: i > 0 ? 1 : 0,
                        borderTopColor: isDark ? '#3a3a3a' : '#f3f4f6',
                      }}>
                      {/* Icon */}
                      <View style={{
                        width: 38, height: 38, borderRadius: 11,
                        backgroundColor: isDark ? cfg.bgDark : cfg.bg,
                        alignItems: 'center', justifyContent: 'center',
                        marginTop: 1, flexShrink: 0,
                      }}>
                        <Ionicons name={cfg.icon as any} size={18} color={cfg.color} />
                      </View>

                      {/* Content */}
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                          <Text style={{
                            flex: 1, fontSize: 14, lineHeight: 20,
                            fontWeight: n.read ? '500' : '700',
                            color: inkColor,
                          }}>
                            {n.title}
                          </Text>
                          {!n.read && (
                            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#2563EB', marginTop: 6, flexShrink: 0 }} />
                          )}
                        </View>
                        <Text style={{ fontSize: 13, color: dimColor, lineHeight: 19 }}>{n.message}</Text>
                        <Text style={{ fontSize: 11, color: isDark ? '#6b6b80' : '#9ca3af', marginTop: 2 }}>{formatTime(n.created_at)}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
