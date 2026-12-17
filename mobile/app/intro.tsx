import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, Sparkles } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NemoMascot } from '../components/nemo/NemoMascot';
import { PrimaryButton, triggerHaptic } from '../components/ui/Primitives';
import { Palette, Radii, Spacing, Typography } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import type { NemoExpression } from '../types/api';

interface Slide {
  title: string;
  subtitle: string;
  highlight: string;
  expression: NemoExpression;
  badge: string;
}

const SLIDES: Slide[] = [
  {
    badge: 'AI FINANCIAL COPILOT',
    title: 'Meet Nemo, your calm money guide',
    subtitle:
      'Ask anything about your cash flow, log expenses in plain English, and get proactive nudges before overspending.',
    highlight: 'Real-time clarity without spreadsheet fatigue.',
    expression: 'happy',
  },
  {
    badge: 'SMART PAYCHECK SPLITTER',
    title: 'Every paycheck, automatically allocated',
    subtitle:
      'See exact Needs, Wants, and Savings targets the moment you get paid—plus automatic recurring subscription tracking.',
    highlight: 'Know what is safe to spend today.',
    expression: 'thinking',
  },
  {
    badge: '60-SECOND SETUP',
    title: 'Voice-guided or PDF bank import',
    subtitle:
      'Chat through onboarding with Nemo speaking aloud, or drop in a bank statement PDF to auto-populate your budget.',
    highlight: 'Or jump straight in with our 1-tap Demo Account.',
    expression: 'celebrating',
  },
];

export default function IntroScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [step, setStep] = useState(0);

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const handleNext = () => {
    triggerHaptic('light');
    if (isLast) {
      router.replace('/auth');
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <LinearGradient
      colors={[Palette.navy950, Palette.navy900, '#0E1A30']}
      style={styles.flex}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Sparkles size={18} color={Palette.emerald400} />
            <Text style={[Typography.title3, { color: Palette.slate50 }]}>Nemo AI</Text>
          </View>
          <Pressable onPress={() => router.replace('/auth')} hitSlop={12}>
            <Text style={[Typography.bodyMedium, { color: Palette.slate400 }]}>Skip</Text>
          </Pressable>
        </View>

        <Animated.View
          key={step}
          entering={FadeInDown.duration(350)}
          style={styles.slideBody}>
          <View style={styles.mascotWrap}>
            <NemoMascot expression={slide.expression} size={172} />
          </View>

          <View style={[styles.pill, { backgroundColor: colors.primarySoft }]}>
            <Text style={[Typography.micro, { color: Palette.emerald400 }]}>
              {slide.badge}
            </Text>
          </View>

          <Text style={[Typography.title1, styles.title, { color: Palette.slate50 }]}>
            {slide.title}
          </Text>

          <Text style={[Typography.body, styles.subtitle, { color: Palette.slate300 }]}>
            {slide.subtitle}
          </Text>

          <View style={[styles.highlightCard, { backgroundColor: 'rgba(16, 185, 129, 0.08)', borderColor: 'rgba(16, 185, 129, 0.25)' }]}>
            <Text style={[Typography.caption, { color: Palette.emerald400, textAlign: 'center' }]}>
              {slide.highlight}
            </Text>
          </View>
        </Animated.View>

        <View style={styles.footer}>
          <View style={styles.dots}>
            {SLIDES.map((_, idx) => (
              <Pressable
                key={idx}
                onPress={() => setStep(idx)}
                style={[
                  styles.dot,
                  {
                    width: idx === step ? 28 : 8,
                    backgroundColor:
                      idx === step ? Palette.emerald400 : Palette.navy600,
                  },
                ]}
              />
            ))}
          </View>

          <PrimaryButton
            label={isLast ? 'Continue to Sign In' : 'Next'}
            onPress={handleNext}
            icon={<ArrowRight size={18} color={Palette.navy950} />}
          />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slideBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.lg,
  },
  mascotWrap: {
    marginBottom: Spacing.xl,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    marginBottom: Spacing.md,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 340,
    marginBottom: Spacing.lg,
  },
  highlightCard: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
    maxWidth: 340,
  },
  footer: {
    gap: Spacing.lg,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
});
