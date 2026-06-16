import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface Props {
  value: string;
  onChange: (date: string) => void;
  minDate?: Date;
  maxDate?: Date;
  accentColor?: string;
  textColor?: string;
  bgColor?: string;
  mutedColor?: string;
  disabledDates?: string[];
}

function buildRows(cells: (number | null)[]): (number | null)[][] {
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const row = cells.slice(i, i + 7);
    while (row.length < 7) row.push(null);
    rows.push(row);
  }
  return rows;
}

function padDate(n: number) {
  return String(n).padStart(2, '0');
}

export function MiniCalendar({
  value,
  onChange,
  minDate,
  maxDate,
  accentColor = '#1a7fe8',
  textColor = '#000',
  bgColor = '#F5F5F5',
  mutedColor = '#999',
  disabledDates = [],
}: Props) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const effectiveMin = (() => {
    const d = minDate ? new Date(minDate) : new Date(today);
    d.setHours(0, 0, 0, 0);
    return d;
  })();
  const effectiveMax = (() => {
    const d = maxDate ? new Date(maxDate) : new Date(today.getFullYear(), today.getMonth() + 2, 0);
    d.setHours(0, 0, 0, 0);
    return d;
  })();

  const initDate = value ? new Date(value + 'T00:00:00') : today;
  const [viewYear, setViewYear] = useState(initDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initDate.getMonth());

  const cells = useMemo<(number | null)[]>(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const result: (number | null)[] = [];
    for (let i = 0; i < firstDow; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) result.push(d);
    return result;
  }, [viewYear, viewMonth]);

  function toStr(day: number) {
    return `${viewYear}-${padDate(viewMonth + 1)}-${padDate(day)}`;
  }

  function cellDate(day: number) {
    const d = new Date(viewYear, viewMonth, day);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function isDisabled(day: number) {
    const d = cellDate(day);
    return d < effectiveMin || d > effectiveMax || disabledDates.includes(toStr(day));
  }

  function isToday(day: number) {
    const d = cellDate(day);
    return d.getTime() === today.getTime();
  }

  function isSelected(day: number) {
    return toStr(day) === value;
  }

  const canGoPrev =
    new Date(viewYear, viewMonth, 1) > new Date(effectiveMin.getFullYear(), effectiveMin.getMonth(), 1);
  const canGoNext =
    new Date(viewYear, viewMonth + 1, 1) <=
    new Date(effectiveMax.getFullYear(), effectiveMax.getMonth() + 1, 1);

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  }

  return (
    <View style={[s.container, { backgroundColor: bgColor }]}>
      {/* Month nav */}
      <View style={s.header}>
        <Pressable style={[s.navBtn, !canGoPrev && s.navDisabled]} onPress={canGoPrev ? prevMonth : undefined}>
          <Text style={[s.navText, { color: canGoPrev ? textColor : mutedColor }]}>‹</Text>
        </Pressable>
        <Text style={[s.monthLabel, { color: textColor }]}>
          {MONTH_NAMES[viewMonth]} {viewYear}
        </Text>
        <Pressable style={[s.navBtn, !canGoNext && s.navDisabled]} onPress={canGoNext ? nextMonth : undefined}>
          <Text style={[s.navText, { color: canGoNext ? textColor : mutedColor }]}>›</Text>
        </Pressable>
      </View>

      {/* Day name headers */}
      <View style={s.dayRow}>
        {DAY_NAMES.map(d => (
          <Text key={d} style={[s.dayHeader, { color: mutedColor }]}>{d}</Text>
        ))}
      </View>

      {/* Date grid */}
      {buildRows(cells).map((row, ri) => (
        <View key={ri} style={s.row}>
          {row.map((day, ci) => {
            if (!day) return <View key={`e-${ri}-${ci}`} style={s.cell} />;
            const disabled = isDisabled(day);
            const selected = isSelected(day);
            const todayCell = isToday(day);
            return (
              <Pressable
                key={day}
                style={[
                  s.cell,
                  selected && [s.cellSelected, { backgroundColor: accentColor }],
                ]}
                onPress={() => !disabled && onChange(toStr(day))}
                disabled={disabled}>
                <Text
                  style={[
                    s.cellText,
                    { color: disabled ? mutedColor : textColor },
                    selected && s.cellTextSelected,
                    todayCell && !selected && { color: accentColor, fontWeight: '700' },
                  ]}>
                  {day}
                </Text>
                {todayCell && !selected && (
                  <View style={[s.todayDot, { backgroundColor: accentColor }]} />
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const CELL_SIZE = 38;

const s = StyleSheet.create({
  container: { borderRadius: 16, padding: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  navBtn: { padding: 6 },
  navDisabled: { opacity: 0.3 },
  navText: { fontSize: 24, fontWeight: '700', lineHeight: 26 },
  monthLabel: { fontSize: 16, fontWeight: '700' },
  dayRow: { flexDirection: 'row', marginBottom: 2 },
  dayHeader: {
    width: CELL_SIZE,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    paddingBottom: 4,
  },
  row: { flexDirection: 'row' },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellSelected: { borderRadius: CELL_SIZE / 2 },
  cellText: { fontSize: 14, fontWeight: '500' },
  cellTextSelected: { color: '#fff', fontWeight: '700' },
  todayDot: {
    position: 'absolute',
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
