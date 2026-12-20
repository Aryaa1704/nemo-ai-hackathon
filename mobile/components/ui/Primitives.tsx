import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Radii, Spacing, Typography } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

export function triggerHaptic(type: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (type === 'success') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (type === 'medium') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  } else {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          padding: padded ? Spacing.lg : 0,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  icon,
  iconPosition = 'left',
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (isDisabled) return;
    Animated.spring(scale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6,
    }).start();
  };

  const handlePress = () => {
    if (isDisabled) return;
    triggerHaptic('light');
    onPress();
  };

  if (variant === 'primary') {
    const primaryBg = colors.mode === 'dark' ? '#FAFAFA' : '#09090B';
    const primaryFg = colors.mode === 'dark' ? '#09090B' : '#FFFFFF';
    return (
      <Animated.View style={[{ transform: [{ scale }] }, style]}>
        <Pressable
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={isDisabled}
          style={({ pressed }) => [
            styles.btnPrimary,
            {
              backgroundColor: primaryBg,
              opacity: isDisabled ? 0.55 : pressed ? 0.88 : 1,
            },
          ]}>
          {loading ? (
            <ActivityIndicator color={primaryFg} size="small" />
          ) : (
            <View style={styles.btnContent}>
              {iconPosition === 'left' && icon}
              <Text style={[styles.btnText, { color: primaryFg }]}>{label}</Text>
              {iconPosition === 'right' && icon}
            </View>
          )}
        </Pressable>
      </Animated.View>
    );
  }

  const bg =
    variant === 'secondary'
      ? colors.surfaceHighlight
      : variant === 'danger'
        ? colors.dangerSoft
        : 'transparent';
  const borderColor =
    variant === 'outline'
      ? colors.border
      : variant === 'danger'
        ? colors.danger
        : 'transparent';
  const textColor =
    variant === 'danger'
      ? colors.danger
      : variant === 'ghost'
        ? colors.textSecondary
        : colors.text;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.btnOutline,
          {
            backgroundColor: bg,
            borderColor,
            borderWidth: variant === 'outline' || variant === 'danger' ? 1 : 0,
            opacity: isDisabled ? 0.55 : pressed ? 0.8 : 1,
          },
        ]}>
        {loading ? (
          <ActivityIndicator color={textColor} size="small" />
        ) : (
          <View style={styles.btnContent}>
            {iconPosition === 'left' && icon}
            <Text style={[styles.btnText, { color: textColor }]}>{label}</Text>
            {iconPosition === 'right' && icon}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function ProgressBar({
  progress,
  color,
  height = 8,
  backgroundColor,
}: {
  progress: number;
  color?: string;
  height?: number;
  backgroundColor?: string;
}) {
  const { colors } = useTheme();
  const clamped = Math.min(100, Math.max(0, progress));
  const widthAnim = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: clamped,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clamped, widthAnim]);

  const widthInterpolated = widthAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={[
        styles.progressTrack,
        {
          height,
          backgroundColor: backgroundColor || colors.surfaceHighlight,
          borderRadius: height / 2,
        },
      ]}>
      <Animated.View
        style={{
          width: widthInterpolated,
          height: '100%',
          backgroundColor: color || colors.primary,
          borderRadius: height / 2,
        }}
      />
    </View>
  );
}

export function AnimatedNumber({
  value,
  prefix = '₹',
  suffix = '',
  decimals = 0,
  style,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  style?: StyleProp<TextStyle>;
}) {
  const safeValue = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const prevValueRef = useRef(0);
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const startValue = prevValueRef.current;
    const diff = safeValue - startValue;

    if (Math.abs(diff) < (decimals === 0 ? 1 : 0.01)) {
      prevValueRef.current = safeValue;
      setDisplayValue(safeValue);
      return;
    }

    const totalSteps = 10;
    const stepMs = 32; // ~320ms total, capped at 10 re-renders
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      step += 1;
      const t = step / totalSteps;
      const eased = 1 - Math.pow(1 - t, 3);
      const next = step >= totalSteps ? safeValue : startValue + diff * eased;
      prevValueRef.current = next;
      setDisplayValue(next);
      if (step < totalSteps) {
        timer = setTimeout(tick, stepMs);
      }
    };

    timer = setTimeout(tick, stepMs);
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [safeValue, decimals]);

  const isNegative = displayValue < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(displayValue));

  return (
    <Text style={[Typography.tabular, style]}>
      {isNegative ? '-' : ''}
      {prefix}
      {formatted}
      {suffix}
    </Text>
  );
}

export function MotionFadeSlide({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 360,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 360,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View
      style={[
        {
          opacity,
          transform: [{ translateY }],
        },
        style,
      ]}>
      {children}
    </Animated.View>
  );
}

export function Badge({
  label,
  tone = 'info',
}: {
  label: string;
  tone?: 'primary' | 'secondary' | 'warning' | 'danger' | 'info';
}) {
  const { colors } = useTheme();
  const map = {
    primary: { bg: colors.primarySoft, fg: colors.primary },
    secondary: { bg: colors.secondarySoft, fg: colors.secondary },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.surfaceHighlight, fg: colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={[Typography.micro, { color: map.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
  },
  btnPrimary: {
    paddingVertical: 14,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOutline: {
    paddingVertical: 13,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
});
