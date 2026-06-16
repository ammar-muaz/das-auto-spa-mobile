import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

const remKey = (id: string) => `reminder_${id}`;
type Stored = { id1: string | null; id2: string | null };

function parseStart(isoDate: string, timeSlot: string): Date | null {
  const part = timeSlot.split(' - ')[0]?.trim();
  if (!part) return null;
  const m = part.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (m[3].toUpperCase() === 'PM' && h !== 12) h += 12;
  if (m[3].toUpperCase() === 'AM' && h === 12) h = 0;
  const d = new Date(`${isoDate}T00:00:00`);
  d.setHours(h, min, 0, 0);
  return d;
}

async function trySchedule(date: Date, title: string, body: string): Promise<string | null> {
  if (date.getTime() <= Date.now()) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleBookingReminders(
  bookingId: string,
  isoDate: string,
  timeSlot: string,
  serviceName: string,
): Promise<boolean> {
  const start = parseStart(isoDate, timeSlot);
  if (!start) return false;
  const slotTime = timeSlot.split(' - ')[0]?.trim() ?? timeSlot;
  const id1 = await trySchedule(
    new Date(start.getTime() - 86_400_000),
    'Booking Tomorrow',
    `Your ${serviceName} is tomorrow at ${slotTime}.`,
  );
  const id2 = await trySchedule(
    new Date(start.getTime() - 3_600_000),
    'Booking in 1 Hour',
    `Your ${serviceName} starts in 1 hour at ${slotTime}.`,
  );
  if (!id1 && !id2) return false;
  await AsyncStorage.setItem(remKey(bookingId), JSON.stringify({ id1, id2 }));
  return true;
}

export async function cancelBookingReminders(bookingId: string): Promise<void> {
  const raw = await AsyncStorage.getItem(remKey(bookingId));
  if (!raw) return;
  const { id1, id2 } = JSON.parse(raw) as Stored;
  if (id1) await Notifications.cancelScheduledNotificationAsync(id1).catch(() => {});
  if (id2) await Notifications.cancelScheduledNotificationAsync(id2).catch(() => {});
  await AsyncStorage.removeItem(remKey(bookingId));
}

export async function hasReminder(bookingId: string): Promise<boolean> {
  return (await AsyncStorage.getItem(remKey(bookingId))) !== null;
}

export function canScheduleReminders(isoDate: string, timeSlot: string): boolean {
  const start = parseStart(isoDate, timeSlot);
  if (!start) return false;
  const oneHourBefore = new Date(start.getTime() - 3_600_000);
  return oneHourBefore.getTime() > Date.now();
}

export async function getRemindersEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem('reminders_enabled');
  return val !== 'false';
}

export async function setRemindersEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem('reminders_enabled', enabled ? 'true' : 'false');
}
