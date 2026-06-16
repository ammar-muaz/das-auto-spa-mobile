import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { SafeAreaView } from '@/components/safe-area';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';

type DirtLevel = 'Clean' | 'Moderate' | 'Very Dirty';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const MAX_ANALYSIS_IMAGE_DIMENSION = 1280;
const ANALYSIS_IMAGE_QUALITY = 0.68;

const DIRT_CONFIG: Record<DirtLevel, {
  bg: string; border: string; titleColor: string;
  badgeBg: string; badgeText: string; sub: string; desc: string;
}> = {
  Clean: {
    bg: '#f0fdf4', border: '#bbf7d0', titleColor: '#16a34a',
    badgeBg: '#dcfce7', badgeText: '#15803d',
    sub: 'Minimal dust detected',
    desc: 'Your car looks well-maintained. A basic wash should be sufficient.',
  },
  Moderate: {
    bg: '#fefce8', border: '#fef08a', titleColor: '#ca8a04',
    badgeBg: '#fef9c3', badgeText: '#a16207',
    sub: 'Noticeable dirt or grime',
    desc: 'Your car has visible dirt. A standard wash is recommended.',
  },
  'Very Dirty': {
    bg: '#fff1f2', border: '#fecdd3', titleColor: '#dc2626',
    badgeBg: '#fee2e2', badgeText: '#b91c1c',
    sub: 'Heavy mud or thick stains',
    desc: 'Your car needs a thorough cleaning. A premium wash package is recommended.',
  },
};

