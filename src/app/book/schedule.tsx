import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { formatDateLong } from '@/lib/format-date';
import { MiniCalendar } from '@/components/mini-calendar';
import { ScalePressable } from '@/components/scale-pressable';
import { useAuth } from '@/context/auth';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';

interface SavedAddress {
  id: string;
  label: string;
  detailed_address: string;
  selected_area: string;
  postcode?: string;
}

interface KlangZone {
  zone: string;
  distanceRange: string;
  fee: number;
  areas: string[];
}

const KLANG_ZONES: KlangZone[] = [
  { zone: 'Zone A', distanceRange: '0–10 km', fee: 5, areas: ['Cheras', 'Bandar Tun Razak', 'Ampang'] },
  { zone: 'Zone B', distanceRange: '10–20 km', fee: 10, areas: ['Kajang', 'Balakong', 'Seri Kembangan', 'KL City Centre', 'Setapak'] },
  { zone: 'Zone C', distanceRange: '20–30 km', fee: 15, areas: ['Petaling Jaya', 'Puchong', 'Subang Jaya', 'Damansara', 'Batu Caves', 'Gombak', 'Putrajaya', 'Wangsa Maju', 'Kepong'] },
  { zone: 'Zone D', distanceRange: '> 30 km', fee: 20, areas: ['Bandar Baru Bangi', 'Shah Alam', 'Klang', 'Cyberjaya', 'Kota Damansara', 'Semenyih', 'Selayang', 'Dengkil'] },
];

const ALL_AREAS = KLANG_ZONES.flatMap(z => z.areas.map(a => ({ name: a, fee: z.fee, zone: z.zone, range: z.distanceRange })));

function getTravelFee(areaName: string): number {
  return ALL_AREAS.find(a => a.name === areaName)?.fee ?? 0;
}

function isSlotTooSoon(slot: string, selectedDate: string): boolean {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  if (selectedDate !== todayStr) return false;
  const startStr = slot.split(' - ')[0].trim();
  const [timePart, period] = startStr.split(' ');
  const [h, m] = timePart.split(':').map(Number);
  let hour = h;
  if (period === 'PM' && h !== 12) hour += 12;
  if (period === 'AM' && h === 12) hour = 0;
  const slotTime = new Date();
  slotTime.setHours(hour, m, 0, 0);
  return today >= new Date(slotTime.getTime() - 60 * 60 * 1000);
}

const TIME_SLOTS = [
  '08:00 AM - 09:00 AM',
  '09:00 AM - 10:00 AM',
  '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM',
  '12:00 PM - 01:00 PM',
  '01:00 PM - 02:00 PM',
  '02:00 PM - 03:00 PM',
  '03:00 PM - 04:00 PM',
  '04:00 PM - 05:00 PM',
  '05:00 PM - 06:00 PM',
];

function getMinDate() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function getMaxDate() {
  const d = new Date();
  d.setDate(d.getDate() + 60);
  d.setHours(0, 0, 0, 0);
  return d;
}


