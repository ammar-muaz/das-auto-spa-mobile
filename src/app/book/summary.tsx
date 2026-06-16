import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniCalendar } from '@/components/mini-calendar';
import { formatDateWithWeekday } from '@/lib/format-date';
import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';
import { Service } from '@/types';

const CAR_TYPES = ['Sedan', 'SUV', 'Hatchback', 'MPV', 'Pickup', 'Coupe'];

const KLANG_ZONES = [
  { zone: 'Zone A', distanceRange: '0–10 km', fee: 5, areas: ['Cheras', 'Bandar Tun Razak', 'Ampang'] },
  { zone: 'Zone B', distanceRange: '10–20 km', fee: 10, areas: ['Kajang', 'Balakong', 'Seri Kembangan', 'KL City Centre', 'Setapak'] },
  { zone: 'Zone C', distanceRange: '20–30 km', fee: 15, areas: ['Petaling Jaya', 'Puchong', 'Subang Jaya', 'Damansara', 'Batu Caves', 'Gombak', 'Putrajaya', 'Wangsa Maju', 'Kepong'] },
  { zone: 'Zone D', distanceRange: '> 30 km', fee: 20, areas: ['Bandar Baru Bangi', 'Shah Alam', 'Klang', 'Cyberjaya', 'Kota Damansara', 'Semenyih', 'Selayang', 'Dengkil'] },
];

const ALL_AREAS = KLANG_ZONES.flatMap(z => z.areas.map(a => ({ name: a, fee: z.fee, zone: z.zone, range: z.distanceRange })));

const TIME_SLOTS = [
  '08:00 AM - 09:00 AM', '09:00 AM - 10:00 AM', '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM', '12:00 PM - 01:00 PM', '01:00 PM - 02:00 PM',
  '02:00 PM - 03:00 PM', '03:00 PM - 04:00 PM', '04:00 PM - 05:00 PM',
  '05:00 PM - 06:00 PM',
];

function getMinDate() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function getMaxDate() { const d = new Date(); d.setDate(d.getDate() + 60); d.setHours(0, 0, 0, 0); return d; }
function getTravelFee(area: string) { return ALL_AREAS.find(a => a.name === area)?.fee ?? 0; }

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

type EditModal = 'car' | 'service' | 'schedule' | null;

