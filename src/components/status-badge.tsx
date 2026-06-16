import { StyleSheet, Text, View } from 'react-native';

import { BookingStatus } from '@/types';

const STATUS_CONFIG: Record<BookingStatus, { bg: string; text: string; label: string }> = {
  Pending: { bg: '#FFF3CD', text: '#856404', label: 'Pending' },
  Confirmed: { bg: '#D1ECF1', text: '#0C5460', label: 'Confirmed' },
  Assigned: { bg: '#CCE5FF', text: '#004085', label: 'Assigned' },
  'En Route': { bg: '#E2D9F3', text: '#4A2C8A', label: 'En Route' },
  'In Progress': { bg: '#D4EDDA', text: '#155724', label: 'In Progress' },
  'Completion Pending': { bg: '#FFF3CD', text: '#856404', label: 'Completing' },
  'Issue/Delayed': { bg: '#F8D7DA', text: '#721C24', label: 'Issue' },
  Completed: { bg: '#D4EDDA', text: '#155724', label: 'Completed' },
  Cancelled: { bg: '#F8D7DA', text: '#721C24', label: 'Cancelled' },
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.Pending;
  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Text style={[styles.text, { color: config.text }]}>{config.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 11, fontWeight: '700' },
});
