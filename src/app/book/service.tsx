import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { ScalePressable } from '@/components/scale-pressable';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';
import { Service } from '@/types';

type DirtLevel = 'Clean' | 'Moderate' | 'Very Dirty';

const DIRT_CONFIG = {
  Clean: { color: '#155724', bg: '#D4EDDA' },
  Moderate: { color: '#856404', bg: '#FFF3CD' },
  'Very Dirty': { color: '#721C24', bg: '#F8D7DA' },
};

function getRecommendedServiceId(services: Service[], dirtLevel: DirtLevel): string | null {
  const lower = services.map(s => ({ ...s, nameLower: s.name.toLowerCase() }));
  if (dirtLevel === 'Clean') return lower.find(s => s.nameLower.includes('basic'))?.id ?? null;
  if (dirtLevel === 'Moderate') return lower.find(s => s.nameLower.includes('premium'))?.id ?? null;
  if (dirtLevel === 'Very Dirty') return lower.find(s => s.nameLower.includes('full'))?.id ?? null;
  return null;
}

export default function SelectServiceScreen() {
  const router = useRouter();
  const { draft, updateDraft } = useBookingDraft();
  const isDark = useColorScheme() === 'dark';
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(draft.service?.id ?? null);

  const aiAnalysis = draft.aiAnalysis;

  useEffect(() => {
    supabase
      .from('services')
      .select('*')
      .eq('is_active', true)
      .order('price')
      .then(({ data }) => {
        if (data) {
          const svcs = data as Service[];
          setServices(svcs);
          if (!selected && aiAnalysis?.dirtLevel) {
            const rec = getRecommendedServiceId(svcs, aiAnalysis.dirtLevel as DirtLevel);
            if (rec) setSelected(rec);
          }
        }
        setLoading(false);
      });
  }, []);

  function handleNext() {
    const service = services.find(s => s.id === selected);
    if (!service) return;
    updateDraft({ service });
    router.push('/book/schedule');
  }

  const recommendedId = aiAnalysis?.dirtLevel
    ? getRecommendedServiceId(services, aiAnalysis.dirtLevel as DirtLevel)
    : null;

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3 gap-2">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Select Package</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 3 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '43%' }} />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 12 }}
        showsVerticalScrollIndicator={false}>

        <Text className="text-[22px] font-black text-ink dark:text-ink-dk">Choose a package</Text>
        <Text className="text-sm text-dim dark:text-dim-dk -mt-1">All services include eco-friendly products</Text>

        {/* AI Recommendation Banner */}
        {aiAnalysis && (
          <View style={{ backgroundColor: '#6D28D9', borderRadius: 20, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            {aiAnalysis.imageUrl ? (
              <Image source={{ uri: aiAnalysis.imageUrl }} style={{ width: 72, height: 72, borderRadius: 12 }} resizeMode="cover" />
            ) : null}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="sparkles" size={15} color="#fff" />
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#fff' }}>AI Recommendation</Text>
              </View>
              <Text style={{ fontSize: 13, color: '#DDD6FE' }}>
                Detected{' '}
                <Text style={{ fontWeight: '700', color: '#fff', textDecorationLine: 'underline' }}>
                  {aiAnalysis.dirtLevel}
                </Text>{' '}
                dirt level
              </Text>
              <View style={{
                alignSelf: 'flex-start',
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderRadius: 20,
                marginTop: 2,
                backgroundColor: DIRT_CONFIG[aiAnalysis.dirtLevel as DirtLevel]?.bg ?? '#EEE',
              }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: DIRT_CONFIG[aiAnalysis.dirtLevel as DirtLevel]?.color ?? '#333' }}>
                  AI Analysis Complete
                </Text>
              </View>
            </View>
          </View>
        )}

        {loading ? (
          <ActivityIndicator color="#030213" style={{ marginTop: 40 }} />
        ) : (
          <View className="gap-3">
            {services.map(service => {
              const isSelected = service.id === selected;
              const isRecommended = service.id === recommendedId;
              return (
                <ScalePressable
                  key={service.id}
                  className={`rounded-2xl p-4 gap-2 border-2 ${
                    isSelected
                      ? 'bg-muted dark:bg-muted-dk border-ink dark:border-ink-dk'
                      : isRecommended
                        ? 'bg-surface dark:bg-surface-dk border-transparent'
                        : 'bg-surface dark:bg-surface-dk border-transparent'
                  }`}
                  style={isRecommended && !isSelected ? { borderColor: '#7C3AED' } : undefined}
                  onPress={() => setSelected(service.id)}>

                  {isRecommended && (
                    <View style={{ alignSelf: 'flex-start', backgroundColor: '#7C3AED', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, marginBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name="star" size={11} color="#fff" />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#fff' }}>AI Recommended</Text>
                    </View>
                  )}

                  <View className="flex-row justify-between items-start">
                    <View className="flex-row items-center gap-2 flex-1">
                      <Text className={`text-[17px] font-bold ${isSelected ? 'text-ink dark:text-ink-dk' : 'text-ink dark:text-ink-dk'}`}>
                        {service.name}
                      </Text>
                      {isSelected && <Ionicons name="checkmark" size={16} color={inkColor} />}
                    </View>
                    <Text className="text-xl font-black text-ink dark:text-ink-dk">RM {service.price.toFixed(0)}</Text>
                  </View>

                  <Text className="text-sm text-dim dark:text-dim-dk leading-[18px]">{service.description}</Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="timer-outline" size={12} color={dimColor} />
                    <Text className="text-xs text-dim dark:text-dim-dk">{service.duration}</Text>
                  </View>

                  {service.features?.length > 0 && (
                    <View className="gap-1 mt-1">
                      {service.features.slice(0, 4).map((f: string, i: number) => (
                        <View key={i} className="flex-row gap-1.5 items-start">
                          <Ionicons name="checkmark" size={12} color={dimColor} style={{ marginTop: 1 }} />
                          <Text className="text-xs text-dim dark:text-dim-dk flex-1">{f}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </ScalePressable>
              );
            })}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom bar */}
      <View className="p-5 pb-8 border-t border-edge dark:border-edge-dk bg-canvas dark:bg-canvas-dk">
        <ScalePressable
          className={`rounded-2xl py-4 items-center ${selected ? 'bg-ink dark:bg-ink-dk' : 'bg-surface dark:bg-surface-dk'}`}
          onPress={handleNext}
          disabled={!selected}>
          <Text className={`text-base font-bold ${selected ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
            Continue
          </Text>
        </ScalePressable>
      </View>
    </SafeAreaView>
  );
}
