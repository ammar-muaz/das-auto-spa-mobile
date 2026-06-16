import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SafeAreaView } from '@/components/safe-area';
import { useAuth } from '@/context/auth';

interface GuideSection {
  icon: string;
  iconColor: string;
  iconBg: string;
  iconBgDark: string;
  title: string;
  steps: string[];
}

const CUSTOMER_SECTIONS: GuideSection[] = [
  {
    icon: 'car-outline', iconColor: '#2563EB', iconBg: '#EFF6FF', iconBgDark: '#1e2d4a',
    title: 'How to Book a Car Wash',
    steps: [
      'From your home screen, tap Book a Service.',
      'Enter your car details — make, model, colour, and plate number — then upload a photo.',
      'Select the service package that suits you.',
      'Choose your preferred date and time slot, then enter your location.',
      'Review your booking summary and confirm.',
      'Complete payment to finalise your booking.',
    ],
  },
  {
    icon: 'card-outline', iconColor: '#16A34A', iconBg: '#F0FDF4', iconBgDark: '#1a2e20',
    title: 'How to Pay',
    steps: [
      'Payment is made at the end of the booking flow on the Payment page.',
      'Once paid, your booking status changes to Confirmed.',
      'You will receive a notification confirming your payment.',
    ],
  },
  {
    icon: 'calendar-outline', iconColor: '#D97706', iconBg: '#FFFBEB', iconBgDark: '#2e2410',
    title: 'How to Reschedule a Booking',
    steps: [
      'Go to My Bookings from the bottom navigation.',
      'Find the booking you want to reschedule (only Pending, Confirmed, or Assigned bookings can be rescheduled).',
      'Tap the booking to open it, then tap Reschedule and pick a new date and time slot.',
      'Confirm the change — the new schedule is saved immediately.',
    ],
  },
  {
    icon: 'close-circle-outline', iconColor: '#DC2626', iconBg: '#FEF2F2', iconBgDark: '#2e1a1a',
    title: 'How to Cancel a Booking',
    steps: [
      'Go to My Bookings from the bottom navigation.',
      'Find the booking you want to cancel and tap to open it.',
      'Tap the Cancel button and confirm in the popup.',
      'If the booking was paid, the admin will process a refund.',
    ],
  },
  {
    icon: 'star-outline', iconColor: '#D97706', iconBg: '#FFFBEB', iconBgDark: '#2e2410',
    title: 'How to Leave a Review',
    steps: [
      'Once a booking is marked Completed, it appears in your Reviews tab.',
      'Tap Leave Review, choose a star rating (1–5), and optionally add a comment.',
      'Submit your review — you can view it anytime in the Reviews tab.',
    ],
  },
  {
    icon: 'notifications-outline', iconColor: '#7C3AED', iconBg: '#F5F3FF', iconBgDark: '#221a3a',
    title: 'Notifications',
    steps: [
      'You\'ll be notified when your booking is confirmed, assigned, updated, or completed.',
      'Tap any notification to see the full details.',
    ],
  },
];

