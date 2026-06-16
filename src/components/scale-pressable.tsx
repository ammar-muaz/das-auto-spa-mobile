import { useRef } from 'react';
import { Animated, Pressable } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scale?: number;
  className?: string;
}

/**
 * style  → Animated.View (handles layout: flex, width, borderRadius, bg, padding…)
 * className → inner Pressable (handles NativeWind visual tokens)
 */
export function ScalePressable({ children, style, className, onPressIn, onPressOut, disabled, scale = 0.95, ...props }: Props) {
  const anim = useRef(new Animated.Value(1)).current;

  function handlePressIn(e: any) {
    if (disabled) return;
    Animated.spring(anim, { toValue: scale, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
    onPressIn?.(e);
  }

  function handlePressOut(e: any) {
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 25, bounciness: 7 }).start();
    onPressOut?.(e);
  }

  return (
    <Animated.View style={[style, { transform: [{ scale: anim }] }]}>
      <Pressable
        className={className}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        {...props}>
        {children}
      </Pressable>
    </Animated.View>
  );
}