export default function CarImageScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { draft, updateDraft } = useBookingDraft();

  const [imageUri, setImageUri] = useState<string | null>(draft.aiAnalysis?.imageUrl ?? null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageType, setImageType] = useState('image/jpeg');
  const [analyzing, setAnalyzing] = useState(false);
  const [preparingImage, setPreparingImage] = useState(false);
  const [result, setResult] = useState<DirtLevel | null>((draft.aiAnalysis?.dirtLevel as DirtLevel) ?? null);
  const [error, setError] = useState('');
  async function launchGallery() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled || !res.assets?.[0]) return;
    await applyAsset(res.assets[0]);
  }

  async function launchCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled || !res.assets?.[0]) return;
    await applyAsset(res.assets[0]);
  }

  async function applyAsset(asset: ImagePicker.ImagePickerAsset) {
    setPreparingImage(true);
    setResult(null);
    setError('');
    try {
      const longestSide = Math.max(asset.width, asset.height);
      const resizeAction = longestSide > MAX_ANALYSIS_IMAGE_DIMENSION
        ? asset.width >= asset.height
          ? { resize: { width: MAX_ANALYSIS_IMAGE_DIMENSION } }
          : { resize: { height: MAX_ANALYSIS_IMAGE_DIMENSION } }
        : null;
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        resizeAction ? [resizeAction] : [],
        {
          base64: true,
          compress: ANALYSIS_IMAGE_QUALITY,
          format: ImageManipulator.SaveFormat.JPEG,
        },
      );

      if (!compressed.base64) throw new Error('Unable to prepare image for analysis.');

      setImageUri(compressed.uri);
      setImageBase64(compressed.base64);
      setImageType('image/jpeg');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to prepare image for analysis.';
      setImageUri(null);
      setImageBase64(null);
      setError(msg);
    } finally {
      setPreparingImage(false);
    }
  }

  async function readJsonResponse(res: Response) {
    const text = await res.text();
    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      const message = res.ok
        ? 'Analysis returned an invalid response. Please try again.'
        : text.slice(0, 140) || 'Analysis failed. Please try again.';
      throw new Error(message);
    }
  }

  function removeImage() {
    setImageUri(null);
    setImageBase64(null);
    setResult(null);
    setError('');
    updateDraft({ aiAnalysis: undefined });
  }

  async function handleAnalyze() {
    if (!imageBase64) return;
    setAnalyzing(true);
    setError('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch(`${API_URL}/api/analyze-car`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ imageBase64, mediaType: imageType }),
      });
      const json = await readJsonResponse(res);
      if (!res.ok) throw new Error(json.error ?? 'Analysis failed');
      if (json.isCar === false)
        throw new Error('No car detected. Please upload a clear photo of your vehicle.');
      const dirtLevel: DirtLevel = json.dirtLevel ?? 'Moderate';
      setResult(dirtLevel);
      updateDraft({ aiAnalysis: { dirtLevel, imageUrl: imageUri ?? '' } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Analysis failed. Please try again.';
      if (msg.includes('No car')) {
        setImageUri(null);
        setImageBase64(null);
        setResult(null);
        updateDraft({ aiAnalysis: undefined });
      }
      setError(msg);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleSkip() {
    updateDraft({ aiAnalysis: undefined });
    router.push('/book/service');
  }

  const dashedBorderColor = isDark ? '#4a4a5a' : '#d1d5db';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Nav header */}
      <View className="flex-row items-center px-4 py-3">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-xs text-dim dark:text-dim-dk">Step 2 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '29%' }} />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 120, gap: 20 }}
        showsVerticalScrollIndicator={false}>

        {/* Page header — mirrors web card header */}
        <View className="flex-row items-center gap-4">
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#f3e8ff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sparkles" size={22} color="#9333ea" />
          </View>
          <View className="flex-1">
            <Text className="text-[22px] font-bold text-ink dark:text-ink-dk">AI Car Analysis</Text>
            <Text className="text-sm text-dim dark:text-dim-dk">Step 2: Analysis for smart recommendation</Text>
          </View>
        </View>

        {/* How it works — purple box, exact web copy */}
        <View style={{ backgroundColor: '#faf5ff', borderWidth: 1, borderColor: '#e9d5ff', borderRadius: 16, padding: 16, gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#581c87' }}>How it works</Text>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, color: '#7e22ce', lineHeight: 20 }}>
              {"• Upload a clear photo of your vehicle's exterior."}
            </Text>
            <Text style={{ fontSize: 13, color: '#7e22ce', lineHeight: 20 }}>• Our AI detects the dirt level.</Text>
            <Text style={{ fontSize: 13, color: '#7e22ce', lineHeight: 20 }}>• Get a personalized package recommendation instantly.</Text>
          </View>
        </View>

        {/* Upload area */}
        {!imageUri ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {/* Gallery */}
              <Pressable
                onPress={launchGallery}
                className="active:opacity-70"
                style={{
                  flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: dashedBorderColor,
                  borderRadius: 20, paddingVertical: 28, alignItems: 'center', gap: 10,
                }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: isDark ? '#3a3a3a' : '#f9fafb', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="images-outline" size={26} color={isDark ? '#888' : '#9ca3af'} />
                </View>
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <Text className="text-[14px] font-bold text-ink dark:text-ink-dk">Gallery</Text>
                  <Text className="text-xs text-dim dark:text-dim-dk">JPG, PNG</Text>
                </View>
              </Pressable>

              {/* Camera */}
              <Pressable
                onPress={launchCamera}
                className="active:opacity-70"
                style={{
                  flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: dashedBorderColor,
                  borderRadius: 20, paddingVertical: 28, alignItems: 'center', gap: 10,
                }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: isDark ? '#3a3a3a' : '#f9fafb', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="camera-outline" size={26} color={isDark ? '#888' : '#9ca3af'} />
                </View>
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <Text className="text-[14px] font-bold text-ink dark:text-ink-dk">Take Photo</Text>
                  <Text className="text-xs text-dim dark:text-dim-dk">Use camera</Text>
                </View>
              </Pressable>
            </View>
          </View>
        ) : (
          /* Image preview with X button */
          <View style={{ borderRadius: 16, overflow: 'hidden' }}>
            <Image
              source={{ uri: imageUri }}
              style={{ width: '100%', height: 220 }}
              resizeMode="cover"
            />
            <Pressable
              onPress={removeImage}
              className="active:opacity-70"
              style={{
                position: 'absolute', top: 12, right: 12,
                backgroundColor: 'rgba(0,0,0,0.55)',
                borderRadius: 20, width: 34, height: 34,
                alignItems: 'center', justifyContent: 'center',
              }}>
              <Ionicons name="close" size={18} color="#fff" />
            </Pressable>
          </View>
        )}

        {/* Error */}
        {error ? (
          <View style={{ backgroundColor: '#fff1f2', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Ionicons name="warning-outline" size={16} color="#dc2626" style={{ marginTop: 1 }} />
            <Text style={{ flex: 1, color: '#dc2626', fontSize: 13, fontWeight: '600' }}>{error}</Text>
          </View>
        ) : null}

        {/* Analyze button */}
        {imageUri && !result && (
          <Pressable
            style={{
              backgroundColor: analyzing ? '#e5e7eb' : '#111827',
              borderRadius: 16, paddingVertical: 16,
              alignItems: 'center', flexDirection: 'row',
              justifyContent: 'center', gap: 8,
            }}
            onPress={handleAnalyze}
            disabled={analyzing || preparingImage}>
            {analyzing || preparingImage ? (
              <>
                <ActivityIndicator color="#6b7280" size="small" />
                <Text style={{ color: '#6b7280', fontSize: 16, fontWeight: '700' }}>
                  {preparingImage ? 'Preparing image...' : 'AI is analyzing...'}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="sparkles" size={18} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Analyze Car with AI</Text>
              </>
            )}
          </Pressable>
        )}

        {/* Result card */}
        {result && (
          <View style={{ gap: 12 }}>
            <View style={{
              backgroundColor: DIRT_CONFIG[result].bg,
              borderWidth: 2,
              borderColor: DIRT_CONFIG[result].border,
              borderRadius: 16,
              padding: 20,
              gap: 10,
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: DIRT_CONFIG[result].titleColor }}>
                  {result}
                </Text>
                <View style={{ backgroundColor: DIRT_CONFIG[result].badgeBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: DIRT_CONFIG[result].badgeText }}>
                    {DIRT_CONFIG[result].sub}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 13, lineHeight: 20, color: DIRT_CONFIG[result].titleColor }}>
                {DIRT_CONFIG[result].desc}
              </Text>
            </View>

            {/* Use Recommendation */}
            <Pressable
              style={{
                backgroundColor: '#111827', borderRadius: 16,
                paddingVertical: 16, flexDirection: 'row',
                alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
              className="active:opacity-75"
              onPress={() => router.push('/book/service')}>
              <Ionicons name="sparkles" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Use Recommendation</Text>
            </Pressable>

            {/* Re-analyze */}
            <Pressable
              style={{
                backgroundColor: isDark ? '#2b2b2b' : '#fff',
                borderWidth: 1, borderColor: isDark ? '#3a3a4a' : '#e5e7eb',
                borderRadius: 16, paddingVertical: 14,
                alignItems: 'center',
              }}
              className="active:opacity-75"
              onPress={removeImage}>
              <Text style={{ color: isDark ? '#b0b0b8' : '#374151', fontSize: 15, fontWeight: '600' }}>Re-analyze</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        <Pressable
          style={{
            backgroundColor: isDark ? '#2b2b2b' : '#f9fafb',
            borderWidth: 1, borderColor: isDark ? '#3a3a4a' : '#f3f4f6',
            borderRadius: 16, paddingVertical: 16,
            alignItems: 'center',
            opacity: analyzing || preparingImage ? 0.5 : 1,
          }}
          onPress={handleSkip}
          disabled={analyzing || preparingImage}>
          <Text style={{ color: isDark ? '#b0b0b8' : '#4b5563', fontSize: 15, fontWeight: '700' }}>
            Skip AI & Choose Package Manually
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