export default function ScheduleScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { draft, updateDraft } = useBookingDraft();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const [selectedArea, setSelectedArea] = useState(draft.schedule?.selectedArea ?? '');
  const [postcode, setPostcode] = useState(draft.schedule?.postcode ?? '');
  const [specificAddress, setSpecificAddress] = useState(() => {
    const saved = draft.schedule?.address ?? '';
    const area = draft.schedule?.selectedArea ?? '';
    return area ? saved.replace(`, ${area}`, '') : saved;
  });
  const [selectedDate, setSelectedDate] = useState(draft.schedule?.date ?? '');
  const [selectedSlot, setSelectedSlot] = useState(draft.schedule?.timeSlot ?? '');
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [expandedZone, setExpandedZone] = useState<string | null>(
    () => KLANG_ZONES.find(z => z.areas.includes(draft.schedule?.selectedArea ?? ''))?.zone ?? null
  );

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [saveAddress, setSaveAddress] = useState(false);

  const travelFee = getTravelFee(selectedArea);
  const fullAddress = [specificAddress.trim(), postcode.trim(), selectedArea].filter(Boolean).join(', ');
  const isValid = selectedArea && specificAddress.trim() && postcode.trim() && selectedDate && selectedSlot;

  useEffect(() => {
    if (!profile?.id) return;
    supabase
      .from('saved_addresses')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setSavedAddresses(data as SavedAddress[]); });
  }, [profile?.id]);

  function selectSavedAddress(addr: SavedAddress) {
    setSelectedArea(addr.selected_area);
    setSpecificAddress(addr.detailed_address);
    setPostcode(addr.postcode ?? '');
  }

  async function deleteSavedAddress(id: string) {
    await supabase.from('saved_addresses').delete().eq('id', id);
    setSavedAddresses(prev => prev.filter(a => a.id !== id));
  }

  useEffect(() => {
    if (!selectedDate) { setBookedSlots(new Set()); return; }
    let cancelled = false;
    setLoadingSlots(true);
    supabase
      .from('bookings')
      .select('time_slot')
      .eq('scheduled_date', selectedDate)
      .neq('status', 'Cancelled')
      .then(({ data }) => {
        if (cancelled) return;
        const booked = new Set<string>((data ?? []).map((r: { time_slot: string }) => r.time_slot));
        setBookedSlots(booked);
        if (selectedSlot && booked.has(selectedSlot)) setSelectedSlot('');
        setLoadingSlots(false);
      });
    return () => { cancelled = true; };
  }, [selectedDate]);

  async function handleNext() {
    if (!isValid) return;
    updateDraft({
      schedule: {
        address: fullAddress,
        selectedArea,
        postcode: postcode.trim(),
        date: selectedDate,
        timeSlot: selectedSlot,
        travelFee,
      },
    });

    if (saveAddress && profile?.id && selectedArea && specificAddress.trim()) {
      const alreadySaved = savedAddresses.some(
        a => a.selected_area === selectedArea && a.detailed_address.trim() === specificAddress.trim()
      );
      if (!alreadySaved) {
        const { data: newAddr } = await supabase
          .from('saved_addresses')
          .insert({
            user_id: profile.id,
            label: selectedArea,
            detailed_address: specificAddress.trim(),
            selected_area: selectedArea,
            postcode: postcode.trim(),
          })
          .select()
          .single();
        if (newAddr) setSavedAddresses(prev => [newAddr as SavedAddress, ...prev]);
      }
    }

    router.push('/book/summary');
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Location & Date</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 4 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '57%' }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>

        <Text className="text-[22px] font-black text-ink dark:text-ink-dk">When & Where</Text>

        {/* Klang Valley notice */}
        <View style={{ backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#1d4ed8' }}>We currently serve areas across Klang Valley only!</Text>
          </View>
        </View>

        {/* Saved addresses quick-select */}
        {savedAddresses.length > 0 && (
          <View className="gap-2">
            <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Saved Addresses</Text>
            {savedAddresses.map(addr => (
              <View key={addr.id} className="bg-surface dark:bg-surface-dk rounded-xl flex-row items-center">
                <Pressable
                  className="flex-1 px-4 py-3 active:opacity-75"
                  onPress={() => selectSavedAddress(addr)}>
                  <Text className="text-[15px] font-semibold text-ink dark:text-ink-dk">{addr.selected_area}</Text>
                  <Text className="text-xs text-dim dark:text-dim-dk mt-0.5" numberOfLines={1}>{addr.detailed_address}</Text>
                </Pressable>
                <Pressable
                  className="w-11 py-3 items-center justify-center active:opacity-60"
                  onPress={() => deleteSavedAddress(addr.id)}>
                  <Text className="text-xl text-dim dark:text-dim-dk leading-none">×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Area Selector — accordion */}
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="location-outline" size={15} color={inkColor} />
            <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Service Area</Text>
          </View>
          {KLANG_ZONES.map(zone => {
            const isOpen = expandedZone === zone.zone;
            const hasSelected = zone.areas.includes(selectedArea);
            return (
              <View key={zone.zone} style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6', borderWidth: 2, borderColor: hasSelected ? inkColor : 'transparent' }}>
                <Pressable
                  onPress={() => setExpandedZone(isOpen ? null : zone.zone)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: inkColor }}>{zone.zone}</Text>
                      {hasSelected && (
                        <View style={{ backgroundColor: isDark ? '#3a3a3a' : '#e5e7eb', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: dimColor }}>{selectedArea}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={{ fontSize: 12, color: dimColor, marginTop: 2 }}>{zone.distanceRange} · RM {zone.fee} travel fee</Text>
                  </View>
                  <Text style={{ fontSize: 18, color: dimColor, width: 20, textAlign: 'center', lineHeight: 22 }}>{isOpen ? '−' : '+'}</Text>
                </Pressable>
                {isOpen && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 6 }}>
                    {zone.areas.map(area => {
                      const active = area === selectedArea;
                      return (
                        <Pressable
                          key={area}
                          onPress={() => { setSelectedArea(area); setExpandedZone(null); }}
                          style={{
                            flexDirection: 'row', alignItems: 'center',
                            paddingVertical: 11, paddingHorizontal: 14, borderRadius: 12,
                            backgroundColor: active ? inkColor : (isDark ? '#3a3a3a' : '#e9eaeb'),
                          }}>
                          <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: active ? (isDark ? '#111827' : '#fff') : inkColor }}>{area}</Text>
                          {active && <Ionicons name="checkmark" size={16} color={isDark ? '#111827' : '#fff'} />}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Address fields */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="home-outline" size={15} color={inkColor} />
            <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Address Details</Text>
          </View>

          {/* Postcode */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Postcode</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 text-[15px] text-ink dark:text-ink-dk"
              style={{ paddingVertical: 13 }}
              value={postcode}
              onChangeText={t => setPostcode(t.replace(/\D/g, '').slice(0, 5))}
              placeholder="e.g. 47300"
              placeholderTextColor="#717182"
              keyboardType="numeric"
              maxLength={5}
            />
          </View>

          {/* Detailed address */}
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: dimColor }}>Detailed Address</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-[15px] text-ink dark:text-ink-dk"
              style={{ height: 72, textAlignVertical: 'top' }}
              value={specificAddress}
              onChangeText={setSpecificAddress}
              placeholder={`Unit / Block / Street name\ne.g. No. 12, Jalan SS2/4`}
              placeholderTextColor="#717182"
              multiline
              numberOfLines={2}
            />
          </View>

          {/* Travel fee */}
          {selectedArea ? (
            <View className="flex-row justify-between items-center bg-surface dark:bg-surface-dk rounded-xl px-4 py-3" style={{ marginTop: 4 }}>
              <View className="flex-row items-center gap-2">
                <Ionicons name="car-outline" size={16} color={dimColor} />
                <Text className="text-sm font-semibold text-ink dark:text-ink-dk">Travel Fee ({selectedArea})</Text>
              </View>
              <Text className="text-base font-black text-ink dark:text-ink-dk">RM {travelFee}</Text>
            </View>
          ) : null}

          {/* Save address toggle */}
          <Pressable
            className="flex-row items-center gap-3 py-1 active:opacity-75"
            onPress={() => setSaveAddress(v => !v)}>
            <View className={`w-5 h-5 rounded border-2 items-center justify-center ${
              saveAddress ? 'bg-ink dark:bg-ink-dk border-ink dark:border-ink-dk' : 'border-muted dark:border-muted-dk'
            }`}>
              {saveAddress && <Ionicons name="checkmark" size={11} color={isDark ? '#111827' : '#fff'} />}
            </View>
            <Text className="text-sm text-dim dark:text-dim-dk">Save this address for future bookings</Text>
          </Pressable>
        </View>

        {/* Calendar */}
        <View className="gap-2.5">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="calendar-outline" size={15} color={inkColor} />
            <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Select Date</Text>
          </View>
          {selectedDate ? (
            <Text className="text-[15px] font-semibold text-ink dark:text-ink-dk">{formatDateLong(selectedDate)}</Text>
          ) : null}
          <MiniCalendar
            value={selectedDate}
            onChange={setSelectedDate}
            minDate={getMinDate()}
            maxDate={getMaxDate()}
            accentColor={isDark ? '#e2e2e2' : '#030213'}
            textColor={isDark ? '#e2e2e2' : '#030213'}
            bgColor={isDark ? '#2b2b2b' : '#f3f3f5'}
            mutedColor={isDark ? '#b8b8b8' : '#717182'}
          />
        </View>

        {/* Time Slots */}
        {selectedDate ? (
          <View className="gap-2.5">
            <View className="flex-row items-center gap-2.5">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="time-outline" size={15} color={inkColor} />
                <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">Select Time Slot</Text>
              </View>
              {loadingSlots && (
                <View className="flex-row items-center gap-1.5">
                  <ActivityIndicator size="small" color="#030213" />
                  <Text className="text-xs text-dim dark:text-dim-dk">Checking availability…</Text>
                </View>
              )}
            </View>
            <View className="gap-2">
              {TIME_SLOTS.map(slot => {
                const isBooked = bookedSlots.has(slot);
                const tooSoon = isSlotTooSoon(slot, selectedDate);
                const isActive = slot === selectedSlot;
                const disabled = isBooked || tooSoon || loadingSlots;
                return (
                  <Pressable
                    key={slot}
                    className={`rounded-xl px-4 flex-row items-center justify-between border-2 ${
                      isActive
                        ? 'bg-muted dark:bg-muted-dk border-ink dark:border-ink-dk'
                        : 'bg-surface dark:bg-surface-dk border-transparent'
                    } ${disabled ? 'opacity-40' : 'active:opacity-75'}`}
                    style={{ paddingVertical: 14 }}
                    onPress={() => !disabled && setSelectedSlot(slot)}
                    disabled={disabled}>
                    <Text className={`text-[15px] font-semibold ${isActive ? 'text-ink dark:text-ink-dk' : 'text-dim dark:text-dim-dk'}`}>
                      {slot}
                    </Text>
                    {isActive && (
                      <View className="w-5 h-5 rounded-full bg-ink dark:bg-ink-dk items-center justify-center">
                        <Ionicons name="checkmark" size={11} color={isDark ? '#111827' : '#fff'} />
                      </View>
                    )}
                    {(isBooked || tooSoon) && !isActive && (
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#E74C3C' }}>Unavailable</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={{ height: 100 }} />
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        <ScalePressable
          className={`rounded-2xl py-4 items-center ${isValid ? 'bg-ink dark:bg-ink-dk' : 'bg-surface dark:bg-surface-dk'}`}
          onPress={handleNext}
          disabled={!isValid}>
          <Text className={`text-base font-bold ${isValid ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
            Continue
          </Text>
        </ScalePressable>
      </View>
    </SafeAreaView>
  );
}
