import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { NemoMascot } from '../components/nemo/NemoMascot';
import { Palette, Spacing, Typography } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function SplashIndexScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { isLoading, isAuthenticated, user } = useAuth();

  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 1000 }),
        withTiming(1, { duration: 1000 })
      ),
      -1,
      true
    );
  }, [pulse]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      if (isAuthenticated && user) {
        if (user.onboardingComplete) {
          router.replace('/(tabs)');
        } else {
          router.replace('/onboarding');
        }
      } else {
        router.replace('/intro');
      }
    }, 850);

    return () => clearTimeout(timer);
  }, [isLoading, isAuthenticated, user, router]);

  return (
    <LinearGradient
      colors={[Palette.navy950, Palette.navy900, '#0E1A30']}
      style={styles.container}>
      <Animated.View entering={FadeIn.duration(500)} style={[styles.center, animStyle]}>
        <NemoMascot expression="happy" size={148} />
        <Text style={[Typography.hero, { color: Palette.slate50, marginTop: Spacing.xl }]}>
          Nemo AI
        </Text>
        <Text style={[Typography.body, { color: Palette.slate400, marginTop: Spacing.xs }]}>
          Your intelligent financial copilot
        </Text>
        <ActivityIndicator
          color={colors.primary}
          size="small"
          style={{ marginTop: Spacing.xxl }}
        />
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
});