const PROVIDER_SECTIONS: GuideSection[] = [
  {
    icon: 'clipboard-outline', iconColor: '#2563EB', iconBg: '#EFF6FF', iconBgDark: '#1e2d4a',
    title: 'Viewing Your Jobs',
    steps: [
      'The Job Dashboard shows all bookings assigned to you.',
      'The Today tab shows only today\'s jobs sorted by time slot.',
      'The All Jobs tab shows every assigned booking across all dates.',
      'Tap any job card to see full booking details.',
    ],
  },
  {
    icon: 'checkmark-circle-outline', iconColor: '#16A34A', iconBg: '#F0FDF4', iconBgDark: '#1a2e20',
    title: 'Updating Job Status',
    steps: [
      'Open a job from the Job Dashboard.',
      'Use the status button to update: En Route → In Progress → Completion Pending.',
      'Upload a proof-of-completion photo when the job is done.',
      'The admin will mark the booking as Completed after reviewing.',
    ],
  },
  {
    icon: 'calendar-clear-outline', iconColor: '#D97706', iconBg: '#FFFBEB', iconBgDark: '#2e2410',
    title: 'How to Request Leave',
    steps: [
      'Go to Leave from the bottom navigation.',
      'Tap Request Leave and fill in the date, leave type, and any notes.',
      'Submit the request — the admin will be notified.',
      'Once approved, you will receive a notification.',
      'On your leave date, you will not be assigned to new bookings.',
    ],
  },
  {
    icon: 'time-outline', iconColor: '#7C3AED', iconBg: '#F5F3FF', iconBgDark: '#221a3a',
    title: 'Job History',
    steps: [
      'Your completed and past jobs are shown in the Jobs tab.',
      'Use the status filter to view Completed or Cancelled jobs.',
      'Customer ratings are shown on completed jobs when available.',
    ],
  },
  {
    icon: 'star-outline', iconColor: '#D97706', iconBg: '#FFFBEB', iconBgDark: '#2e2410',
    title: 'My Reviews',
    steps: [
      'Customer reviews appear on completed job cards in the Jobs tab.',
      'Each review shows the star rating and optional customer comment.',
    ],
  },
];

export default function HelpScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const dimColor = isDark ? '#b8b8b8' : '#717182';
  const inkColor = isDark ? '#e2e2e2' : '#111827';

  const isProvider = profile?.role === 'serviceProvider';
  const sections = isProvider ? PROVIDER_SECTIONS : CUSTOMER_SECTIONS;
  const roleLabel = isProvider ? 'Service provider' : 'Customer';

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dk" edges={['top']}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
        <Pressable
          onPress={() => router.back()}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={24} color={inkColor} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: inkColor }}>Help & Guide</Text>
          <Text style={{ fontSize: 11, color: dimColor, marginTop: 1 }}>{roleLabel} guide</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 14, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}>

        {/* Intro banner */}
        <View style={{
          backgroundColor: isDark ? '#1e2d4a' : '#EFF6FF',
          borderRadius: 16, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center',
        }}>
          <View style={{
            width: 42, height: 42, borderRadius: 21,
            backgroundColor: isDark ? '#2563EB33' : '#DBEAFE',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Ionicons name="help-circle" size={24} color="#2563EB" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: inkColor }}>
              Everything you need to know
            </Text>
            <Text style={{ fontSize: 12, color: dimColor, marginTop: 2, lineHeight: 17 }}>
              Step-by-step guides for using Das Auto Spa as a {roleLabel.toLowerCase()}.
            </Text>
          </View>
        </View>

        {/* Guide sections */}
        {sections.map((section, idx) => (
          <View
            key={idx}
            style={{
              backgroundColor: isDark ? '#2b2b2b' : '#fff',
              borderRadius: 18,
              borderWidth: 1,
              borderColor: isDark ? '#3a3a3a' : '#f0f0f0',
              padding: 16, gap: 12,
            }}>
            {/* Section header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{
                width: 40, height: 40, borderRadius: 12,
                backgroundColor: isDark ? section.iconBgDark : section.iconBg,
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Ionicons name={section.icon as any} size={20} color={section.iconColor} />
              </View>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: inkColor }}>
                {section.title}
              </Text>
            </View>

            {/* Divider */}
            <View style={{ height: 1, backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6' }} />

            {/* Steps */}
            <View style={{ gap: 10 }}>
              {section.steps.map((step, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <View style={{
                    width: 22, height: 22, borderRadius: 11, flexShrink: 0,
                    backgroundColor: isDark ? '#3a3a3a' : '#f3f4f6',
                    alignItems: 'center', justifyContent: 'center', marginTop: 1,
                  }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: dimColor }}>{i + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, fontSize: 13, color: dimColor, lineHeight: 20 }}>
                    {step}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
