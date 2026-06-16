import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth';
import { formatDateLong } from '@/lib/format-date';
import { useTheme } from '@/hooks/use-theme';
import {
  canScheduleReminders,
  cancelBookingReminders,
  getRemindersEnabled,
  hasReminder,
  requestNotificationPermission,
  scheduleBookingReminders,
} from '@/lib/reminders';
import { supabase } from '@/lib/supabase';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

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
  specialInstructions?: string;
  proofOfCompletion?: string;
}

interface Review {
  rating: number;
  comment: string | null;
}

function statusColor(status: BookingStatus): { bg: string; text: string } {
  switch (status) {
    case 'Completed': return { bg: '#D4EDDA', text: '#155724' };
    case 'Assigned': return { bg: '#D0E8FF', text: '#0A4F8F' };
    case 'Confirmed': return { bg: '#E8E8E8', text: '#333' };
    case 'En Route': return { bg: '#EDE9FE', text: '#5B21B6' };
    case 'In Progress': return { bg: '#FFF3CD', text: '#856404' };
    case 'Completion Pending': return { bg: '#D1ECF1', text: '#0C5460' };
    case 'Issue/Delayed': return { bg: '#F8D7DA', text: '#721C24' };
    case 'Cancelled': return { bg: '#F8D7DA', text: '#721C24' };
    default: return { bg: '#E8E8E8', text: '#333' };
  }
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseSlotStart(timeSlot: string): Date | null {
  const part = timeSlot.split(' - ')[0]?.trim();
  if (!part) return null;
  const m = part.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (m[3].toUpperCase() === 'PM' && h !== 12) h += 12;
  if (m[3].toUpperCase() === 'AM' && h === 12) h = 0;
  const result = new Date();
  result.setHours(h, min, 0, 0);
  return result;
}

function StarRow({ rating }: { rating: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <Ionicons key={i} name={i <= rating ? 'star' : 'star-outline'} size={22} color={i <= rating ? '#F59E0B' : '#DDD'} />
      ))}
    </View>
  );
}