export default function BookingSummaryScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const { draft, updateDraft } = useBookingDraft();
  const { service, carDetails, schedule } = draft;
  const total = (service?.price ?? 0) + (schedule?.travelFee ?? 0);

  const [editModal, setEditModal] = useState<EditModal>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // ── Car edit state ──────────────────────────────────────────
  const [eBrand, setEBrand] = useState('');
  const [eModel, setEModel] = useState('');
  const [eType, setEType] = useState('');
  const [ePlate, setEPlate] = useState('');
  const [eColor, setEColor] = useState('');

  // ── Service edit state ──────────────────────────────────────
  const [services, setServices] = useState<Service[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [eServiceId, setEServiceId] = useState('');

  // ── Schedule edit state ─────────────────────────────────────
  const [eExpandedZone, setEExpandedZone] = useState<string | null>(null);
  const [eArea, setEArea] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eDate, setEDate] = useState('');
  const [eSlot, setESlot] = useState('');
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());
  const [slotsLoading, setSlotsLoading] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, event => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  function getSheetHeight(expandedRatio: number) {
    const defaultHeight = windowHeight * expandedRatio;
    if (keyboardHeight === 0) return defaultHeight;

    const visibleAboveKeyboard = windowHeight - keyboardHeight - insets.top - 12;
    const keyboardAwareHeight = Math.max(320, visibleAboveKeyboard);
    return Math.min(defaultHeight, keyboardAwareHeight);
  }

  function openEdit(modal: EditModal) {
    if (modal === 'car' && carDetails) {
      setEBrand(carDetails.carBrand);
      setEModel(carDetails.carModel);
      setEType(carDetails.carType);
      setEPlate(carDetails.plateNumber);
      setEColor(carDetails.carColor);
    }
    if (modal === 'service') {
      setEServiceId(service?.id ?? '');
      if (services.length === 0) {
        setServicesLoading(true);
        supabase.from('services').select('*').eq('is_active', true).order('price')
          .then(({ data }) => { if (data) setServices(data as Service[]); setServicesLoading(false); });
      }
    }
    if (modal === 'schedule' && schedule) {
      setEExpandedZone(KLANG_ZONES.find(z => z.areas.includes(schedule.selectedArea))?.zone ?? null);
      setEArea(schedule.selectedArea);
      setEAddress(schedule.address.replace(`, ${schedule.selectedArea}`, ''));
      setEDate(schedule.date);
      setESlot(schedule.timeSlot);
    }
    setEditModal(modal);
  }

  // Fetch booked slots when date changes inside schedule modal
  useEffect(() => {
    if (editModal !== 'schedule' || !eDate) { setBookedSlots(new Set()); return; }
    let cancelled = false;
    setSlotsLoading(true);
    supabase.from('bookings').select('time_slot').eq('scheduled_date', eDate).neq('status', 'Cancelled')
      .then(({ data }) => {
        if (cancelled) return;
        setBookedSlots(new Set((data ?? []).map((r: { time_slot: string }) => r.time_slot)));
        setSlotsLoading(false);
      });
    return () => { cancelled = true; };
  }, [eDate, editModal]);

  function saveCar() {
    if (!eBrand || !eModel || !eType || !ePlate || !eColor) return;
    updateDraft({ carDetails: { carBrand: eBrand, carModel: eModel, carType: eType, plateNumber: ePlate, carColor: eColor } });
    setEditModal(null);
  }

  function saveService() {
    const svc = services.find(s => s.id === eServiceId);
    if (!svc) return;
    updateDraft({ service: svc });
    setEditModal(null);
  }

  function saveSchedule() {
    if (!eArea || !eAddress.trim() || !eDate || !eSlot) return;
    const fee = getTravelFee(eArea);
    updateDraft({
      schedule: {
        address: [eAddress.trim(), eArea].join(', '),
        selectedArea: eArea,
        postcode: schedule?.postcode ?? '',
        date: eDate,
        timeSlot: eSlot,
        travelFee: fee,
      },
    });
    setEditModal(null);
  }

  if (!service || !carDetails || !schedule) {
    return (
      <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
        <Text className="text-[15px] text-ink dark:text-ink-dk text-center mt-20">Incomplete booking. Please start over.</Text>
      </SafeAreaView>
    );
  }

  const inputStyle = {
    backgroundColor: isDark ? '#2b2b2b' : '#f3f4f6',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: isDark ? '#e2e2e2' : '#111827',
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Booking Summary</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 5 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '71%' }} />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 16 }}
        showsVerticalScrollIndicator={false}>

        <Text className="text-[22px] font-black text-ink dark:text-ink-dk">Review your details</Text>
        <Text className="text-sm text-dim dark:text-dim-dk -mt-2">Tap Edit on any section to make changes</Text>

        {/* ── Car Details ───────────────────────────────────── */}
        <SectionCard label="Car Details" onEdit={() => openEdit('car')}>
          <View className="flex-row items-start gap-3">
            <Ionicons name="car-outline" size={20} color={dimColor} style={{ marginTop: 2 }} />
            <View className="flex-1 gap-0.5">
              <Text className="text-[15px] font-semibold text-ink dark:text-ink-dk">{carDetails.carBrand} {carDetails.carModel}</Text>
              <Text className="text-sm text-dim dark:text-dim-dk">{carDetails.carType} · {carDetails.carColor} · {carDetails.plateNumber}</Text>
            </View>
          </View>
        </SectionCard>

        {/* ── Service Package ───────────────────────────────── */}
        <SectionCard label="Service Package" onEdit={() => openEdit('service')}>
          <View className="flex-row items-center gap-3">
            <Ionicons name="sparkles" size={28} color={inkColor} />
            <View className="flex-1 gap-0.5">
              <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">{service.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="timer-outline" size={12} color={dimColor} />
                <Text className="text-xs text-dim dark:text-dim-dk">{service.duration}</Text>
              </View>
            </View>
            <Text className="text-[18px] font-black text-ink dark:text-ink-dk">RM {service.price.toFixed(0)}</Text>
          </View>
        </SectionCard>

        {/* ── Schedule & Location ───────────────────────────── */}
        <SectionCard label="Schedule & Location" onEdit={() => openEdit('schedule')}>
          <View style={{ gap: 10 }}>
            <InfoRow iconName="calendar-outline" label="Date" value={formatDateWithWeekday(schedule.date)} />
            <View className="h-px bg-muted dark:bg-muted-dk" />
            <InfoRow iconName="time-outline" label="Time" value={schedule.timeSlot} />
            <View className="h-px bg-muted dark:bg-muted-dk" />
            <InfoRow iconName="location-outline" label="Address" value={schedule.address} />
            {(schedule.travelFee ?? 0) > 0 && (
              <>
                <View className="h-px bg-muted dark:bg-muted-dk" />
                <InfoRow iconName="car-outline" label="Travel Fee" value={`RM ${schedule.travelFee.toFixed(2)}`} />
              </>
            )}
          </View>
        </SectionCard>

        {/* ── Price Breakdown / Total ───────────────────────── */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-2 border border-edge dark:border-edge-dk">
          <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px] mb-1">Price Summary</Text>
          <View className="flex-row justify-between items-center">
            <Text className="text-sm text-dim dark:text-dim-dk">Service</Text>
            <Text className="text-sm text-ink dark:text-ink-dk">RM {service.price.toFixed(2)}</Text>
          </View>
          {(schedule.travelFee ?? 0) > 0 && (
            <View className="flex-row justify-between items-center">
              <Text className="text-sm text-dim dark:text-dim-dk">Travel Fee</Text>
              <Text className="text-sm text-ink dark:text-ink-dk">RM {schedule.travelFee.toFixed(2)}</Text>
            </View>
          )}
          <View className="h-px bg-muted dark:bg-muted-dk mt-1" />
          <View className="flex-row justify-between items-center">
            <Text className="text-base font-bold text-ink dark:text-ink-dk">Total</Text>
            <Text className="text-[22px] font-black text-ink dark:text-ink-dk">RM {total.toFixed(2)}</Text>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        <ScalePressable
          className="rounded-2xl py-4 items-center bg-ink dark:bg-ink-dk"
          onPress={() => router.push('/book/payment')}>
          <Text className="text-base font-bold text-canvas dark:text-canvas-dk">Proceed to Payment</Text>
        </ScalePressable>
      </View>

      {/* ══════════════════════════════════════════════════════════
          EDIT MODAL — Car Details
      ══════════════════════════════════════════════════════════ */}
      <Modal visible={editModal === 'car'} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <KeyboardAvoidingView
            behavior="height"
            style={{ flex: 1, justifyContent: 'flex-end' }}>
            <View style={{ height: getSheetHeight(0.78), backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
              <ModalHeader title="Edit Car Details" onClose={() => setEditModal(null)} isDark={isDark} />
              <ScrollView
                style={{ flex: 1 }}
                automaticallyAdjustKeyboardInsets
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }}>

                <ModalField label="Car Brand">
                  <TextInput style={inputStyle} value={eBrand} onChangeText={setEBrand}
                    placeholder="e.g. Toyota" placeholderTextColor="#9ca3af" autoCapitalize="words" />
                </ModalField>

                <ModalField label="Car Model">
                  <TextInput style={inputStyle} value={eModel} onChangeText={setEModel}
                    placeholder="e.g. Camry" placeholderTextColor="#9ca3af" autoCapitalize="words" />
                </ModalField>

                <ModalField label="Car Type">
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {CAR_TYPES.map(t => (
                      <Pressable key={t} onPress={() => setEType(t)}
                        style={{
                          paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
                          backgroundColor: eType === t ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#f3f4f6'),
                        }}>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: eType === t ? (isDark ? '#111827' : '#fff') : (isDark ? '#b0b0b8' : '#374151') }}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ModalField>

                <ModalField label="Plate Number">
                  <TextInput style={inputStyle} value={ePlate} onChangeText={t => setEPlate(t.toUpperCase())}
                    placeholder="e.g. WXY 1234" placeholderTextColor="#9ca3af" autoCapitalize="characters" />
                </ModalField>

                <ModalField label="Car Color">
                  <TextInput style={inputStyle} value={eColor} onChangeText={setEColor}
                    placeholder="e.g. White" placeholderTextColor="#9ca3af" autoCapitalize="words" />
                </ModalField>

                <Pressable
                  onPress={saveCar}
                  style={{
                    backgroundColor: (eBrand && eModel && eType && ePlate && eColor) ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#e5e7eb'),
                    borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 4,
                  }}>
                  <Text style={{ fontWeight: '700', fontSize: 15, color: (eBrand && eModel && eType && ePlate && eColor) ? (isDark ? '#111827' : '#fff') : '#9ca3af' }}>
                    Save Changes
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* ══════════════════════════════════════════════════════════
          EDIT MODAL — Service Package
      ══════════════════════════════════════════════════════════ */}
      <Modal visible={editModal === 'service'} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ height: windowHeight * 0.75, backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
            <ModalHeader title="Edit Service Package" onClose={() => setEditModal(null)} isDark={isDark} />
            {servicesLoading ? (
              <ActivityIndicator color={isDark ? '#e2e2e2' : '#111827'} style={{ marginVertical: 40 }} />
            ) : (
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 10 }}>
                {services.map(svc => {
                  const active = svc.id === eServiceId;
                  return (
                    <Pressable key={svc.id} onPress={() => setEServiceId(svc.id)}
                      style={{
                        borderRadius: 16, padding: 16, gap: 6,
                        backgroundColor: active ? (isDark ? '#3a3a3a' : '#f3f4f6') : 'transparent',
                        borderWidth: 2,
                        borderColor: active ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#e5e7eb'),
                      }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#e2e2e2' : '#111827' }}>{svc.name}</Text>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: isDark ? '#e2e2e2' : '#111827' }}>RM {svc.price.toFixed(0)}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="timer-outline" size={12} color={isDark ? '#888' : '#6b7280'} />
                        <Text style={{ fontSize: 12, color: isDark ? '#888' : '#6b7280' }}>{svc.duration}</Text>
                      </View>
                      {svc.description ? <Text style={{ fontSize: 13, color: isDark ? '#b0b0b8' : '#4b5563', lineHeight: 18 }}>{svc.description}</Text> : null}
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={saveService}
                  style={{
                    backgroundColor: eServiceId ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#e5e7eb'),
                    borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 4,
                  }}>
                  <Text style={{ fontWeight: '700', fontSize: 15, color: eServiceId ? (isDark ? '#111827' : '#fff') : '#9ca3af' }}>
                    Save Changes
                  </Text>
                </Pressable>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ══════════════════════════════════════════════════════════
          EDIT MODAL — Schedule & Location
      ══════════════════════════════════════════════════════════ */}
      <Modal visible={editModal === 'schedule'} animationType="slide" transparent presentationStyle="overFullScreen">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <KeyboardAvoidingView
            behavior="height"
            style={{ flex: 1, justifyContent: 'flex-end' }}>
            <View style={{ height: getSheetHeight(0.9), backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
              <ModalHeader title="Edit Schedule & Location" onClose={() => setEditModal(null)} isDark={isDark} />
              <ScrollView
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                keyboardDismissMode="interactive"
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 18 }}>

                {/* Area — accordion */}
                <ModalField label="Service Area">
                  <View style={{ gap: 8 }}>
                    {KLANG_ZONES.map(zone => {
                      const isOpen = eExpandedZone === zone.zone;
                      const hasSelected = zone.areas.includes(eArea);
                      const zoneHasSelected = hasSelected && zone.areas.includes(eArea);
                      return (
                        <View key={zone.zone} style={{
                          borderRadius: 16, overflow: 'hidden', borderWidth: 2,
                          borderColor: zoneHasSelected ? (isDark ? '#e2e2e2' : '#111827') : 'transparent',
                        }}>
                          <Pressable
                            onPress={() => setEExpandedZone(isOpen ? null : zone.zone)}
                            style={{
                              flexDirection: 'row', alignItems: 'center',
                              paddingHorizontal: 16, paddingVertical: 13,
                              backgroundColor: zoneHasSelected ? (isDark ? '#3a3a3a' : '#f3f4f6') : (isDark ? '#2b2b2b' : '#f9fafb'),
                            }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 14, fontWeight: '700', color: isDark ? '#e2e2e2' : '#111827' }}>{zone.zone}</Text>
                              <Text style={{ fontSize: 11, color: isDark ? '#888' : '#6b7280', marginTop: 1 }}>{zone.distanceRange} · RM {zone.fee} travel fee</Text>
                            </View>
                            {zoneHasSelected && (
                              <Text style={{ fontSize: 12, fontWeight: '600', color: isDark ? '#e2e2e2' : '#111827', marginRight: 10 }}>{eArea}</Text>
                            )}
                            <Text style={{ fontSize: 16, color: isDark ? '#888' : '#6b7280' }}>{isOpen ? '−' : '+'}</Text>
                          </Pressable>
                          {isOpen && (
                            <View style={{ paddingHorizontal: 14, paddingBottom: 12, paddingTop: 6, gap: 6 }}>
                              {zone.areas.map(area => {
                                const active = area === eArea;
                                const rowInk = isDark ? '#e2e2e2' : '#111827';
                                return (
                                  <Pressable key={area}
                                    onPress={() => { setEArea(area); setEExpandedZone(null); }}
                                    style={{
                                      flexDirection: 'row', alignItems: 'center',
                                      paddingVertical: 11, paddingHorizontal: 14, borderRadius: 12,
                                      backgroundColor: active ? rowInk : (isDark ? '#3a3a3a' : '#e9eaeb'),
                                    }}>
                                    <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: active ? (isDark ? '#111827' : '#fff') : rowInk }}>{area}</Text>
                                    {active && <Ionicons name="checkmark" size={14} color={isDark ? '#111827' : '#fff'} />}
                                  </Pressable>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </ModalField>

                {/* Address */}
                <ModalField label="Detailed Address">
                  <TextInput
                    style={[inputStyle, { height: 70, textAlignVertical: 'top' }]}
                    value={eAddress} onChangeText={setEAddress}
                    placeholder="Unit / Street name" placeholderTextColor="#9ca3af"
                    multiline numberOfLines={2} />
                </ModalField>

                {/* Date */}
                <ModalField label="Select Date">
                  <MiniCalendar
                    value={eDate} onChange={d => { setEDate(d); setESlot(''); }}
                    minDate={getMinDate()} maxDate={getMaxDate()}
                    accentColor={isDark ? '#e2e2e2' : '#030213'}
                    textColor={isDark ? '#e2e2e2' : '#030213'}
                    bgColor={isDark ? '#2b2b2b' : '#f3f3f5'}
                    mutedColor={isDark ? '#b8b8b8' : '#717182'}
                  />
                </ModalField>

                {/* Time slots */}
                {eDate && (
                  <ModalField label={slotsLoading ? 'Checking availability…' : 'Select Time Slot'}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {TIME_SLOTS.map(slot => {
                        const booked = bookedSlots.has(slot);
                        const tooSoon = isSlotTooSoon(slot, eDate);
                        const active = slot === eSlot;
                        const unavailable = booked || tooSoon || slotsLoading;
                        return (
                          <Pressable key={slot} disabled={unavailable}
                            onPress={() => setESlot(slot)}
                            style={{
                              paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 2,
                              backgroundColor: active ? (isDark ? '#3a3a3a' : '#f3f4f6') : 'transparent',
                              borderColor: active ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#e5e7eb'),
                              opacity: unavailable ? 0.35 : 1,
                            }}>
                            <Text style={{ fontSize: 12, fontWeight: '600', color: active ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#888' : '#6b7280') }}>{slot}</Text>
                            {(booked || tooSoon) && <Text style={{ fontSize: 9, fontWeight: '700', color: '#dc2626', marginTop: 1 }}>Unavailable</Text>}
                          </Pressable>
                        );
                      })}
                    </View>
                  </ModalField>
                )}

                <Pressable
                  onPress={saveSchedule}
                  style={{
                    backgroundColor: (eArea && eAddress.trim() && eDate && eSlot) ? (isDark ? '#e2e2e2' : '#111827') : (isDark ? '#3a3a3a' : '#e5e7eb'),
                    borderRadius: 16, paddingVertical: 15, alignItems: 'center',
                  }}>
                  <Text style={{ fontWeight: '700', fontSize: 15, color: (eArea && eAddress.trim() && eDate && eSlot) ? (isDark ? '#111827' : '#fff') : '#9ca3af' }}>
                    Save Changes
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Shared sub-components ────────────────────────────────────────────────────

function SectionCard({ label, onEdit, children }: { label: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3 border border-edge dark:border-edge-dk">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">{label}</Text>
        <Pressable onPress={onEdit} className="active:opacity-60 px-2 py-1">
          <Text className="text-xs font-bold text-ink dark:text-ink-dk underline">Edit</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

function InfoRow({ iconName, label, value }: { iconName: string; label: string; value: string }) {
  const isDark = useColorScheme() === 'dark';
  return (
    <View className="flex-row gap-3 items-start">
      <Ionicons name={iconName as any} size={20} color={isDark ? '#b8b8b8' : '#717182'} style={{ marginTop: 1 }} />
      <View className="flex-1">
        <Text className="text-xs text-dim dark:text-dim-dk font-semibold">{label}</Text>
        <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">{value}</Text>
      </View>
    </View>
  );
}

function ModalHeader({ title, onClose, isDark }: { title: string; onClose: () => void; isDark: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: 'rgba(128,128,128,0.15)', marginBottom: 4 }}>
      <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: isDark ? '#e2e2e2' : '#111827' }}>{title}</Text>
      <Pressable onPress={onClose} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(128,128,128,0.15)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={16} color={isDark ? '#b0b0b8' : '#374151'} />
      </Pressable>
    </View>
  );
}

function ModalField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color: '#6b7280' }}>{label}</Text>
      {children}
    </View>
  );
}
