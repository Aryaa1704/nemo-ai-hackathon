import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Mic,
  MicOff,
  SkipForward,
  Trash2,
  UploadCloud,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  Badge,
  Card,
  PrimaryButton,
  ProgressBar,
  triggerHaptic,
} from '../components/ui/Primitives';
import { Palette, Radii, Spacing, Typography } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, ApiError } from '../services/api';
import { useVoiceRecorder } from '../services/voice';
import type { ExtractedTransaction, NemoExpression } from '../types/api';
import { formatCurrency } from '../utils/format';

const STEP_TITLES = [
  'Personal Info',
  'Monthly Income',
  'Monthly Expenses',
  'Savings, Debt & Goals',
  'Bank Statement PDF',
];

const VOICE_STEPS = ['name', 'income', 'expenses', 'savings_debt', 'complete'] as const;

const VOICE_NEXT_STEP_MAP: Record<string, number> = {
  name: 0,
  employment: 0,
  income: 1,
  expenses: 2,
  savings_debt: 3,
  goals: 3,
  complete: 4,
};

const VOICE_PROMPTS = [
  "Hi! I'm Nemo. Tell me your name, age range, and what you do for work.",
  'How much do you bring in each month after tax, and how often are you paid?',
  'Roughly how much do you spend monthly on housing, food, transport, and utilities?',
  'What are your current savings, any debt, and your top financial goal?',
  'You can upload a bank statement PDF to auto-import transactions, or skip to finish.',
];

const VOICE_QUICK_CHIPS: string[][] = [
  ["I'm Alex, 25-34, full-time Software Engineer"],
  ['I earn ₹85,000 monthly from salary, paid monthly'],
  ['Housing ₹25,000, food ₹10,000, transport ₹5,000, utilities ₹3,000'],
  ['Savings ₹2,50,000, debt ₹50,000, goal is Emergency Fund and Invest'],
  ['Skip PDF and finish setup'],
];

const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55+'];
const EMPLOYMENT_OPTIONS = ['Full-time', 'Part-time', 'Freelance', 'Student', 'Self-employed'];
const PAY_FREQUENCIES = [
  { label: 'Weekly', value: 'weekly' },
  { label: 'Biweekly', value: 'biweekly' },
  { label: 'Semi-monthly', value: 'semimonthly' },
  { label: 'Monthly', value: 'monthly' },
];
const GOAL_OPTIONS = [
  'Emergency Fund',
  'Pay Off Debt',
  'Invest & Grow',
  'Home Downpayment',
  'Travel',
  'Retirement',
];