export default function JobDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [review, setReview] = useState<Review | null>(null);

  const [proofUri, setProofUri] = useState<string | null>(null);
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const isUploadingRef = useRef(false);

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [remindersEnabled, setRemindersEnabledState] = useState(false);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderToggling, setReminderToggling] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`job-detail-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, () => {
        setRefreshKey(k => k + 1);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id]);

  useEffect(() => {
    supabase
      .from('bookings')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) {
          setBooking({
            id: data.id,
            bookingId: data.booking_id,
            customerName: data.customer_name,
            service: data.service_name,
            date: data.scheduled_date,
            timeSlot: data.time_slot,
            address: data.address,
            carDetails: data.car_details,
            amount: Number(data.amount),
            status: data.status,
            specialInstructions: data.special_instructions || undefined,
            proofOfCompletion: data.proof_of_completion_url || undefined,
          });
          if (data.proof_of_completion_url) setProofUri(data.proof_of_completion_url);
        }
        setLoading(false);
      });
  }, [id, refreshKey]);

  useEffect(() => {
    if (!booking?.id) return;
    if (!['Completed', 'Completion Pending'].includes(booking.status)) return;
    supabase
      .from('reviews')
      .select('rating, comment')
      .eq('booking_id', booking.id)
      .single()
      .then(({ data }) => {
        if (data) setReview(data);
      });
  }, [booking?.id, booking?.status]);

  useEffect(() => {
    if (!booking?.bookingId) return;
    getRemindersEnabled().then(enabled => {
      setRemindersEnabledState(enabled);
      if (enabled) hasReminder(booking.bookingId).then(setReminderOn);
    });
  }, [booking?.bookingId]);

  async function handleToggleReminder(value: boolean) {
    if (!booking || reminderToggling) return;
    setReminderToggling(true);
    if (value) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert('Permission Required', 'Enable notifications in your device settings to receive job reminders.');
        setReminderToggling(false);
        return;
      }
      const ok = await scheduleBookingReminders(booking.bookingId, booking.date, booking.timeSlot, booking.service);
      if (!ok) {
        Alert.alert('Cannot Schedule', 'This job time has already passed.');
      } else {
        setReminderOn(true);
      }
    } else {
      await cancelBookingReminders(booking.bookingId);
      setReminderOn(false);
    }
    setReminderToggling(false);
  }

  async function getToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  function isActionable(): boolean {
    if (!booking) return false;
    const today = getTodayStr();
    if (booking.date > today) return false;
    if (booking.date === today) {
      const slotStart = parseSlotStart(booking.timeSlot);
      if (slotStart && new Date() < slotStart) return false;
    }
    return true;
  }

  function getScheduleLockMessage(): string {
    if (!booking) return '';
    const today = getTodayStr();
    if (booking.date > today) return `Available on ${formatDateLong(booking.date)}`;
    if (booking.date === today) {
      const start = booking.timeSlot.split(' - ')[0]?.trim();
      return `Available from ${start}`;
    }
    return '';
  }

  function getNextStatus(): BookingStatus | null {
    if (!booking) return null;
    if (booking.status === 'Assigned' || booking.status === 'Confirmed') return 'En Route';
    if (booking.status === 'En Route') return 'In Progress';
    return null;
  }

  function getNextStatusLabel(): string {
    const next = getNextStatus();
    if (next === 'En Route') return 'Start Journey (En Route)';
    if (next === 'In Progress') return 'Begin Detailing (In Progress)';
    return '';
  }

  async function handleUpdateStatus() {
    const next = getNextStatus();
    if (!next || !booking) return;
    setUpdatingStatus(true);
    const token = await getToken();
    if (!token) {
      Alert.alert('Error', 'Not authenticated.');
      setUpdatingStatus(false);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/provider/bookings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: booking.id, status: next }),
      });
      if (res.ok) {
        setBooking(prev => prev ? { ...prev, status: next } : prev);
      } else {
        const j = await res.json().catch(() => ({}));
        Alert.alert('Error', j.error ?? 'Could not update status.');
      }
    } catch {
      Alert.alert('Error', 'Could not reach the server.');
    }
    setUpdatingStatus(false);
  }

  async function pickProofPhoto(source: 'camera' | 'gallery') {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Camera access is required.');
        return;
      }
    }
    const res = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, base64: true })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true });

    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    setProofUri(asset.uri);
    setProofBase64(asset.base64 ?? null);
    setUploadError('');
  }

  async function handleSubmitCompletion() {
    if (!booking || !proofBase64 || isUploadingRef.current) return;
    isUploadingRef.current = true;
    setUploading(true);
    setUploadError('');

    try {
      const filePath = `proofs/${booking.id}-${Date.now()}.jpg`;
      const byteCharacters = atob(proofBase64);
      const byteArray = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteArray[i] = byteCharacters.charCodeAt(i);
      }

      const { error: uploadErr } = await supabase.storage
        .from('completion-proofs')
        .upload(filePath, byteArray, { contentType: 'image/jpeg' });

      if (uploadErr) throw new Error(uploadErr.message);

      const { data: urlData } = supabase.storage
        .from('completion-proofs')
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      const token = await getToken();
      if (!token) throw new Error('Not authenticated. Please log in again.');

      const res = await fetch(`${API_URL}/api/provider/bookings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: booking.id, status: 'Completion Pending', proofUrl: publicUrl }),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? 'Failed to submit proof.');
      }

      setBooking(prev => prev ? { ...prev, status: 'Completion Pending', proofOfCompletion: publicUrl } : prev);
      setProofBase64(null);
      Alert.alert('Submitted!', 'Proof of completion has been submitted. Awaiting admin review.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload failed. Please try again.';
      setUploadError(msg);
    } finally {
      setUploading(false);
      isUploadingRef.current = false;
    }
  }

  const s = styles(theme);

  if (loading) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <ActivityIndicator color={theme.text} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.errorState}>
          <Text style={s.errorStateTitle}>Job not found</Text>
          <Pressable onPress={() => router.back()}>
            <Text style={s.backLink}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const sc = statusColor(booking.status);
  const canProgress = getNextStatus() !== null && isActionable();
  const canUploadProof = booking.status === 'In Progress';
  const lockMsg = getScheduleLockMessage();
  const isTimeLocked = getNextStatus() !== null && !isActionable();

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.header}>
        <Pressable style={s.backBtn} onPress={() => router.back()}>
          <Text style={s.backText}>‹</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>Job Details</Text>
          <Text style={s.headerSub}>#{booking.bookingId}</Text>
        </View>
        <View style={[s.statusBadge, { backgroundColor: sc.bg }]}>
          <Text style={[s.statusText, { color: sc.text }]}>{booking.status}</Text>
        </View>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}>

        {/* Customer & Vehicle */}
        <View style={s.card}>
          <CardTitle icon="person-outline" label="Customer & Vehicle" theme={theme} />
          <Row label="Customer" value={booking.customerName} />
          <Sep />
          <Row label="Vehicle" value={booking.carDetails} />
          {booking.specialInstructions && (
            <>
              <Sep />
              <Row label="Special Instructions" value={booking.specialInstructions} />
            </>
          )}
        </View>

        {/* Service & Schedule */}
        <View style={s.card}>
          <CardTitle icon="sparkles" label="Service & Schedule" theme={theme} />
          <Row label="Service" value={booking.service} />
          <Sep />
          <Row label="Date" value={formatDateLong(booking.date)} />
          <Sep />
          <Row label="Time Slot" value={booking.timeSlot} />
          <Sep />
          <Row label="Amount" value={`RM ${booking.amount.toFixed(2)}`} accent theme={theme} />
        </View>

        {/* Address */}
        <Pressable
          style={s.addressCard}
          onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.address)}`)}>
          <View style={s.addressLeft}>
            <CardTitle icon="location-outline" label="Location" theme={theme} />
            <Text style={s.addressText}>{booking.address}</Text>
          </View>
          <View style={s.mapsBtn}>
            <Text style={s.mapsBtnText}>Open in Maps ›</Text>
          </View>
        </Pressable>

        {/* Status Progression */}
        {(canProgress || isTimeLocked) && (
          <View style={s.card}>
            <CardTitle icon="refresh-outline" label="Update Status" theme={theme} />
            {isTimeLocked && (
              <View style={s.lockBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="time-outline" size={14} color="#856404" />
                  <Text style={s.lockText}>{lockMsg}</Text>
                </View>
              </View>
            )}
            <Pressable
              style={[s.progressBtn, (!canProgress || updatingStatus) && s.progressBtnDisabled]}
              onPress={handleUpdateStatus}
              disabled={!canProgress || updatingStatus}>
              {updatingStatus ? (
                <ActivityIndicator color={theme.background} />
              ) : (
                <Text style={[s.progressBtnText, !canProgress && s.progressBtnTextDisabled]}>
                  {getNextStatusLabel()}
                </Text>
              )}
            </Pressable>
          </View>
        )}

        {/* Reminder */}
        {remindersEnabled && !['Completed', 'Completion Pending', 'Cancelled'].includes(booking.status) && canScheduleReminders(booking.date, booking.timeSlot) && (
          <View style={s.card}>
            <CardTitle icon="alarm-outline" label="Reminder" theme={theme} />
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '500', color: theme.text }}>Job Reminder</Text>
                <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                  {reminderOn ? 'Notified 1 day & 1 hour before' : 'Get notified 1 day and 1 hour before'}
                </Text>
              </View>
              <Switch
                value={reminderOn}
                onValueChange={handleToggleReminder}
                disabled={reminderToggling}
                trackColor={{ false: theme.backgroundElement, true: '#16A34A' }}
                thumbColor="#fff"
                ios_backgroundColor={theme.backgroundElement}
              />
            </View>
          </View>
        )}

        {/* Proof of Completion */}
        {canUploadProof && (
          <View style={s.card}>
            <CardTitle icon="camera-outline" label="Proof of Completion" theme={theme} />
            <Text style={s.cardSub}>Upload a photo to submit this job for admin review</Text>

            {proofUri && (
              <Image source={{ uri: proofUri }} style={s.proofPreview} resizeMode="cover" />
            )}

            {uploadError ? (
              <View style={s.errorBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="warning-outline" size={14} color="#C0392B" />
                  <Text style={s.errorText}>{uploadError}</Text>
                </View>
              </View>
            ) : null}

            {!proofBase64 ? (
              <View style={s.photoRow}>
                <Pressable style={s.photoBtn} onPress={() => pickProofPhoto('camera')}>
                  <Ionicons name="camera-outline" size={28} color={theme.textSecondary} />
                  <Text style={s.photoBtnText}>Camera</Text>
                </Pressable>
                <Pressable style={s.photoBtn} onPress={() => pickProofPhoto('gallery')}>
                  <Ionicons name="images-outline" size={28} color={theme.textSecondary} />
                  <Text style={s.photoBtnText}>Gallery</Text>
                </Pressable>
              </View>
            ) : (
              <View style={s.uploadActions}>
                <Pressable
                  style={[s.submitProofBtn, uploading && s.submitProofBtnDisabled]}
                  onPress={handleSubmitCompletion}
                  disabled={uploading}>
                  {uploading ? (
                    <View style={s.row}>
                      <ActivityIndicator color={theme.background} size="small" />
                      <Text style={s.submitProofBtnText}>Uploading…</Text>
                    </View>
                  ) : (
                    <Text style={s.submitProofBtnText}>Submit Completion</Text>
                  )}
                </Pressable>
                <Pressable
                  style={s.retakeBtn}
                  onPress={() => { setProofUri(null); setProofBase64(null); setUploadError(''); }}>
                  <Text style={s.retakeBtnText}>Retake Photo</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* Existing proof */}
        {booking.proofOfCompletion && booking.status !== 'In Progress' && (
          <View style={s.card}>
            <CardTitle icon="camera-outline" label="Proof Submitted" theme={theme} />
            <Image source={{ uri: booking.proofOfCompletion }} style={s.proofPreview} resizeMode="cover" />
            <View style={s.proofSubmittedBadge}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark" size={14} color="#0C5460" />
                <Text style={s.proofSubmittedText}>Awaiting admin review</Text>
              </View>
            </View>
          </View>
        )}

        {/* Review */}
        {review && (
          <View style={s.card}>
            <CardTitle icon="star-outline" label="Customer Review" theme={theme} />
            <StarRow rating={review.rating} />
            {review.comment ? (
              <Text style={s.reviewComment}>"{review.comment}"</Text>
            ) : null}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function CardTitle({ icon, label, theme }: { icon: string; label: string; theme: ReturnType<typeof import('@/hooks/use-theme').useTheme> }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon as any} size={13} color={theme.textSecondary} />
      <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {label}
      </Text>
    </View>
  );
}

function Row({ label, value, accent, theme }: { label: string; value: string; accent?: boolean; theme?: ReturnType<typeof import('@/hooks/use-theme').useTheme> }) {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const t = theme ?? useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ fontSize: 11, fontWeight: '700', color: t.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {label}
      </Text>
      <Text style={{ fontSize: 15, fontWeight: accent ? '800' : '500', color: accent ? t.text : t.text }}>
        {value}
      </Text>
    </View>
  );
}

function Sep() {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.background }} />;
}

const styles = (theme: ReturnType<typeof import('@/hooks/use-theme').useTheme>) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 8,
    },
    backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    backText: { fontSize: 30, color: theme.text, lineHeight: 34 },
    headerCenter: { flex: 1, gap: 1 },
    headerTitle: { fontSize: 17, fontWeight: '700', color: theme.text },
    headerSub: { fontSize: 11, color: theme.textSecondary },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
    statusText: { fontSize: 11, fontWeight: '700' },
    scroll: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
    card: { backgroundColor: theme.backgroundElement, borderRadius: 16, padding: 16, gap: 12 },
    cardSub: { fontSize: 13, color: theme.textSecondary, marginTop: -4 },
    addressCard: {
      backgroundColor: theme.backgroundElement,
      borderRadius: 16,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    addressLeft: { flex: 1, gap: 6 },
    addressText: { fontSize: 14, fontWeight: '500', color: theme.text, lineHeight: 20 },
    mapsBtn: { backgroundColor: theme.text, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
    mapsBtnText: { fontSize: 13, fontWeight: '700', color: theme.background },
    lockBox: {
      backgroundColor: '#FFF3CD',
      borderRadius: 10,
      padding: 10,
      borderLeftWidth: 3,
      borderLeftColor: '#F59E0B',
    },
    lockText: { fontSize: 13, fontWeight: '600', color: '#856404' },
    progressBtn: {
      backgroundColor: theme.text,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
    },
    progressBtnDisabled: { backgroundColor: theme.backgroundElement },
    progressBtnText: { fontSize: 15, fontWeight: '700', color: theme.background },
    progressBtnTextDisabled: { color: theme.textSecondary },
    proofPreview: { width: '100%', height: 220, borderRadius: 12 },
    errorBox: { backgroundColor: '#FFF0F0', borderRadius: 10, padding: 10 },
    errorText: { fontSize: 13, fontWeight: '600', color: '#C0392B', flex: 1 },
    photoRow: { flexDirection: 'row', gap: 12 },
    photoBtn: {
      flex: 1,
      backgroundColor: theme.background,
      borderRadius: 14,
      paddingVertical: 20,
      alignItems: 'center',
      gap: 6,
    },
    photoBtnText: { fontSize: 13, fontWeight: '600', color: theme.text },
    uploadActions: { gap: 10 },
    submitProofBtn: {
      backgroundColor: theme.text,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
    },
    submitProofBtnDisabled: { backgroundColor: theme.backgroundElement },
    submitProofBtnText: { fontSize: 15, fontWeight: '700', color: theme.background },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    retakeBtn: {
      backgroundColor: theme.background,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
    },
    retakeBtnText: { fontSize: 14, fontWeight: '600', color: theme.textSecondary },
    proofSubmittedBadge: {
      backgroundColor: '#D1ECF1',
      borderRadius: 10,
      padding: 10,
      alignItems: 'center',
    },
    proofSubmittedText: { fontSize: 13, fontWeight: '700', color: '#0C5460' },
    reviewComment: { fontSize: 14, color: theme.textSecondary, fontStyle: 'italic', lineHeight: 20 },
    errorState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    errorStateTitle: { fontSize: 16, fontWeight: '700', color: theme.textSecondary },
    backLink: { fontSize: 14, fontWeight: '600', color: theme.text },
  });
