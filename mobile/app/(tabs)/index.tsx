import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  MessageCircle,
  Repeat,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NemoMascot } from '../../components/nemo/NemoMascot';
import {
  AnimatedNumber,
  Badge,
  Card,
  MotionFadeSlide,
  ProgressBar,
  triggerHaptic,
} from '../../components/ui/Primitives';
import {
  Palette,
  Radii,
  Spacing,
  Typography,
  getCategoryColor,
} from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api, ApiError } from '../../services/api';
import type { DashboardData } from '../../types/api';
import { formatCurrency, formatDateShort, formatPercent } from '../../utils/format';

export default function DashboardScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { user, dashboardVersion } = useAuth();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading((prev) => (data ? prev : true));
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load dashboard right now.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard(false);
    }, [loadDashboard, dashboardVersion])
  );

  const topInsight = data?.insights?.[0];
  const split = data?.paycheckSplit || { needs: 0, wants: 0, savings: 0 };
  const splitTotal = Math.max(1, split.needs + split.wants + split.savings);

  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboard(true)}
            tintColor={colors.primary}
          />
        }>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              Welcome back,
            </Text>
            <Text style={[Typography.title1, { color: colors.text }]}>
              {firstName}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.push('/(tabs)/nemo');
            }}
            style={[
              styles.askNemoBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
              },
            ]}>
            <NemoMascot expression="happy" size={32} />
            <Text style={[Typography.caption, { color: colors.primary, fontWeight: '700' }]}>
              Ask Nemo
            </Text>
          </Pressable>
        </View>

        {loading && !data ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[Typography.caption, { color: colors.textMuted, marginTop: Spacing.md }]}>
              Calculating your financial snapshot...
            </Text>
          </View>
        ) : error && !data ? (
          <Card style={{ borderColor: colors.danger, gap: Spacing.sm }}>
            <Text style={[Typography.title3, { color: colors.danger }]}>
              Connection Issue
            </Text>
            <Text style={[Typography.body, { color: colors.textSecondary }]}>
              {error}
            </Text>
          </Card>
        ) : data ? (
          <>
            {/* Hero Balance Card */}
            <MotionFadeSlide delay={0}>
              <LinearGradient
                colors={
                  isDark
                    ? ['#0F2438', '#0D1B2E', '#0B1526']
                    : ['#0B1120', '#16233B', '#1B2E4B']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroCard}>
                <View style={styles.heroTopRow}>
                  <Text style={[Typography.caption, { color: Palette.slate300 }]}>
                    Available Balance
                  </Text>
                  <Badge
                    label={data.isEstimated ? 'ESTIMATED' : 'ACTUAL'}
                    tone={data.isEstimated ? 'warning' : 'primary'}
                  />
                </View>

                <AnimatedNumber
                  value={data.availableBalance}
                  prefix="$"
                  decimals={0}
                  style={[Typography.hero, { color: Palette.white, marginTop: 6 }]}
                />

                <View style={styles.heroStatsRow}>
                  <View style={styles.heroStat}>
                    <View style={[styles.statIcon, { backgroundColor: 'rgba(16, 185, 129, 0.18)' }]}>
                      <ArrowDownLeft size={16} color={Palette.emerald400} />
                    </View>
                    <View>
                      <Text style={[Typography.micro, { color: Palette.slate400 }]}>
                        INCOME
                      </Text>
                      <Text style={[Typography.title3, { color: Palette.emerald400 }]}>
                        {formatCurrency(data.totalIncome)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.heroDivider} />

                  <View style={styles.heroStat}>
                    <View style={[styles.statIcon, { backgroundColor: 'rgba(244, 63, 94, 0.18)' }]}>
                      <ArrowUpRight size={16} color={Palette.rose400} />
                    </View>
                    <View>
                      <Text style={[Typography.micro, { color: Palette.slate400 }]}>
                        EXPENSES
                      </Text>
                      <Text style={[Typography.title3, { color: Palette.rose400 }]}>
                        {formatCurrency(data.totalExpenses)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.netWorthRow}>
                  <Text style={[Typography.micro, { color: Palette.slate400 }]}>
                    Savings {formatCurrency(data.currentSavings)} · Debt{' '}
                    {formatCurrency(data.existingDebt)}
                  </Text>
                </View>
              </LinearGradient>
            </MotionFadeSlide>

            {/* Nemo AI Insight Card */}
            {topInsight && (
              <MotionFadeSlide delay={70}>
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    router.push('/(tabs)/nemo');
                  }}>
                  <Card
                    style={{
                      borderColor:
                        topInsight.severity === 'warning' ||
                        topInsight.severity === 'critical'
                          ? colors.warning
                          : colors.secondary,
                      backgroundColor:
                        topInsight.severity === 'warning' ||
                        topInsight.severity === 'critical'
                          ? colors.warningSoft
                          : colors.secondarySoft,
                      gap: Spacing.sm,
                    }}>
                    <View style={styles.cardHeader}>
                      <View style={styles.cardTitleRow}>
                        <Sparkles
                          size={16}
                          color={
                            topInsight.severity === 'warning'
                              ? colors.warning
                              : colors.secondary
                          }
                        />
                        <Text style={[Typography.title3, { color: colors.text }]}>
                          {topInsight.title}
                        </Text>
                      </View>
                      <MessageCircle size={16} color={colors.textMuted} />
                    </View>
                    <Text style={[Typography.body, { color: colors.textSecondary }]}>
                      {topInsight.description}
                    </Text>
                  </Card>
                </Pressable>
              </MotionFadeSlide>
            )}

            {/* Paycheck Smart Splitter */}
            <MotionFadeSlide delay={140}>
              <Card style={{ gap: Spacing.md }}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                  <TrendingUp size={18} color={colors.primary} />
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    Paycheck Smart Splitter
                  </Text>
                </View>
                <Badge label="50 / 30 / 20" tone="secondary" />
              </View>

              <View style={styles.splitBar}>
                <View
                  style={{
                    flex: Math.max(1, split.needs),
                    backgroundColor: Palette.cyan500,
                  }}
                />
                <View
                  style={{
                    flex: Math.max(1, split.wants),
                    backgroundColor: Palette.amber500,
                  }}
                />
                <View
                  style={{
                    flex: Math.max(1, split.savings),
                    backgroundColor: Palette.emerald500,
                  }}
                />
              </View>

              <View style={styles.splitGrid}>
                <View style={styles.splitItem}>
                  <View style={styles.splitLabelRow}>
                    <View style={[styles.dot, { backgroundColor: Palette.cyan500 }]} />
                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      Needs ({formatPercent(split.needs, splitTotal)}%)
                    </Text>
                  </View>
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    {formatCurrency(split.needs)}
                  </Text>
                </View>

                <View style={styles.splitItem}>
                  <View style={styles.splitLabelRow}>
                    <View style={[styles.dot, { backgroundColor: Palette.amber500 }]} />
                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      Wants ({formatPercent(split.wants, splitTotal)}%)
                    </Text>
                  </View>
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    {formatCurrency(split.wants)}
                  </Text>
                </View>

                <View style={styles.splitItem}>
                  <View style={styles.splitLabelRow}>
                    <View style={[styles.dot, { backgroundColor: Palette.emerald500 }]} />
                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      Savings ({formatPercent(split.savings, splitTotal)}%)
                    </Text>
                  </View>
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    {formatCurrency(split.savings)}
                  </Text>
                </View>
              </View>
              </Card>
            </MotionFadeSlide>

            {/* Expense Breakdown */}
            <MotionFadeSlide delay={210}>
              <Card style={{ gap: Spacing.md }}>
              <View style={styles.cardHeader}>
                <Text style={[Typography.title3, { color: colors.text }]}>
                  Expense Breakdown
                </Text>
                <Pressable onPress={() => router.push('/(tabs)/finances')}>
                  <Text style={[Typography.caption, { color: colors.primary }]}>
                    Manage
                  </Text>
                </Pressable>
              </View>

              {data.expenseBreakdown.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  No expenses logged yet this month.
                </Text>
              ) : (
                data.expenseBreakdown.map((item) => {
                  const pct =
                    item.budgetLimit > 0
                      ? formatPercent(item.amount, item.budgetLimit)
                      : formatPercent(item.amount, Math.max(1, data.totalExpenses));
                  const over = item.budgetLimit > 0 && item.amount > item.budgetLimit;
                  const barColor = over
                    ? colors.danger
                    : item.color || getCategoryColor(item.category);

                  return (
                    <View key={item.category} style={{ gap: 6 }}>
                      <View style={styles.breakdownRow}>
                        <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                          {item.category}
                        </Text>
                        <Text style={[Typography.caption, { color: over ? colors.danger : colors.textSecondary }]}>
                          {formatCurrency(item.amount)}
                          {item.budgetLimit > 0
                            ? ` / ${formatCurrency(item.budgetLimit)}`
                            : ''}
                        </Text>
                      </View>
                      <ProgressBar progress={pct} color={barColor} height={8} />
                    </View>
                  );
                })
              )}
              </Card>
            </MotionFadeSlide>

            {/* Savings Goals */}
            <Card style={{ gap: Spacing.md }}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                  <Target size={18} color={colors.primary} />
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    Savings Goals
                  </Text>
                </View>
                <Pressable onPress={() => router.push('/(tabs)/finances')}>
                  <Text style={[Typography.caption, { color: colors.primary }]}>
                    View All
                  </Text>
                </Pressable>
              </View>

              {data.savingsGoals.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  Set a savings goal in Finances to track your progress.
                </Text>
              ) : (
                data.savingsGoals.slice(0, 3).map((goal) => {
                  const pct = formatPercent(goal.currentAmount, goal.targetAmount);
                  return (
                    <View key={goal.id} style={{ gap: 6 }}>
                      <View style={styles.breakdownRow}>
                        <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                          {goal.title}
                        </Text>
                        <Text style={[Typography.caption, { color: colors.primary }]}>
                          {formatCurrency(goal.currentAmount)} /{' '}
                          {formatCurrency(goal.targetAmount)} ({pct}%)
                        </Text>
                      </View>
                      <ProgressBar progress={pct} color={colors.primary} height={8} />
                    </View>
                  );
                })
              )}
            </Card>

            {/* Recurring Subscriptions */}
            <Card style={{ gap: Spacing.md }}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                  <Repeat size={17} color={colors.accent} />
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    Recurring Subscriptions
                  </Text>
                </View>
                <Badge
                  label={`${data.subscriptions.length} ACTIVE`}
                  tone="warning"
                />
              </View>

              {data.subscriptions.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textMuted }]}>
                  No recurring subscriptions detected yet.
                </Text>
              ) : (
                data.subscriptions.map((sub, i) => (
                  <View
                    key={`${sub.name}-${i}`}
                    style={[
                      styles.subRow,
                      i < data.subscriptions.length - 1 && {
                        borderBottomColor: colors.borderSubtle,
                        borderBottomWidth: 1,
                        paddingBottom: Spacing.sm,
                      },
                    ]}>
                    <View>
                      <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                        {sub.name}
                      </Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {sub.frequency.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[Typography.title3, { color: colors.text }]}>
                      {formatCurrency(sub.amount, true)}
                    </Text>
                  </View>
                ))
              )}
            </Card>

            {/* Recent Transactions */}
            {data.recentTransactions.length > 0 && (
              <Card style={{ gap: Spacing.md }}>
                <View style={styles.cardHeader}>
                  <Text style={[Typography.title3, { color: colors.text }]}>
                    Recent Activity
                  </Text>
                  <Pressable onPress={() => router.push('/(tabs)/finances')}>
                    <Text style={[Typography.caption, { color: colors.primary }]}>
                      See All
                    </Text>
                  </Pressable>
                </View>

                {data.recentTransactions.slice(0, 4).map((tx) => (
                  <View key={tx.id} style={styles.txRow}>
                    <View>
                      <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                        {tx.description}
                      </Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {tx.category} · {formatDateShort(tx.date)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        Typography.bodyMedium,
                        {
                          color:
                            tx.type === 'income' ? colors.success : colors.text,
                          fontWeight: '700',
                        },
                      ]}>
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, true)}
                    </Text>
                  </View>
                ))}
              </Card>
            )}
          </>
        ) : null}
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
  askNemoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 14,
    paddingLeft: 6,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  loadingWrap: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  heroCard: {
    borderRadius: Radii.xxl,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xl,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.15)',
  },
  heroStat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroDivider: {
    width: 1,
    height: 34,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
    marginHorizontal: Spacing.md,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  netWorthRow: {
    marginTop: Spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  splitBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 3,
  },
  splitGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  splitItem: {
    flex: 1,
    gap: 4,
  },
  splitLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
