import { useRouter } from 'expo-router';
import { Lock, Mail, Sparkles, User as UserIcon, Zap } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NemoMascot } from '../components/nemo/NemoMascot';
import { Card, PrimaryButton, triggerHaptic } from '../components/ui/Primitives';
import { Palette, Radii, Spacing, Typography } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ApiError } from '../services/api';

export default function AuthScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { login, register, loginDemo } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const routeAfterAuth = (onboardingComplete?: boolean) => {
    triggerHaptic('success');
    if (onboardingComplete) {
      router.replace('/(tabs)');
    } else {
      router.replace('/onboarding');
    }
  };

  const handleSubmit = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }

    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await login(trimmedEmail, password)
          : await register(name.trim(), trimmedEmail, password);
      routeAfterAuth(user.onboardingComplete);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Authentication failed. Check your connection and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const user = await loginDemo();
      routeAfterAuth(user.onboardingComplete ?? true);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not connect to Nemo server. Make sure the backend is running on port 4000.';
      setError(msg);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <NemoMascot
              expression={error ? 'concerned' : loading || demoLoading ? 'thinking' : 'happy'}
              size={96}
            />
            <Text style={[Typography.title1, { color: colors.text, marginTop: Spacing.md }]}>
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </Text>
            <Text style={[Typography.body, { color: colors.textMuted, marginTop: 4, textAlign: 'center' }]}>
              {mode === 'login'
                ? 'Sign in to continue with Nemo AI'
                : 'Start your personalized financial journey'}
            </Text>
          </View>

          {/* 1-Tap Demo Account Card */}
          <Card
            style={[
              styles.demoCard,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
              },
            ]}>
            <View style={styles.demoHeader}>
              <View style={styles.demoTitleRow}>
                <Zap size={18} color={colors.primary} />
                <Text style={[Typography.title3, { color: colors.text }]}>
                  Instant Demo Account
                </Text>
              </View>
              <Sparkles size={16} color={colors.primary} />
            </View>
            <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: Spacing.md }]}>
              Explore Nemo AI immediately with pre-loaded budgets, transactions, goals, and AI insights.
            </Text>
            <PrimaryButton
              label="Try Demo Account"
              onPress={handleDemo}
              loading={demoLoading}
              disabled={loading}
              icon={<Zap size={17} color={Palette.navy950} />}
            />
          </Card>

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[Typography.micro, { color: colors.textMuted }]}>
              OR CONTINUE WITH EMAIL
            </Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {/* Segmented Switch */}
          <View style={[styles.segment, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
            {(['login', 'register'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: colors.surfaceHighlight },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: active ? colors.text : colors.textMuted },
                    ]}>
                    {tab === 'login' ? 'Sign In' : 'Sign Up'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Card style={styles.formCard}>
            {mode === 'register' && (
              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Full Name
                </Text>
                <View style={[styles.inputBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <UserIcon size={18} color={colors.textMuted} />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Alex Rivera"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { color: colors.text }]}
                    autoCapitalize="words"
                  />
                </View>
              </View>
            )}

            <View style={styles.field}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                Email Address
              </Text>
              <View style={[styles.inputBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                <Mail size={18} color={colors.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                Password
              </Text>
              <View style={[styles.inputBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                <Lock size={18} color={colors.textMuted} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                  secureTextEntry
                />
              </View>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
                <Text style={[Typography.caption, { color: colors.danger }]}>{error}</Text>
              </View>
            ) : null}

            <PrimaryButton
              label={mode === 'login' ? 'Sign In' : 'Create Account'}
              onPress={handleSubmit}
              loading={loading}
              disabled={demoLoading}
              variant="secondary"
              style={{ marginTop: Spacing.xs }}
            />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1 },
  scroll: {
    padding: Spacing.xl,
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  header: {
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  demoCard: {
    borderWidth: 1,
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  demoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: Radii.lg,
    padding: 4,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  formCard: {
    gap: Spacing.md,
  },
  field: {
    gap: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.md,
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  errorBox: {
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
