import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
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
import { ScalePressable } from '@/components/scale-pressable';
import { useAuth } from '@/context/auth';
import { useBookingDraft } from '@/context/booking-draft';
import { supabase } from '@/lib/supabase';

const CAR_TYPES = ['Sedan', 'SUV', 'Hatchback', 'MPV', 'Pickup', 'Coupe'];

interface SavedCar {
  id: string;
  car_brand: string;
  car_model: string;
  car_type: string;
  plate_number: string;
  car_color: string;
}

export default function CarDetailsScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { profile } = useAuth();
  const { draft, updateDraft } = useBookingDraft();

  const [carBrand, setCarBrand] = useState(draft.carDetails?.carBrand ?? '');
  const [carModel, setCarModel] = useState(draft.carDetails?.carModel ?? '');
  const [carType, setCarType] = useState(draft.carDetails?.carType ?? '');
  const [plateNumber, setPlateNumber] = useState(draft.carDetails?.plateNumber ?? '');
  const [carColor, setCarColor] = useState(draft.carDetails?.carColor ?? '');

  const [savedCars, setSavedCars] = useState<SavedCar[]>([]);
  const [saveCar, setSaveCar] = useState(false);

  const isValid = carBrand && carModel && carType && plateNumber && carColor;

  useEffect(() => {
    if (!profile?.id) return;
    supabase
      .from('saved_cars')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setSavedCars(data as SavedCar[]); });
  }, [profile?.id]);

  function selectSavedCar(car: SavedCar) {
    setCarBrand(car.car_brand);
    setCarModel(car.car_model);
    setCarType(car.car_type);
    setPlateNumber(car.plate_number);
    setCarColor(car.car_color);
  }

  function clearForm() {
    setCarBrand('');
    setCarModel('');
    setCarType('');
    setPlateNumber('');
    setCarColor('');
  }

  async function deleteSavedCar(id: string) {
    await supabase.from('saved_cars').delete().eq('id', id);
    setSavedCars(prev => prev.filter(c => c.id !== id));
  }

  async function handleNext() {
    if (!isValid) return;
    updateDraft({ carDetails: { carBrand, carModel, carType, plateNumber, carColor } });

    if (saveCar && profile?.id) {
      const alreadySaved = savedCars.some(
        c => c.plate_number.toUpperCase() === plateNumber.toUpperCase()
      );
      if (!alreadySaved) {
        const { data: newCar } = await supabase
          .from('saved_cars')
          .insert({
            user_id: profile.id,
            car_brand: carBrand,
            car_model: carModel,
            car_type: carType,
            plate_number: plateNumber,
            car_color: carColor,
          })
          .select()
          .single();
        if (newCar) setSavedCars(prev => [newCar as SavedCar, ...prev]);
      }
    }

    router.push('/book/car-image');
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center px-4 py-3 gap-2">
        <Pressable className="w-10 h-10 items-center justify-center" onPress={() => router.back()}>
          <Text className="text-[30px] text-ink dark:text-ink-dk leading-9">‹</Text>
        </Pressable>
        <View className="flex-1 items-center">
          <Text className="text-[17px] font-bold text-ink dark:text-ink-dk">Car Details</Text>
          <Text className="text-xs text-dim dark:text-dim-dk">Step 1 of 7</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Progress bar */}
      <View className="h-1 bg-surface dark:bg-surface-dk mx-5">
        <View className="h-full bg-ink dark:bg-ink-dk rounded" style={{ width: '14%' }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 20 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>

        <View className="flex-row items-center justify-between -mb-1">
          <Text className="text-[22px] font-black text-ink dark:text-ink-dk">Your vehicle</Text>
          {(carBrand || carModel || carType || plateNumber || carColor) ? (
            <Pressable onPress={clearForm} className="active:opacity-60">
              <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Clear</Text>
            </Pressable>
          ) : null}
        </View>
        <Text className="text-sm text-dim dark:text-dim-dk -mt-3">Tell us about the car we'll be washing</Text>

        {/* Saved cars quick-select */}
        {savedCars.length > 0 && (
          <View className="gap-2">
            <Text className="text-xs font-bold text-dim dark:text-dim-dk uppercase tracking-[0.5px]">Saved Cars</Text>
            {savedCars.map(car => (
              <View key={car.id} className="bg-surface dark:bg-surface-dk rounded-xl flex-row items-center">
                <Pressable
                  className="flex-1 px-4 py-3 active:opacity-75"
                  onPress={() => selectSavedCar(car)}>
                  <Text className="text-[15px] font-semibold text-ink dark:text-ink-dk">
                    {car.car_brand} {car.car_model}
                  </Text>
                  <Text className="text-xs text-dim dark:text-dim-dk mt-0.5">
                    {car.plate_number} · {car.car_type} · {car.car_color}
                  </Text>
                </Pressable>
                <Pressable
                  className="w-11 py-3 items-center justify-center active:opacity-60"
                  onPress={() => deleteSavedCar(car.id)}>
                  <Text className="text-xl text-dim dark:text-dim-dk leading-none">×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Form fields */}
        <View className="gap-4">
          <View className="gap-1.5">
            <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Car Brand</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk"
              value={carBrand}
              onChangeText={setCarBrand}
              placeholder="e.g. Toyota, Honda, Proton"
              placeholderTextColor="#717182"
              autoCapitalize="words"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Car Model</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk"
              value={carModel}
              onChangeText={setCarModel}
              placeholder="e.g. Camry, Civic, Saga"
              placeholderTextColor="#717182"
              autoCapitalize="words"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Car Type</Text>
            <View className="flex-row flex-wrap gap-2">
              {CAR_TYPES.map(type => (
                <Pressable
                  key={type}
                  className={`px-4 py-2 rounded-full ${carType === type ? 'bg-ink dark:bg-ink-dk' : 'bg-surface dark:bg-surface-dk'}`}
                  onPress={() => setCarType(type)}>
                  <Text className={`text-sm font-semibold ${carType === type ? 'text-canvas dark:text-canvas-dk' : 'text-dim dark:text-dim-dk'}`}>
                    {type}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Plate Number</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk"
              value={plateNumber}
              onChangeText={text => setPlateNumber(text.toUpperCase())}
              placeholder="e.g. WXY 1234"
              placeholderTextColor="#717182"
              autoCapitalize="characters"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-semibold text-dim dark:text-dim-dk">Car Color</Text>
            <TextInput
              className="bg-surface dark:bg-surface-dk rounded-xl px-4 py-3.5 text-base text-ink dark:text-ink-dk"
              value={carColor}
              onChangeText={setCarColor}
              placeholder="e.g. White, Black, Silver"
              placeholderTextColor="#717182"
              autoCapitalize="words"
            />
          </View>
        </View>

        {/* Save toggle */}
        <Pressable
          className="flex-row items-center gap-3 py-1 active:opacity-75"
          onPress={() => setSaveCar(v => !v)}>
          <View className={`w-5 h-5 rounded border-2 items-center justify-center ${
            saveCar ? 'bg-ink dark:bg-ink-dk border-ink dark:border-ink-dk' : 'border-muted dark:border-muted-dk'
          }`}>
            {saveCar && <Ionicons name="checkmark" size={11} color={isDark ? '#111827' : '#fff'} />}
          </View>
          <Text className="text-sm text-dim dark:text-dim-dk">Save this car for future bookings</Text>
        </Pressable>

        {draft.service && (
          <View className="bg-surface dark:bg-surface-dk rounded-2xl p-4 gap-1.5">
            <Text className="text-xs font-semibold text-dim dark:text-dim-dk uppercase tracking-wide">Selected Service</Text>
            <View className="flex-row justify-between">
              <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">{draft.service.name}</Text>
              <Text className="text-[15px] font-bold text-ink dark:text-ink-dk">RM {draft.service.price.toFixed(0)}</Text>
            </View>
          </View>
        )}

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
