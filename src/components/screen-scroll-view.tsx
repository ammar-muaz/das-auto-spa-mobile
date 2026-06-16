import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, StyleSheet } from 'react-native';
import type { ScrollViewProps, StyleProp, ViewStyle } from 'react-native';

interface Props extends ScrollViewProps {
  contentContainerStyle?: StyleProp<ViewStyle>;
  bottomPad?: number;
}

export function ScreenScrollView({ contentContainerStyle, bottomPad = 24, ...props }: Props) {
  const { bottom } = useSafeAreaInsets();
  const flat = StyleSheet.flatten(contentContainerStyle) ?? {};
  const existingBottom = (flat as any).paddingBottom ?? 0;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[flat, { paddingBottom: existingBottom + bottom + bottomPad }]}
      {...props}
    />
  );
}
