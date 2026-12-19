import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  Bell,
  Check,
  LogOut,
  MessageSquareOff,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Badge,
  Card,
  PrimaryButton,
  triggerHaptic,
} from '../../components/ui/Primitives';
import { Radii, Spacing, Typography } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api, ApiError } from '../../services/api';
import {
  sendTestNotification,
  syncScheduledReminders,
} from '../../services/notifications';
import type { NotificationPreferences } from '../../types/api';

const QUIET_HOURS_KEY = '@nemo_quiet_hours';

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    user,
    financialProfile,
    notificationPref,
    refreshMe,
    bumpDashboard,
    logout,
  } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [occupation, setOccupation] = useState(user?.occupation || '');
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(financialProfile?.monthlyIncome ?? 0)
  );
  const [currentSavings, setCurrentSavings] = useState(
    String(financialProfile?.currentSavings ?? 0)
  );
  const [existingDebt, setExistingDebt] = useState(
    String(financialProfile?.existingDebt ?? 0)
  );

  const [prefs, setPrefs] = useState<NotificationPreferences>({
    budgetAlerts: notificationPref?.budgetAlerts ?? true,
    goalReminders: notificationPref?.goalReminders ?? true,
    spendingLimitAlerts: notificationPref?.spendingLimitAlerts ?? true,
    monthlySummary: notificationPref?.monthlySummary ?? true,
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [clearingChats, setClearingChats] = useState(false);
  const [quietHours, setQuietHours] = useState(false);
  const [sendingTestAlert, setSendingTestAlert] = useState(false);
  const [testAlertStatus, setTestAlertStatus] = useState<{
    sent: boolean;
    message: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(QUIET_HOURS_KEY)
      .then((val) => {
        if (val !== null) setQuietHours(val === 'true');
      })
      .catch(() => {});
    api
      .getNotificationPreferences()
      .then((res) => {
        if (res.preferences) {
          setPrefs(res.preferences);
          syncScheduledReminders(res.preferences).catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setStatusMessage(null);
    try {
      await api.updateMe({
        name: name.trim() || user?.name,
        occupation: occupation.trim(),
      });
      await api.updateProfile({
        monthlyIncome: Number(monthlyIncome) || 0,
        currentSavings: Number(currentSavings) || 0,
        existingDebt: Number(existingDebt) || 0,
      });
      await refreshMe();
      bumpDashboard();
      triggerHaptic('success');
      setStatusMessage('Profile & financial details saved.');
    } catch (err) {
      setStatusMessage(
        err instanceof ApiError ? err.message : 'Failed to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePref = async (key: keyof NotificationPreferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    triggerHaptic('light');
    try {
      await api.updateNotificationPreferences({ [key]: next[key] });
      await syncScheduledReminders(next);
    } catch {
      // Revert on error
      setPrefs(prefs);
    }
  };

  const handleToggleQuietHours = async () => {
    const next = !quietHours;
    setQuietHours(next);
    triggerHaptic('light');
    try {
      await AsyncStorage.setItem(QUIET_HOURS_KEY, String(next));
    } catch {
      setQuietHours(quietHours);
    }
  };

  const handleSendTestAlert = async () => {
    setSendingTestAlert(true);
    setTestAlertStatus(null);
    triggerHaptic('light');
    try {
      const result = await sendTestNotification();
      if (result.sent) {
        triggerHaptic('success');
      }
      setTestAlertStatus({ sent: result.sent, message: result.message });
    } finally {
      setSendingTestAlert(false);
    }
  };

  const handleClearChats = async () => {
    setClearingChats(true);
    setStatusMessage(null);
    try {
      const res = await api.getConversations();
      const list = res.conversations || [];
      await Promise.all(list.map((c) => api.deleteConversation(c.id)));
      triggerHaptic('success');
      setStatusMessage(`Cleared ${list.length} Nemo conversation(s).`);
    } catch (err) {
      setStatusMessage(
        err instanceof ApiError ? err.message : 'Could not clear chats.'
      );
    } finally {
      setClearingChats(false);
    }
  };

  const handleLogout = async () => {
    triggerHaptic('medium');
    await logout();
    router.replace('/auth');
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[Typography.title1, { color: colors.text }]}>Settings</Text>
          {user?.isDemo ? <Badge label="DEMO ACCOUNT" tone="warning" /> : null}
        </View>

        {statusMessage ? (
          <Card
            style={{
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
            }}>
            <Text style={[Typography.caption, { color: colors.primary }]}>
              {statusMessage}
            </Text>
          </Card>
        ) : null}

        {/* Appearance */}
        <Card style={styles.rowCard}>
          <View style={styles.rowLeft}>
            {isDark ? (
              <Moon size={20} color={colors.secondary} />
            ) : (
              <Sun size={20} color={colors.accent} />
            )}
            <View>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                Dark Mode
              </Text>
              <Text style={[Typography.micro, { color: colors.textMuted }]}>
                {isDark ? 'Deep Navy Fintech' : 'Crisp Light Mode'}
              </Text>
            </View>
          </View>
          <Switch
            value={isDark}
            onValueChange={() => {
              triggerHaptic('light');
              toggleTheme();
            }}
            trackColor={{ false: colors.surfaceHighlight, true: colors.primary }}
          />
        </Card>

        {/* Profile & Financial Info */}
        <Card style={{ gap: Spacing.md }}>
          <View style={styles.sectionHeader}>
            <UserIcon size={18} color={colors.primary} />
            <Text style={[Typography.title3, { color: colors.text }]}>
              Profile & Financial Info
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Full Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={[
                styles.input,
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
              Occupation
            </Text>
            <TextInput
              value={occupation}
              onChangeText={setOccupation}
              placeholder="Software Engineer"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>

          <View style={styles.tripleRow}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                INCOME (₹)
              </Text>
              <TextInput
                value={monthlyIncome}
                onChangeText={setMonthlyIncome}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                SAVINGS (₹)
              </Text>
              <TextInput
                value={currentSavings}
                onChangeText={setCurrentSavings}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                DEBT (₹)
              </Text>
              <TextInput
                value={existingDebt}
                onChangeText={setExistingDebt}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          </View>

          <PrimaryButton
            label="Save Changes"
            onPress={handleSaveProfile}
            loading={savingProfile}
            icon={
              <Check
                size={17}
                color={colors.mode === 'dark' ? '#09090B' : '#FFFFFF'}
              />
            }
          />
        </Card>

        {/* Notifications */}
        <Card style={{ gap: Spacing.md }}>
          <View style={styles.sectionHeader}>
            <Bell size={18} color={colors.secondary} />
            <Text style={[Typography.title3, { color: colors.text }]}>
              Notifications & Alerts
            </Text>
          </View>

          {(
            [
              {
                key: 'budgetAlerts',
                title: 'Budget Alerts',
                desc: 'Notify when a category reaches 80% of its limit',
              },
              {
                key: 'goalReminders',
                title: 'Goal Reminders',
                desc: 'Weekly nudges toward your savings milestones',
              },
              {
                key: 'spendingLimitAlerts',
                title: 'Spending Limit Alerts',
                desc: 'Instant alert on unusual or large purchases',
              },
              {
                key: 'monthlySummary',
                title: 'Monthly Summary',
                desc: 'Nemo AI cash-flow recap at month end',
              },
            ] as const
          ).map((item) => (
            <View key={item.key} style={styles.prefRow}>
              <View style={{ flex: 1, paddingRight: Spacing.md }}>
                <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                  {item.title}
                </Text>
                <Text style={[Typography.micro, { color: colors.textMuted }]}>
                  {item.desc}
                </Text>
              </View>
              <Switch
                value={prefs[item.key]}
                onValueChange={() => handleTogglePref(item.key)}
                trackColor={{
                  false: colors.surfaceHighlight,
                  true: colors.primary,
                }}
              />
            </View>
          ))}

          <View style={styles.prefRow}>
            <View style={{ flex: 1, paddingRight: Spacing.md }}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                Quiet Hours (10 PM – 8 AM)
              </Text>
              <Text style={[Typography.micro, { color: colors.textMuted }]}>
                Silence non-urgent alerts overnight
              </Text>
            </View>
            <Switch
              value={quietHours}
              onValueChange={handleToggleQuietHours}
              trackColor={{
                false: colors.surfaceHighlight,
                true: colors.primary,
              }}
            />
          </View>

          <PrimaryButton
            label="Send Test Alert"
            onPress={handleSendTestAlert}
            loading={sendingTestAlert}
            variant="outline"
            icon={<Bell size={16} color={colors.secondary} />}
          />

          {testAlertStatus ? (
            <View
              style={[
                styles.inlineFeedback,
                {
                  backgroundColor: testAlertStatus.sent
                    ? colors.primarySoft
                    : colors.surfaceSubtle,
                  borderColor: testAlertStatus.sent
                    ? colors.primary
                    : colors.border,
                },
              ]}>
              <Text
                style={[
                  Typography.caption,
                  {
                    color: testAlertStatus.sent
                      ? colors.primary
                      : colors.textSecondary,
                  },
                ]}>
                {testAlertStatus.message}
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Chats & Privacy */}
        <Card style={{ gap: Spacing.md }}>
          <View style={styles.sectionHeader}>
            <ShieldCheck size={18} color={colors.primary} />
            <Text style={[Typography.title3, { color: colors.text }]}>
              Data & Privacy
            </Text>
          </View>

          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            Your financial profile and bank statement extractions are encrypted in transit and used exclusively to power your Nemo AI insights.
          </Text>

          <PrimaryButton
            label="Clear All Nemo Conversations"
            onPress={handleClearChats}
            loading={clearingChats}
            variant="outline"
            icon={<MessageSquareOff size={17} color={colors.text} />}
          />
        </Card>

        <PrimaryButton
          label="Sign Out"
          onPress={handleLogout}
          variant="danger"
          icon={<LogOut size={17} color={colors.danger} />}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  field: {
    gap: 6,
  },
  input: {
    height: 46,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
  },
  tripleRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineFeedback: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
