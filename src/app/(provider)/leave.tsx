import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { formatDate, formatDateWithWeekday } from '@/lib/format-date';
import { AppNavBar } from '@/components/app-nav-bar';
import { SafeAreaView } from '@/components/safe-area';
import { MiniCalendar } from '@/components/mini-calendar';
import { useAuth } from '@/context/auth';
import { supabase } from '@/lib/supabase';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

interface LeaveRequest {
  id: string;
  date: string;
  reason: string;
  notes?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminNotes?: string;
  createdAt: string;
}

type FilterTab = 'all' | 'pending' | 'approved' | 'rejected';

const REASONS = ['Medical Leave', 'Emergency', 'Personal', 'Family', 'Other'];

const FILTERS: { key: FilterTab; label: string }[] = [
  { key: 'all',      label: 'All'      },
  { key: 'pending',  label: 'Pending'  },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

function StatusChip({ status }: { status: LeaveRequest['status'] }) {
  const configs = {
    Approved: 'bg-[#D4EDDA]',
    Rejected: 'bg-[#F8D7DA]',
    Pending:  'bg-[#FFF3CD]',
  };
  const textConfigs = {
    Approved: 'text-[#155724]',
    Rejected: 'text-[#721C24]',
    Pending:  'text-[#856404]',
  };
  const iconNames: Record<LeaveRequest['status'], 'checkmark' | 'close' | 'hourglass-outline'> = {
    Approved: 'checkmark',
    Rejected: 'close',
    Pending:  'hourglass-outline',
  };
  const iconColors = { Approved: '#155724', Rejected: '#721C24', Pending: '#856404' };
  return (
    <View className={`${configs[status]} px-3 py-1 rounded-full flex-row items-center gap-1`}>
      <Ionicons name={iconNames[status]} size={10} color={iconColors[status]} />
      <Text className={`text-[11px] font-bold ${textConfigs[status]}`}>{status}</Text>
    </View>
  );
}


function getSubmitCalendarBounds() {
  const min = new Date();
  min.setDate(min.getDate() + 1);
  min.setHours(0, 0, 0, 0);
  const max = new Date();
  max.setDate(max.getDate() + 90);
  max.setHours(0, 0, 0, 0);
  return { min, max };
}

function getFilterCalendarBounds() {
  const min = new Date();
  min.setFullYear(min.getFullYear() - 2);
  min.setHours(0, 0, 0, 0);
  const max = new Date();
  max.setFullYear(max.getFullYear() + 1);
  max.setHours(0, 0, 0, 0);
  return { min, max };
}

export default function LeaveScreen() {
  const { profile } = useAuth();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [requests, setRequests]     = useState<LeaveRequest[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter]         = useState<FilterTab>('all');
  const slideAnim = useRef(new Animated.Value(0)).current;
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [showModal, setShowModal]   = useState(false);

  const [leaveDate, setLeaveDate]   = useState('');
  const [leaveReason, setLeaveReason] = useState(REASONS[0]);
  const [leaveNotes, setLeaveNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingDate, setPendingDate]   = useState('');
  const [sortNewest, setSortNewest]     = useState(true);
  const [sortOpen, setSortOpen]         = useState(false);

  const load = useCallback(async () => {
    if (!profile?.id) return;
    const { data } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('provider_id', profile.id)
      .order('created_at', { ascending: false });

    if (data) {
      setRequests(data.map((r: Record<string, unknown>) => ({
        id: r.id as string,
        date: r.date as string,
        reason: r.reason as string,
        notes: (r.notes as string) || undefined,
        status: r.status as 'Pending' | 'Approved' | 'Rejected',
        adminNotes: (r.admin_notes as string) || undefined,
        createdAt: r.created_at as string,
      })));
    }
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

  const filtered = useMemo(() => {
    let list = requests.filter(r => {
      if (filter !== 'all') return r.status.toLowerCase() === filter;
      return true;
    });
    if (selectedDate) list = list.filter(r => r.date === selectedDate);
    return [...list].sort((a, b) =>
      sortNewest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
  }, [requests, filter, selectedDate, sortNewest]);

  const { min: filterMin, max: filterMax } = getFilterCalendarBounds();
  const { min: submitMin, max: submitMax } = getSubmitCalendarBounds();
  const hasDateFilter = selectedDate !== '';

  function openCalendar() { setSortOpen(false); setPendingDate(selectedDate); setCalendarOpen(true); }
  function applyDate() { setSelectedDate(pendingDate); setCalendarOpen(false); }
  function clearDate() { setSelectedDate(''); setPendingDate(''); setCalendarOpen(false); }

  async function handleSubmit() {
    if (!leaveDate || !leaveReason || !profile?.id) return;
    setSubmitting(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) { Alert.alert('Error', 'Not authenticated.'); setSubmitting(false); return; }

    try {
      const res = await fetch(`${API_URL}/api/provider/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ date: leaveDate, reason: leaveReason, notes: leaveNotes || null }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok && payload.request) {
        const r = payload.request;
        setRequests(prev => [{
          id: r.id, date: r.date, reason: r.reason,
          notes: r.notes || undefined, status: r.status, createdAt: r.created_at,
        }, ...prev]);
        setShowModal(false);
        setLeaveDate('');
        setLeaveReason(REASONS[0]);
        setLeaveNotes('');
        Alert.alert('Submitted', 'Your leave request has been sent for approval.');
      } else {
        Alert.alert('Error', payload.error ?? 'Could not submit leave request.');
      }
    } catch {
      Alert.alert('Error', 'Could not reach the server.');
    }
    setSubmitting(false);
  }

  async function handleCancel(id: string) {
    Alert.alert('Cancel Request', 'Remove this leave request?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, remove', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('leave_requests').delete().eq('id', id);
          if (!error) setRequests(prev => prev.filter(r => r.id !== id));
        },
      },
    ]);
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      <AppNavBar />
      {/* Header */}
      <View className="flex-row justify-between items-start px-5 pt-3 pb-4">
        <View className="gap-0.5">
          <Text className="text-[26px] font-black text-ink dark:text-ink-dk">Leave Requests</Text>
          <Text className="text-sm text-dim dark:text-dim-dk">{requests.length} total requests</Text>
        </View>
        <Pressable className="bg-ink dark:bg-ink-dk rounded-full px-4 py-2 active:opacity-75" onPress={() => setShowModal(true)}>
          <Text className="text-sm font-bold text-canvas dark:text-canvas-dk">+ Request</Text>
        </Pressable>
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
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>

        {loading ? (
          <ActivityIndicator color={inkColor} style={{ marginTop: 40 }} />
        ) : filtered.length === 0 ? (
          <View className="items-center py-16 gap-3">
            <Ionicons name="calendar-outline" size={48} color="#9ca3af" />
            <Text className="text-base font-bold text-ink dark:text-ink-dk">No leave requests</Text>
            <Text className="text-sm text-dim dark:text-dim-dk">Tap "+ Request" to submit one</Text>
          </View>
        ) : (
          filtered.map(req => (
            <View key={req.id} style={{ backgroundColor: isDark ? '#2b2b2b' : '#fff', borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: isDark ? '#3a3a3a' : '#f0f0f0' }}>
              <View className="flex-row justify-between items-start">
                <View className="flex-1 gap-1 mr-3">
                  <Text className="text-base font-bold text-ink dark:text-ink-dk">{formatDateWithWeekday(req.date)}</Text>
                  <Text className="text-sm text-dim dark:text-dim-dk">{req.reason}</Text>
                </View>
                <StatusChip status={req.status} />
              </View>

              {req.notes ? (
                <Text className="text-sm text-dim dark:text-dim-dk italic">Notes: {req.notes}</Text>
              ) : null}

              {req.adminNotes ? (
                <View className="bg-surface dark:bg-surface-dk rounded-xl p-3 gap-0.5 border-l-4 border-ink dark:border-ink-dk border border-edge dark:border-edge-dk">
                  <Text className="text-[10px] font-bold text-dim dark:text-dim-dk uppercase tracking-wide">Admin notes</Text>
                  <Text className="text-sm text-ink dark:text-ink-dk">{req.adminNotes}</Text>
                </View>
              ) : null}

              {req.status === 'Pending' && (
                <Pressable
                  className="self-start bg-danger-bg px-3 py-1.5 rounded-full active:opacity-75"
                  onPress={() => handleCancel(req.id)}>
                  <Text className="text-xs font-bold text-danger">Cancel Request</Text>
                </Pressable>
              )}
            </View>
          ))
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Filter calendar modal */}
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
                minDate={filterMin}
                maxDate={filterMax}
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

      {/* Submit Modal */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top', 'bottom']}>
          <View className="flex-row justify-between items-center px-5 py-4 border-b border-edge dark:border-edge-dk">
            <Text className="text-lg font-black text-ink dark:text-ink-dk">Request Leave</Text>
            <Pressable
              className="w-8 h-8 items-center justify-center"
              onPress={() => { setShowModal(false); setLeaveDate(''); setLeaveNotes(''); }}>
              <Ionicons name="close" size={20} color={dimColor} />
            </Pressable>
          </View>

          <ScrollView
            className="flex-1"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 12 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="calendar-outline" size={15} color={inkColor} />
              <Text className="text-base font-bold text-ink dark:text-ink-dk">Select Leave Date</Text>
            </View>
            {leaveDate ? (
              <Text className="text-sm font-semibold text-dim dark:text-dim-dk">{formatDate(leaveDate)}</Text>
            ) : null}
            <MiniCalendar
              value={leaveDate}
              onChange={setLeaveDate}
              minDate={submitMin}
              maxDate={submitMax}
              accentColor={inkColor}
              textColor={isDark ? '#e2e2e2' : '#030213'}
              bgColor={isDark ? '#2b2b2b' : '#f3f3f5'}
              mutedColor={isDark ? '#b8b8b8' : '#717182'}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Ionicons name="list-outline" size={15} color={inkColor} />
              <Text className="text-base font-bold text-ink dark:text-ink-dk">Leave Type</Text>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {REASONS.map(r => (
                <Pressable
                  key={r}
                  className={`px-4 py-2 rounded-full border-2 ${
                    leaveReason === r
                      ? 'border-ink dark:border-ink-dk bg-ink dark:bg-ink-dk'
                      : 'border-transparent bg-surface dark:bg-surface-dk'
                  }`}
                  onPress={() => setLeaveReason(r)}>
                  <Text className={`text-sm font-semibold ${leaveReason === r ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Ionicons name="pencil-outline" size={15} color={inkColor} />
              <Text className="text-base font-bold text-ink dark:text-ink-dk">Notes (optional)</Text>
            </View>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk"
              style={{ height: 88, textAlignVertical: 'top' }}
              value={leaveNotes}
              onChangeText={setLeaveNotes}
              placeholder="Any additional details…"
              placeholderTextColor="#717182"
              multiline
              numberOfLines={3}
            />

            <View style={{ height: 24 }} />
          </ScrollView>

          <View className="px-5 py-5 border-t border-edge dark:border-edge-dk">
            <Pressable
              className={`rounded-2xl py-4 items-center ${!leaveDate || submitting ? 'bg-muted dark:bg-muted-dk' : 'bg-ink dark:bg-ink-dk'}`}
              onPress={handleSubmit}
              disabled={!leaveDate || submitting}>
              {submitting ? (
                <ActivityIndicator color={isDark ? '#111827' : '#fff'} />
              ) : (
                <Text className={`text-base font-bold ${!leaveDate ? 'text-dim dark:text-dim-dk' : 'text-canvas dark:text-canvas-dk'}`}>
                  Submit Request
                </Text>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