const PDF_PARSING_STEPS = [
  { label: 'Reading PDF pages', threshold: 40 },
  { label: 'Finding transactions', threshold: 55 },
  { label: 'Sorting into categories', threshold: 75 },
  { label: 'Building your summary', threshold: 100 },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, refreshMe, bumpDashboard } = useAuth();

  const [step, setStep] = useState(0);
  const [voiceMode, setVoiceMode] = useState(true);
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceReply, setVoiceReply] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  // Step 1: Personal Info
  const [name, setName] = useState(user?.name || '');
  const [ageRange, setAgeRange] = useState(user?.ageRange || '25-34');
  const [employmentStatus, setEmploymentStatus] = useState(
    user?.employmentStatus || 'Full-time'
  );
  const [occupation, setOccupation] = useState(user?.occupation || '');

  // Step 2: Income
  const [monthlyIncome, setMonthlyIncome] = useState('5500');
  const [primarySource, setPrimarySource] = useState('Salary');
  const [payFrequency, setPayFrequency] = useState('biweekly');

  // Step 3: Monthly Expenses
  const [housing, setHousing] = useState('1600');
  const [food, setFood] = useState('500');
  const [transport, setTransport] = useState('250');
  const [utilities, setUtilities] = useState('180');
  const [otherExpense, setOtherExpense] = useState('300');

  // Step 4: Savings, Debt & Goals
  const [currentSavings, setCurrentSavings] = useState('5000');
  const [existingDebt, setExistingDebt] = useState('2000');
  const [monthlyDebtPayment, setMonthlyDebtPayment] = useState('200');
  const [selectedGoals, setSelectedGoals] = useState<string[]>(['Emergency Fund']);

  // Step 5: Bank Statement PDF
  const [pickedFileName, setPickedFileName] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [extractedTxs, setExtractedTxs] = useState<ExtractedTransaction[]>([]);
  const [pdfSummary, setPdfSummary] = useState<{
    totalIncome: number;
    totalExpenses: number;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    isRecording: isListening,
    isTranscribing,
    toggleRecording,
    stopRecording,
  } = useVoiceRecorder({
    onTranscript: (text) => {
      setTranscript(text);
    },
    onFinalTranscript: (text) => {
      setTranscript('');
      handleSendVoiceTranscript(text);
    },
    onError: (msg) => {
      setError(msg);
    },
  });

  const nemoExpression: NemoExpression = useMemo(() => {
    if (error) return 'concerned';
    if (voiceLoading || isTranscribing || uploadingPdf || saving) return 'thinking';
    if (step === 4 && extractedTxs.length > 0) return 'celebrating';
    return 'happy';
  }, [error, voiceLoading, isTranscribing, uploadingPdf, saving, step, extractedTxs.length]);

  const speakPrompt = (text: string) => {
    if (!speechEnabled) return;
    Speech.stop();
    setIsSpeaking(true);
    Speech.speak(text, {
      rate: 1.0,
      pitch: 1.02,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  useEffect(() => {
    if (voiceMode) {
      speakPrompt(VOICE_PROMPTS[step]);
    } else {
      Speech.stop();
      setIsSpeaking(false);
    }
    return () => {
      Speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceMode, step]);

  const toggleGoal = (goal: string) => {
    triggerHaptic('light');
    setSelectedGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const applyExtractedFields = (fields: Record<string, unknown>) => {
    if (typeof fields.name === 'string') setName(fields.name);
    if (typeof fields.ageRange === 'string') setAgeRange(fields.ageRange);
    if (typeof fields.employmentStatus === 'string')
      setEmploymentStatus(fields.employmentStatus);
    if (typeof fields.occupation === 'string') setOccupation(fields.occupation);
    if (typeof fields.monthlyIncome === 'number')
      setMonthlyIncome(String(fields.monthlyIncome));
    if (typeof fields.primarySource === 'string')
      setPrimarySource(fields.primarySource);
    if (typeof fields.payFrequency === 'string')
      setPayFrequency(fields.payFrequency);
    if (typeof fields.currentSavings === 'number')
      setCurrentSavings(String(fields.currentSavings));
    if (typeof fields.existingDebt === 'number')
      setExistingDebt(String(fields.existingDebt));
    if (Array.isArray(fields.goals)) {
      setSelectedGoals(fields.goals.filter((g): g is string => typeof g === 'string'));
    }
    if (
      fields.monthlyExpensesBreakdown &&
      typeof fields.monthlyExpensesBreakdown === 'object'
    ) {
      const b = fields.monthlyExpensesBreakdown as Record<string, unknown>;
      if (typeof b.Housing === 'number') setHousing(String(b.Housing));
      if (typeof b.Food === 'number') setFood(String(b.Food));
      if (typeof b.Transport === 'number') setTransport(String(b.Transport));
      if (typeof b.Utilities === 'number') setUtilities(String(b.Utilities));
      if (typeof b.Other === 'number') setOtherExpense(String(b.Other));
    }
  };

  const handleSendVoiceTranscript = async (textOverride?: string) => {
    const text = (textOverride ?? transcript).trim();
    if (!text) return;
    setError(null);
    setVoiceLoading(true);
    try {
      const voiceStep = VOICE_STEPS[step] ?? 'name';
      const res = await api.onboardingVoice({
        step: voiceStep,
        transcript: text,
        currentData: {
          name,
          ageRange,
          employmentStatus,
          occupation,
          monthlyIncome: Number(monthlyIncome) || 0,
          primarySource,
          payFrequency,
          currentSavings: Number(currentSavings) || 0,
          existingDebt: Number(existingDebt) || 0,
          goals: selectedGoals,
        },
      });
      applyExtractedFields(res.extractedFields || {});
      setVoiceReply(res.reply);
      setTranscript('');
      if (speechEnabled && res.reply) {
        speakPrompt(res.reply);
      }
      if (res.isComplete) {
        await finishOnboarding(false);
      } else if (
        typeof res.nextStep === 'string' &&
        res.nextStep in VOICE_NEXT_STEP_MAP
      ) {
        setStep(VOICE_NEXT_STEP_MAP[res.nextStep]);
      } else if (
        typeof res.nextStep === 'number' &&
        res.nextStep >= 1 &&
        res.nextStep <= 5
      ) {
        setStep(res.nextStep - 1);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not process voice input. You can continue manually.'
      );
    } finally {
      setVoiceLoading(false);
    }
  };

  const handleToggleMic = async () => {
    triggerHaptic('medium');
    setError(null);
    await toggleRecording();
  };

  const handlePickPdf = async () => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPickedFileName(asset.name);
      setUploadingPdf(true);
      setUploadProgress(25);

      const timer = setInterval(() => {
        setUploadProgress((p) => (p < 85 ? p + 15 : p));
      }, 250);

      try {
        const res = await api.uploadBankStatement({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/pdf',
          file: (asset as unknown as { file?: File }).file,
        });
        clearInterval(timer);
        setUploadProgress(100);
        setExtractedTxs(res.extractedTransactions || []);
        setPdfSummary({
          totalIncome: res.summary?.totalIncome || 0,
          totalExpenses: res.summary?.totalExpenses || 0,
        });
        triggerHaptic('success');
      } catch (err) {
        clearInterval(timer);
        setUploadProgress(0);
        setError(
          err instanceof ApiError
            ? err.message
            : 'Failed to parse PDF. You can skip and add transactions later.'
        );
      } finally {
        setUploadingPdf(false);
      }
    } catch {
      setError('Unable to open document picker.');
    }
  };

  const updateExtractedTx = (
    index: number,
    patch: Partial<ExtractedTransaction>
  ) => {
    setExtractedTxs((prev) =>
      prev.map((tx, i) => (i === index ? { ...tx, ...patch } : tx))
    );
  };

  const removeExtractedTx = (index: number) => {
    setExtractedTxs((prev) => prev.filter((_, i) => i !== index));
  };

  const finishOnboarding = async (confirmPdf: boolean) => {
    setError(null);
    setSaving(true);
    try {
      await api.updateMe({
        name: name.trim() || user?.name,
        ageRange,
        employmentStatus,
        occupation: occupation.trim() || 'Professional',
        onboardingComplete: true,
      });

      await api.updateProfile({
        monthlyIncome: Number(monthlyIncome) || 0,
        primarySource: primarySource.trim() || 'Salary',
        payFrequency,
        currentSavings: Number(currentSavings) || 0,
        existingDebt: Number(existingDebt) || 0,
        monthlyDebtPayment: Number(monthlyDebtPayment) || 0,
        goals: selectedGoals,
        monthlyExpensesBreakdown: {
          Housing: Number(housing) || 0,
          Food: Number(food) || 0,
          Transport: Number(transport) || 0,
          Utilities: Number(utilities) || 0,
          Other: Number(otherExpense) || 0,
        },
        onboardingComplete: true,
      });

      if (confirmPdf && extractedTxs.length > 0) {
        await api.confirmBankStatement(extractedTxs);
      }

      await refreshMe();
      bumpDashboard();
      triggerHaptic('success');
      Speech.stop();
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to save your profile. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderNumberInput = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    prefix = '₹'
  ) => (
    <View style={styles.field}>
      <Text style={[Typography.caption, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputBox,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}>
        {prefix ? (
          <Text style={[Typography.bodyMedium, { color: colors.textMuted }]}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text }]}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View>
            <Text style={[Typography.micro, { color: colors.primary }]}>
              STEP {step + 1} OF 5
            </Text>
            <Text style={[Typography.title2, { color: colors.text }]}>
              {STEP_TITLES[step]}
            </Text>
          </View>

          <View style={styles.modeToggleRow}>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                if (voiceMode && isListening) {
                  stopRecording();
                }
                setVoiceMode((v) => !v);
              }}
              style={[
                styles.modePill,
                {
                  backgroundColor: voiceMode ? colors.primarySoft : colors.surface,
                  borderColor: voiceMode ? colors.primary : colors.border,
                },
              ]}>
              {voiceMode ? (
                <Mic size={15} color={colors.primary} />
              ) : (
                <MicOff size={15} color={colors.textMuted} />
              )}
              <Text
                style={[
                  Typography.caption,
                  { color: voiceMode ? colors.primary : colors.textSecondary },
                ]}>
                {voiceMode ? 'Switch to typing' : 'Voice Mode'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={{ paddingHorizontal: Spacing.xl, marginBottom: Spacing.md }}>
          <ProgressBar progress={((step + 1) / 5) * 100} height={6} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Voice Mode Card */}
          {voiceMode && (
            <Card
              style={{
                borderColor: colors.secondary,
                backgroundColor: colors.secondarySoft,
                gap: Spacing.md,
              }}>
              <View style={styles.voiceHeader}>
                <NemoMascot
                  expression={nemoExpression}
                  size={68}
                  speaking={isSpeaking}
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.voiceTitleRow}>
                    <Badge label="NEMO VOICE GUIDE" tone="secondary" />
                    <Pressable
                      onPress={() => {
                        setSpeechEnabled((s) => !s);
                        if (speechEnabled) Speech.stop();
                      }}
                      hitSlop={10}>
                      {speechEnabled ? (
                        <Volume2 size={18} color={colors.secondary} />
                      ) : (
                        <VolumeX size={18} color={colors.textMuted} />
                      )}
                    </Pressable>
                  </View>
                  <Text style={[Typography.body, { color: colors.text }]}>
                    {voiceReply || VOICE_PROMPTS[step]}
                  </Text>
                </View>
              </View>

              <View style={styles.voiceInputRow}>
                <Pressable
                  onPress={handleToggleMic}
                  disabled={isTranscribing || voiceLoading}
                  style={[
                    styles.micBtn,
                    {
                      backgroundColor: isListening
                        ? colors.danger
                        : colors.secondary,
                    },
                  ]}>
                  {isTranscribing ? (
                    <ActivityIndicator size="small" color={Palette.navy950} />
                  ) : (
                    <Mic
                      size={18}
                      color={isListening ? Palette.white : Palette.navy950}
                    />
                  )}
                </Pressable>
                <TextInput
                  value={transcript}
                  onChangeText={setTranscript}
                  placeholder={
                    isTranscribing
                      ? 'Transcribing audio...'
                      : isListening
                        ? 'Listening... tap mic to stop & send'
                        : 'Tap mic or type your answer...'
                  }
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.voiceInput,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  multiline
                />
              </View>

              <View style={styles.chipsRow}>
                {VOICE_QUICK_CHIPS[step].map((chip) => (
                  <Pressable
                    key={chip}
                    onPress={() => handleSendVoiceTranscript(chip)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      “{chip}”
                    </Text>
                  </Pressable>
                ))}
              </View>

              <PrimaryButton
                label={voiceLoading ? 'Nemo is thinking...' : 'Send Voice Answer'}
                onPress={() => handleSendVoiceTranscript()}
                loading={voiceLoading}
                disabled={!transcript.trim()}
                variant="secondary"
              />
            </Card>
          )}

          {/* Step 1: Personal Info */}
          {step === 0 && (
            <Card style={styles.stepCard}>
              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Your Name
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Alex Rivera"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Age Range
                </Text>
                <View style={styles.chipsRow}>
                  {AGE_RANGES.map((age) => {
                    const active = ageRange === age;
                    return (
                      <Pressable
                        key={age}
                        onPress={() => setAgeRange(age)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.caption,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}>
                          {age}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Employment Status
                </Text>
                <View style={styles.chipsRow}>
                  {EMPLOYMENT_OPTIONS.map((emp) => {
                    const active = employmentStatus === emp;
                    return (
                      <Pressable
                        key={emp}
                        onPress={() => setEmploymentStatus(emp)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.caption,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}>
                          {emp}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Occupation
                </Text>
                <TextInput
                  value={occupation}
                  onChangeText={setOccupation}
                  placeholder="Product Designer, Nurse, Student..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            </Card>
          )}

          {/* Step 2: Monthly Income */}
          {step === 1 && (
            <Card style={styles.stepCard}>
              {renderNumberInput('Monthly Net Income', monthlyIncome, setMonthlyIncome)}

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Primary Income Source
                </Text>
                <TextInput
                  value={primarySource}
                  onChangeText={setPrimarySource}
                  placeholder="Salary, Freelance, Business..."
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Pay Frequency
                </Text>
                <View style={styles.chipsRow}>
                  {PAY_FREQUENCIES.map((freq) => {
                    const active = payFrequency === freq.value;
                    return (
                      <Pressable
                        key={freq.value}
                        onPress={() => setPayFrequency(freq.value)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.caption,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}>
                          {freq.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Card>
          )}

          {/* Step 3: Monthly Expenses */}
          {step === 2 && (
            <Card style={styles.stepCard}>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                Estimate your core monthly bills. Nemo will refine these automatically as you track spending.
              </Text>
              {renderNumberInput('Housing & Rent', housing, setHousing)}
              {renderNumberInput('Food & Groceries', food, setFood)}
              {renderNumberInput('Transport & Fuel', transport, setTransport)}
              {renderNumberInput('Utilities & Internet', utilities, setUtilities)}
              {renderNumberInput('Subscriptions & Other', otherExpense, setOtherExpense)}
            </Card>
          )}

          {/* Step 4: Savings, Debt & Goals */}
          {step === 3 && (
            <Card style={styles.stepCard}>
              {renderNumberInput('Current Savings', currentSavings, setCurrentSavings)}
              {renderNumberInput('Total Existing Debt', existingDebt, setExistingDebt)}
              {renderNumberInput(
                'Monthly Debt Payment',
                monthlyDebtPayment,
                setMonthlyDebtPayment
              )}

              <View style={styles.field}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Top Financial Goals
                </Text>
                <View style={styles.chipsRow}>
                  {GOAL_OPTIONS.map((goal) => {
                    const active = selectedGoals.includes(goal);
                    return (
                      <Pressable
                        key={goal}
                        onPress={() => toggleGoal(goal)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.caption,
                            { color: active ? colors.primary : colors.textSecondary },
                          ]}>
                          {active ? `✓ ${goal}` : goal}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Card>
          )}

          {/* Step 5: Bank Statement PDF Upload */}
          {step === 4 && (
            <View style={{ gap: Spacing.md }}>
              <Card style={styles.stepCard}>
                <View style={styles.pdfHero}>
                  <UploadCloud size={32} color={colors.primary} />
                  <Text style={[Typography.title3, { color: colors.text, marginTop: Spacing.sm }]}>
                    Import Bank Statement (PDF)
                  </Text>
                  <Text
                    style={[
                      Typography.caption,
                      { color: colors.textMuted, textAlign: 'center', marginTop: 4 },
                    ]}>
                    Optional: Upload a monthly statement PDF and Nemo will extract and categorize your transactions automatically.
                  </Text>
                </View>

                <PrimaryButton
                  label={pickedFileName ? `Selected: ${pickedFileName}` : 'Choose PDF Statement'}
                  onPress={handlePickPdf}
                  loading={uploadingPdf}
                  variant="secondary"
                  icon={<FileText size={18} color={colors.text} />}
                />

                {uploadingPdf && (
                  <View style={styles.pdfChecklistWrap}>
                    <ProgressBar progress={uploadProgress} color={colors.secondary} />
                    <View style={styles.pdfChecklist}>
                      {PDF_PARSING_STEPS.map((item, index) => {
                        const prevThreshold =
                          index === 0 ? 0 : PDF_PARSING_STEPS[index - 1].threshold;
                        const isDone = uploadProgress >= item.threshold;
                        const isActive =
                          !isDone && uploadProgress >= prevThreshold;

                        return (
                          <View key={item.label} style={styles.pdfStepRow}>
                            {isDone ? (
                              <View
                                style={[
                                  styles.pdfStepIcon,
                                  { backgroundColor: colors.primarySoft },
                                ]}>
                                <Check size={12} color={colors.primary} />
                              </View>
                            ) : isActive ? (
                              <View style={styles.pdfStepIcon}>
                                <ActivityIndicator
                                  size="small"
                                  color={colors.secondary}
                                />
                              </View>
                            ) : (
                              <View
                                style={[
                                  styles.pdfStepDot,
                                  { borderColor: colors.border },
                                ]}
                              />
                            )}
                            <Text
                              style={[
                                Typography.caption,
                                {
                                  color: isDone
                                    ? colors.primary
                                    : isActive
                                      ? colors.text
                                      : colors.textMuted,
                                  fontWeight: isActive ? '600' : '500',
                                },
                              ]}>
                              {item.label}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}
              </Card>

              {extractedTxs.length > 0 && (
                <Card style={{ gap: Spacing.md }}>
                  <View style={styles.txHeaderRow}>
                    <View>
                      <Text style={[Typography.title3, { color: colors.text }]}>
                        Extracted Transactions ({extractedTxs.length})
                      </Text>
                      {pdfSummary && (
                        <Text style={[Typography.caption, { color: colors.textMuted }]}>
                          Income {formatCurrency(pdfSummary.totalIncome)} · Expenses{' '}
                          {formatCurrency(pdfSummary.totalExpenses)}
                        </Text>
                      )}
                    </View>
                    <Badge label="EDITABLE" tone="primary" />
                  </View>

                  {extractedTxs.map((tx, idx) => (
                    <View
                      key={`${tx.date}-${idx}`}
                      style={[
                        styles.txRow,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <TextInput
                          value={tx.description}
                          onChangeText={(v) =>
                            updateExtractedTx(idx, { description: v })
                          }
                          style={[Typography.bodyMedium, { color: colors.text }]}
                        />
                        <View style={styles.txMetaRow}>
                          <Text style={[Typography.micro, { color: colors.textMuted }]}>
                            {tx.date} · {tx.category}
                          </Text>
                        </View>
                      </View>
                      <TextInput
                        value={String(tx.amount)}
                        onChangeText={(v) =>
                          updateExtractedTx(idx, { amount: Number(v) || 0 })
                        }
                        keyboardType="numeric"
                        style={[
                          Typography.bodyMedium,
                          {
                            color:
                              tx.type === 'income' ? colors.success : colors.text,
                            minWidth: 68,
                            textAlign: 'right',
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => removeExtractedTx(idx)}
                        hitSlop={10}
                        style={{ paddingLeft: 8 }}>
                        <Trash2 size={16} color={colors.danger} />
                      </Pressable>
                    </View>
                  ))}
                </Card>
              )}
            </View>
          )}

          {error ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
              ]}>
              <Text style={[Typography.caption, { color: colors.danger }]}>
                {error}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Navigation */}
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: colors.background, borderTopColor: colors.border },
          ]}>
          {step > 0 ? (
            <PrimaryButton
              label="Back"
              onPress={() => setStep((s) => Math.max(0, s - 1))}
              variant="outline"
              icon={<ArrowLeft size={16} color={colors.text} />}
              style={{ flex: 0.42 }}
            />
          ) : null}

          {step < 4 ? (
            <PrimaryButton
              label="Continue"
              onPress={() => setStep((s) => s + 1)}
              icon={<ArrowRight size={17} color={Palette.navy950} />}
              style={{ flex: 1 }}
            />
          ) : (
            <View style={styles.finalActions}>
              {extractedTxs.length > 0 ? (
                <PrimaryButton
                  label="Confirm & Finish"
                  onPress={() => finishOnboarding(true)}
                  loading={saving}
                  icon={<Check size={17} color={Palette.navy950} />}
                  style={{ flex: 1 }}
                />
              ) : (
                <PrimaryButton
                  label="Skip PDF & Finish"
                  onPress={() => finishOnboarding(false)}
                  loading={saving}
                  icon={<SkipForward size={17} color={Palette.navy950} />}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  modeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scroll: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  stepCard: {
    gap: Spacing.md,
  },
  field: {
    gap: 6,
  },
  textInput: {
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  voiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  voiceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  voiceInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  micBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceInput: {
    flex: 1,
    minHeight: 46,
    maxHeight: 96,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  pdfHero: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  pdfChecklistWrap: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  pdfChecklist: {
    gap: 8,
    paddingTop: 4,
  },
  pdfStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pdfStepIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfStepDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    marginHorizontal: 3,
  },
  txHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  txMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorBox: {
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
  },
  finalActions: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
