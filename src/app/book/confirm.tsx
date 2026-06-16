import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { useAuth } from '@/context/auth';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

function extensionForMimeType(mimeType: string) {
  if (mimeType === 'application/pdf') return 'pdf';
  return 'jpg';
}

export default function ConfirmScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { draft, resetDraft } = useBookingDraft();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const [submitting, setSubmitting] = useState(false);

  const { service, carDetails, schedule, paymentMethod, specialInstructions, paymentProof } = draft;

  async function uploadPaymentProof(): Promise<string | null> {
    if (!paymentProof) return null;
    try {
      let uploadUri = paymentProof.uri;
      let uploadMimeType = paymentProof.mimeType;

      if (paymentProof.mimeType.startsWith('image/')) {
        const preparedImage = await ImageManipulator.manipulateAsync(
          paymentProof.uri,
          [],
          { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
        );
        uploadUri = preparedImage.uri;
        uploadMimeType = 'image/jpeg';
      }

      const response = await fetch(uploadUri);
      if (!response.ok) return null;

      const fileBody = await response.arrayBuffer();
      if (fileBody.byteLength === 0) return null;

      const ext = extensionForMimeType(uploadMimeType);
      const fileName = `${profile!.id}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('receipts')
        .upload(fileName, fileBody, { contentType: uploadMimeType, upsert: false });
      if (error) return null;
      const { data } = supabase.storage.from('receipts').getPublicUrl(fileName);
      return data.publicUrl;
    } catch {
      return null;
    }
  }

  async function handleConfirm() {
    if (!service || !carDetails || !schedule || !profile) return;
    setSubmitting(true);

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      Alert.alert('Error', 'Not authenticated. Please log in again.');
      setSubmitting(false);
      return;
    }

    const carDetailsStr = `${carDetails.carBrand} ${carDetails.carModel} (${carDetails.carType}) - ${carDetails.carColor} - ${carDetails.plateNumber}`;

    const paymentProofUrl = paymentMethod === 'online_banking'
      ? await uploadPaymentProof()
      : null;

    if (paymentMethod === 'online_banking' && !paymentProofUrl) {
      Alert.alert('Upload failed', 'Could not upload your payment proof. Please try again before confirming.');
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/customer/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          serviceName: service.name,
          scheduledDate: schedule.date,
          timeSlot: schedule.timeSlot,
          address: schedule.address,
          carDetails: carDetailsStr,
          amount: service.price + (schedule.travelFee ?? 0),
          paymentMethod: paymentMethod ?? 'cash',
          specialInstructions: specialInstructions || null,
          customerName: profile.fullName,
          paymentReceiptUrl: paymentProofUrl ?? null,
          payment_receipt_url: paymentProofUrl ?? null,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        Alert.alert('Booking failed', json.error ?? 'Something went wrong. Please try again.');
        setSubmitting(false);
        return;
      }

      const bookingRef = json.booking?.booking_id ?? json.booking?.booking_ref ?? json.booking?.id?.slice(0, 8).toUpperCase() ?? 'N/A';
      resetDraft();
      router.replace({
        pathname: '/book/success',
        params: {
          bookingRef,
          bookingId: json.booking?.id ?? '',
          service: service.name,
          date: schedule.date,
          timeSlot: schedule.timeSlot,
          address: schedule.address,
          car: `${carDetails.carBrand} ${carDetails.carModel} (${carDetails.carType})`,
          plate: carDetails.plateNumber,
          color: carDetails.carColor,
          total: String(service.price + (schedule.travelFee ?? 0)),
          payment: paymentMethod ?? 'cash',
        },
      });
    } catch {
      Alert.alert(
        'Connection error',
        `Could not reach the server at ${API_URL}.\n\nMake sure your web app is running (npm run dev) and your phone is on the same Wi-Fi network.`
      );
    }

    setSubmitting(false);
  }

  if (!service || !carDetails || !schedule) {
    return (
      <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk">
        <Text className="text-[15px] text-ink dark:text-ink-dk text-center mt-20">
          Incomplete booking. Please start over.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Confirm Booking</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 7 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Full progress bar */}
      <View className="h-1 bg-ink dark:bg-ink-dk mx-5 rounded" />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 16 }}
        showsVerticalScrollIndicator={false}>

        <Text className="text-[22px] font-black text-ink dark:text-ink-dk">Review your booking</Text>
        <Text className="text-sm text-dim dark:text-dim-dk -mt-2">Confirm the details below before submitting</Text>

        {/* Service card */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 border border-edge dark:border-edge-dk">
          <View className="flex-row items-center gap-3">
            <Ionicons name="sparkles" size={28} color={isDark ? '#e2e2e2' : '#111827'} />
            <View className="flex-1 gap-0.5">
              <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">{service.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="timer-outline" size={12} color={dimColor} />
                <Text className="text-xs text-dim dark:text-dim-dk">{service.duration}</Text>
              </View>
            </View>
            <Text className="text-[22px] font-black text-ink dark:text-ink-dk">RM {service.price.toFixed(0)}</Text>
          </View>
        </View>

        {/* Details card */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
          <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Booking Details</Text>

          <View className="flex-row gap-3 items-start">
            <Ionicons name="calendar-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Date</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">{schedule.date}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="time-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Time</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">{schedule.timeSlot}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="location-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Address</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">{schedule.address}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons name="car-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Vehicle</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">
                {carDetails.carBrand} {carDetails.carModel} ({carDetails.carType})
              </Text>
              <Text className="text-xs text-dim dark:text-dim-dk">{carDetails.carColor} · {carDetails.plateNumber}</Text>
            </View>
          </View>
          <View className="h-px bg-muted dark:bg-muted-dk" />

          <View className="flex-row gap-3 items-start">
            <Ionicons
              name={paymentMethod === 'cash' ? 'cash-outline' : 'business-outline'}
              size={20}
              color={dimColor}
              style={{ marginTop: 1 }}
            />
            <View className="flex-1 gap-[1px]">
              <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Payment</Text>
              <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">
                {paymentMethod === 'cash' ? 'Cash' : 'Online Banking'}
              </Text>
            </View>
          </View>

          {specialInstructions ? (
            <>
              <View className="h-px bg-muted dark:bg-muted-dk" />
              <View className="flex-row gap-3 items-start">
                <Ionicons name="pencil-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
                <View className="flex-1 gap-[1px]">
                  <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Special Instructions</Text>
                  <Text className="text-[15px] text-ink dark:text-ink-dk font-medium">{specialInstructions}</Text>
                </View>
              </View>
            </>
          ) : null}

          {paymentProof && (
            <>
              <View className="h-px bg-muted dark:bg-muted-dk" />
              <View className="flex-row gap-3 items-start">
                <Ionicons name="receipt-outline" size={20} color={dimColor} style={{ marginTop: 1 }} />
                <View className="flex-1 gap-[1px]">
                  <Text className="text-xs text-dim dark:text-dim-dk font-semibold">Payment Proof</Text>
                  <View className="flex-row items-center gap-1.5 mt-0.5">
                    <View className="w-1.5 h-1.5 rounded-full bg-[#28A745]" />
                    <Text className="text-[15px] text-ink dark:text-ink-dk font-medium" numberOfLines={1}>
                      {paymentProof.name}
                    </Text>
                  </View>
                </View>
              </View>
            </>
          )}
        </View>

        {/* Total card */}
        <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-2">
          <View className="flex-row justify-between items-center">
            <Text className="text-sm text-dim dark:text-dim-dk">Service</Text>
            <Text className="text-sm text-ink dark:text-ink-dk">RM {service.price.toFixed(2)}</Text>
          </View>
          {(schedule.travelFee ?? 0) > 0 && (
            <View className="flex-row justify-between items-center">
              <Text className="text-sm text-dim dark:text-dim-dk">Travel Fee</Text>
              <Text className="text-sm text-ink dark:text-ink-dk">RM {(schedule.travelFee ?? 0).toFixed(2)}</Text>
            </View>
          )}
          <View className="h-px bg-muted dark:bg-muted-dk" />
          <View className="flex-row justify-between items-center">
            <Text className="text-base font-bold text-ink dark:text-ink-dk">Total</Text>
            <Text className="text-[24px] font-black text-ink dark:text-ink-dk">
              RM {(service.price + (schedule.travelFee ?? 0)).toFixed(2)}
            </Text>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        <ScalePressable
          className={`rounded-2xl py-4 items-center ${submitting ? 'bg-muted dark:bg-muted-dk' : 'bg-ink dark:bg-ink-dk'}`}
          onPress={handleConfirm}
          disabled={submitting}>
          {submitting
            ? <ActivityIndicator color="#030213" />
            : <Text className="text-canvas dark:text-canvas-dk text-base font-bold">Confirm Booking</Text>}
        </ScalePressable>
      </View>
    </SafeAreaView>
  );
}
