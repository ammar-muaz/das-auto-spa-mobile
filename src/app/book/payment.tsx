import { Ionicons } from '@expo/vector-icons';
import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { ScalePressable } from '@/components/scale-pressable';
import { useBookingDraft } from '@/context/booking-draft';

const PAYMENT_METHODS = [
  {
    id: 'cash' as const,
    icon: 'cash-outline',
    title: 'Cash',
    desc: 'Pay the provider in cash on service day',
  },
  {
    id: 'online_banking' as const,
    icon: 'business-outline',
    title: 'Online Banking',
    desc: 'Scan QR code and transfer before service',
  },
];

const QR_IMAGE = require('../../../assets/images/qr-payment.jpg');

export default function PaymentScreen() {
  const router = useRouter();
  const { draft, updateDraft } = useBookingDraft();

  const [method, setMethod] = useState<'cash' | 'online_banking'>(draft.paymentMethod ?? 'cash');
  const [notes, setNotes] = useState(draft.specialInstructions ?? '');
  const [proof, setProof] = useState<{ uri: string; mimeType: string; name: string } | null>(
    draft.paymentProof ?? null
  );
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const isDark = useColorScheme() === 'dark';
  const { width } = useWindowDimensions();
  const dashedBorderColor = isDark ? '#4a4a5a' : '#d1d5db';
  const isOnlineBanking = method === 'online_banking';
  const canProceed = method === 'cash' || (isOnlineBanking && proof !== null);
  const largeQrSize = Math.min(width - 48, 420);

  const total = (draft.service?.price ?? 0) + (draft.schedule?.travelFee ?? 0);

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const name = asset.fileName ?? `proof-${Date.now()}.jpg`;
    setProof({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', name });
  }

  async function pickPdf() {
    const res = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    setProof({ uri: asset.uri, mimeType: 'application/pdf', name: asset.name });
  }

  function removeProof() {
    setProof(null);
  }

  async function saveQrCode() {
    const source = Image.resolveAssetSource(QR_IMAGE);
    if (!source?.uri) {
      Alert.alert('QR unavailable', 'Could not prepare the QR code.');
      return;
    }

    if (Platform.OS === 'web') {
      const doc = (globalThis as any).document;
      if (!doc?.body) {
        Alert.alert('Download unavailable', 'Please take a screenshot of the enlarged QR code.');
        return;
      }

      const link = doc.createElement('a');
      link.href = source.uri;
      link.download = 'das-auto-spa-payment-qr.jpg';
      doc.body.appendChild(link);
      link.click();
      doc.body.removeChild(link);
      return;
    }

    try {
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Please allow photo library access to save the QR code.');
        return;
      }

      const [asset] = await Asset.loadAsync(QR_IMAGE);
      await MediaLibrary.saveToLibraryAsync(asset.localUri ?? asset.uri);
      Alert.alert('QR saved', 'The payment QR code has been saved to your device.');
    } catch {
      try {
        await Share.share({
          title: 'DAS Auto Spa payment QR',
          message: Platform.OS === 'ios'
            ? 'DAS Auto Spa payment QR'
            : `DAS Auto Spa payment QR: ${source.uri}`,
          url: source.uri,
        });
      } catch {
        Alert.alert('Save unavailable', 'Please take a screenshot of the enlarged QR code.');
      }
    }
  }

  function handleNext() {
    updateDraft({
      paymentMethod: method,
      specialInstructions: notes,
      paymentProof: proof ?? undefined,
    });
    router.push('/book/confirm');
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Payment</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 6 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '86%' }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>

        {/* Total amount hero */}
        <View className="bg-ink dark:bg-ink-dk rounded-2xl p-5 items-center gap-1">
          <Text className="text-[11px] font-bold text-canvas dark:text-canvas-dk opacity-60 uppercase tracking-[1px]">Total Amount</Text>
          <Text className="text-[42px] font-black text-canvas dark:text-canvas-dk leading-none">RM {total.toFixed(0)}</Text>
          {draft.service && (
            <Text className="text-sm text-canvas dark:text-canvas-dk opacity-70">{draft.service.name}</Text>
          )}
        </View>

        <Text className="text-[22px] font-black text-ink dark:text-ink-dk">Payment Method</Text>
        <Text className="text-sm text-dim dark:text-dim-dk -mt-4">How would you like to pay?</Text>

        {/* Method selection */}
        <View className="gap-3">
          {PAYMENT_METHODS.map(pm => {
            const isSelected = method === pm.id;
            return (
              <Pressable
                key={pm.id}
                className={`rounded-2xl p-4 flex-row items-center gap-3 border-2 active:opacity-75 ${
                  isSelected
                    ? 'bg-muted dark:bg-muted-dk border-ink dark:border-ink-dk'
                    : 'bg-surface dark:bg-surface-dk border-transparent'
                }`}
                onPress={() => setMethod(pm.id)}>
                <Ionicons name={pm.icon as any} size={28} color={isDark ? '#e2e2e2' : '#111827'} />
                <View className="flex-1 gap-0.5">
                  <Text className="text-base font-bold text-ink dark:text-ink-dk">{pm.title}</Text>
                  <Text className="text-sm text-dim dark:text-dim-dk">{pm.desc}</Text>
                </View>
                <View
                  className={`w-[22px] h-[22px] rounded-full border-2 items-center justify-center ${
                    isSelected ? 'border-ink dark:border-ink-dk' : 'border-muted dark:border-muted-dk'
                  }`}>
                  {isSelected && <View className="w-2.5 h-2.5 rounded-full bg-ink dark:bg-ink-dk" />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Online banking: QR code + proof upload */}
        {isOnlineBanking && (
          <View className="gap-4">
            {/* QR code card */}
            <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3 items-center">
              <View className="self-stretch flex-row items-center justify-between">
                <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">
                  Scan to Pay
                </Text>
                <Pressable
                  className="w-9 h-9 rounded-full bg-muted dark:bg-muted-dk items-center justify-center active:opacity-75"
                  accessibilityRole="button"
                  accessibilityLabel="Open larger payment QR code"
                  onPress={() => setQrModalVisible(true)}>
                  <Ionicons name="resize-outline" size={21} color={isDark ? '#e2e2e2' : '#111827'} />
                </Pressable>
              </View>
              <Pressable
                className="active:opacity-80"
                style={{ width: 200, height: 200 }}
                accessibilityRole="button"
                accessibilityLabel="Open larger payment QR code"
                onPress={() => setQrModalVisible(true)}>
                <Image
                  source={QR_IMAGE}
                  style={{ width: 200, height: 200 }}
                  resizeMode="contain"
                />
              </Pressable>
              <View className="bg-muted dark:bg-muted-dk rounded-xl px-4 py-2 self-stretch">
                <Text className="text-xs text-dim dark:text-dim-dk text-center">
                  Open your banking app → Scan QR → Transfer the exact amount shown at checkout
                </Text>
              </View>
            </View>

            {/* Proof of payment upload */}
            <View className="gap-3">
              <View>
                <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">
                  Upload Payment Proof
                </Text>
                <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">
                  Required — upload your transfer receipt (image or PDF)
                </Text>
              </View>

              {proof ? (
                /* Proof preview */
                <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-3">
                  {proof.mimeType.startsWith('image/') ? (
                    <Image
                      source={{ uri: proof.uri }}
                      style={{ width: '100%', height: 180, borderRadius: 12 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <View className="flex-row items-center gap-3 bg-muted dark:bg-muted-dk rounded-xl p-3">
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-ink dark:text-ink-dk" numberOfLines={1}>
                          {proof.name}
                        </Text>
                        <Text className="text-xs text-dim dark:text-dim-dk">PDF document</Text>
                      </View>
                    </View>
                  )}
                  <View className="flex-row items-center gap-2">
                    <View className="w-2 h-2 rounded-full bg-[#28A745]" />
                    <Text className="flex-1 text-sm font-semibold text-ink dark:text-ink-dk">
                      Proof uploaded
                    </Text>
                    <Pressable
                      className="bg-[#FFF0F0] px-3 py-1.5 rounded-lg active:opacity-75"
                      onPress={removeProof}>
                      <Text className="text-xs font-semibold text-[#C0392B]">Remove</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                /* Upload buttons — dashed style matching car-image */
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    onPress={pickImage}
                    className="active:opacity-70"
                    style={{
                      flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: dashedBorderColor,
                      borderRadius: 20, paddingVertical: 28, alignItems: 'center', gap: 10,
                    }}>
                    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: isDark ? '#3a3a3a' : '#f9fafb', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="images-outline" size={26} color={isDark ? '#888' : '#9ca3af'} />
                    </View>
                    <View style={{ alignItems: 'center', gap: 2 }}>
                      <Text className="text-[14px] font-bold text-ink dark:text-ink-dk">Image</Text>
                      <Text className="text-xs text-dim dark:text-dim-dk">Screenshot / Photo</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={pickPdf}
                    className="active:opacity-70"
                    style={{
                      flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: dashedBorderColor,
                      borderRadius: 20, paddingVertical: 28, alignItems: 'center', gap: 10,
                    }}>
                    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: isDark ? '#3a3a3a' : '#f9fafb', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="document-outline" size={26} color={isDark ? '#888' : '#9ca3af'} />
                    </View>
                    <View style={{ alignItems: 'center', gap: 2 }}>
                      <Text className="text-[14px] font-bold text-ink dark:text-ink-dk">PDF</Text>
                      <Text className="text-xs text-dim dark:text-dim-dk">Bank receipt</Text>
                    </View>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Special instructions */}
        <View className="gap-2">
          <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">
            Special Instructions (optional)
          </Text>
          <TextInput
            className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-[15px] text-ink dark:text-ink-dk"
            style={{ height: 96, textAlignVertical: 'top' }}
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Gate code, parking instructions, allergies to products…"
            placeholderTextColor="#717182"
            multiline
            numberOfLines={4}
          />
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        {isOnlineBanking && !proof && (
          <Text className="text-xs text-dim dark:text-dim-dk text-center mb-3">
            Please upload your payment proof to continue
          </Text>
        )}
        <ScalePressable
          className={`rounded-2xl py-4 items-center ${canProceed ? 'bg-ink dark:bg-ink-dk' : 'bg-surface dark:bg-surface-dk'}`}
          onPress={handleNext}
          disabled={!canProceed}>
          <Text className={`text-base font-bold ${canProceed ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
            Review Booking
          </Text>
        </ScalePressable>
      </View>

      <Modal
        visible={qrModalVisible}
        animationType="fade"
        transparent
        presentationStyle="overFullScreen"
        onRequestClose={() => setQrModalVisible(false)}>
        <View className="flex-1 bg-black/90 px-6 py-10 justify-center">
          <Pressable
            className="absolute right-5 top-12 w-11 h-11 rounded-full bg-white/15 items-center justify-center active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel="Close payment QR code"
            onPress={() => setQrModalVisible(false)}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>

          <View className="items-center gap-5">
            <View className="bg-white rounded-3xl p-4">
              <Image
                source={QR_IMAGE}
                style={{ width: largeQrSize, height: largeQrSize }}
                resizeMode="contain"
              />
            </View>
            <Text className="text-base font-bold text-white text-center">Payment QR Code</Text>
            <Pressable
              className="bg-white rounded-xl px-5 py-3 flex-row items-center gap-2 active:opacity-80"
              onPress={saveQrCode}>
              <Ionicons name="save-outline" size={18} color="#111827" />
              <Text className="text-sm font-bold text-[#111827]">
                Save QR
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
