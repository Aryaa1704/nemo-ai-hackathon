import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  MessageCircle,
  Mic,
  PieChart,
  Plus,
  Repeat,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NemoMascot } from '../../components/nemo/NemoMascot';
import {
  AnimatedNumber,
  Badge,
  Card,
  ProgressBar,
  triggerHaptic,
} from '../../components/ui/Primitives';
import {
  Palette,
  Radii,
  Spacing,
  Typography,
} from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api, ApiError } from '../../services/api';
import type { DashboardData } from '../../types/api';
import {
  formatCurrency,
  formatDateShort,
  formatPercent,
  getMonthlySavingsNeeded,
} from '../../utils/format';

const DASHBOARD_CACHE_KEY = '@nemo_cache_dashboard';

export default function DashboardScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { user, dashboardVersion } = useAuth();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hideBalance, setHideBalance] = useState(false);

  const inFlightRef = useRef(false);
  const hasDataRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(DASHBOARD_CACHE_KEY)
      .then((raw) => {
        if (!active || !raw || hasDataRef.current) return;
        const parsed = JSON.parse(raw) as DashboardData;
        if (parsed && typeof parsed.availableBalance === 'number') {
          hasDataRef.current = true;
          setData(parsed);
          setLoading(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (isRefresh) setRefreshing(true);
    else if (!hasDataRef.current) setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard();
      hasDataRef.current = true;
      setData(res);
      AsyncStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(res)).catch(() => {});
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load dashboard right now.'
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard, dashboardVersion]);

  const topInsight = data?.insights?.[0];
  const split = data?.paycheckSplit || { needs: 0, wants: 0, savings: 0 };
  const splitTotal = Math.max(1, split.needs + split.wants + split.savings);
  const daysLeft =
    data?.daysRemainingInMonth ?? Math.max(1, 30 - new Date().getDate() + 1);
  const safeToSpend =
    data?.safeToSpendToday ??
    Math.max(0, Math.round((data?.availableBalance ?? 0) / Math.max(1, daysLeft)));
  const dailyBurn = Math.round(
    (data?.totalExpenses ?? 0) / Math.max(1, new Date().getDate())
  );
  const isOverPace = dailyBurn > safeToSpend;
  const paceProgress =
    safeToSpend > 0
      ? Math.min(100, Math.max(8, Math.round((dailyBurn / safeToSpend) * 100)))
      : dailyBurn > 0
        ? 100
        : 0;
  const savingsRate =
    data && data.totalIncome > 0
      ? Math.round(((data.totalIncome - data.totalExpenses) / data.totalIncome) * 100)
      : 0;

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
          <View style={styles.skeletonWrap}>
            <View style={[styles.skeletonBlock, { height: 188, borderRadius: Radii.xxl }]} />
            <View style={styles.skeletonRow}>
              <View style={[styles.skeletonBlock, styles.skeletonHalf, { height: 108, borderRadius: Radii.xl }]} />
              <View style={[styles.skeletonBlock, styles.skeletonHalf, { height: 108, borderRadius: Radii.xl }]} />
            </View>
            <View style={[styles.skeletonBlock, { height: 140, borderRadius: Radii.xl }]} />
            <View style={[styles.skeletonBlock, { height: 120, borderRadius: Radii.xl }]} />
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
            {/* Obsidian Bento Hero Card */}
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: isDark ? '#111113' : '#FFFFFF',
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : '#EAEAEA',
                },
                data.isEstimated && styles.heroCardEstimated,
              ]}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLabelRow}>
                  <Text style={[styles.heroMicroLabel, { color: colors.textMuted }]}>
                    AVAILABLE BALANCE
                  </Text>
                  <Pressable
                    onPress={() => {
                      triggerHaptic('light');
                      setHideBalance((v) => !v);
                    }}
                    hitSlop={10}
                    accessibilityLabel={hideBalance ? 'Show balance' : 'Hide balance'}>
                    {hideBalance ? (
                      <EyeOff size={15} color={colors.textMuted} />
                    ) : (
                      <Eye size={15} color={colors.textMuted} />
                    )}
                  </Pressable>
                </View>
                <Badge
                  label={data.isEstimated ? 'ESTIMATED' : 'ACTUAL'}
                  tone={data.isEstimated ? 'warning' : 'primary'}
                />
              </View>

              {hideBalance ? (
                <Text style={[styles.heroBalanceText, { color: colors.text }]}>
                  ₹•••••
                </Text>
              ) : (
                <AnimatedNumber
                  value={data.availableBalance}
                  prefix="₹"
                  decimals={0}
                  style={[styles.heroBalanceText, { color: colors.text }]}
                />
              )}

              <View
                style={[
                  styles.heroFooter,
                  { borderTopColor: colors.borderSubtle },
                ]}>
                <Text
                  style={[
                    Typography.caption,
                    styles.tabularText,
                    { color: colors.textMuted },
                  ]}>
                  Savings {hideBalance ? '₹•••••' : formatCurrency(data.currentSavings)} · Debt{' '}
                  {hideBalance ? '₹•••••' : formatCurrency(data.existingDebt)}
                </Text>
              </View>
            </View>

            {/* 2-Column Bento Sub-Grid */}
            <View style={styles.bentoGrid}>
              {/* Left Bento Tile: Safe to Spend */}
              <View
                style={[
                  styles.bentoTile,
                  {
                    backgroundColor: isDark ? '#111113' : '#FFFFFF',
                    borderColor: colors.border,
                  },
                ]}>
                <View style={styles.bentoHeader}>
                  <Text style={[styles.bentoLabel, { color: colors.textMuted }]}>
                    SAFE TO SPEND
                  </Text>
                  <Text
                    style={[
                      Typography.micro,
                      {
                        color: isOverPace ? colors.warning : colors.success,
                        fontWeight: '700',
                      },
                    ]}>
                    {daysLeft}d left
                  </Text>
                </View>

                <View style={styles.bentoValueBlock}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.bentoPrimaryValue, { color: colors.text }]}>
                    {hideBalance ? '₹••••' : formatCurrency(safeToSpend)}
                    <Text
                      style={[
                        Typography.caption,
                        { color: colors.textMuted, fontWeight: '500' },
                      ]}>
                      {' '}
                      / day
                    </Text>
                  </Text>
                </View>

                <View style={styles.bentoPaceWrap}>
                  <ProgressBar
                    progress={paceProgress}
                    color={isOverPace ? Palette.amber500 : Palette.emerald500}
                    height={5}
                  />
                  <Text
                    style={[
                      Typography.micro,
                      {
                        color: isOverPace ? colors.warning : colors.textMuted,
                      },
                    ]}>
                    {isOverPace ? 'Above daily pace' : 'Within daily pace'}
                  </Text>
                </View>
              </View>

              {/* Right Bento Tile: Cashflow */}
              <View
                style={[
                  styles.bentoTile,
                  {
                    backgroundColor: isDark ? '#111113' : '#FFFFFF',
                    borderColor: colors.border,
                  },
                ]}>
                <View style={styles.bentoHeader}>
                  <Text style={[styles.bentoLabel, { color: colors.textMuted }]}>
                    CASHFLOW
                  </Text>
                  <View
                    style={[
                      styles.rateBadge,
                      {
                        backgroundColor:
                          savingsRate >= 0
                            ? colors.successSoft
                            : colors.dangerSoft,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.rateBadgeText,
                        {
                          color:
                            savingsRate >= 0 ? colors.success : colors.danger,
                        },
                      ]}>
                      {hideBalance
                        ? '••% NET'
                        : `${savingsRate >= 0 ? '+' : ''}${savingsRate}% NET`}
                    </Text>
                  </View>
                </View>

                <View style={styles.cashflowStack}>
                  <View style={styles.cashflowRow}>
                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      In
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.cashflowAmount,
                        {
                          color: isDark
                            ? Palette.emerald400
                            : Palette.emerald600,
                        },
                      ]}>
                      {hideBalance ? '₹•••••' : formatCurrency(data.totalIncome)}
                    </Text>
                  </View>

                  <View style={styles.cashflowRow}>
                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      Out
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.cashflowAmount,
                        {
                          color: isDark ? Palette.rose400 : Palette.rose500,
                        },
                      ]}>
                      {hideBalance
                        ? '₹•••••'
                        : formatCurrency(data.totalExpenses)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* 4-Column Quick Actions (Fintech RoundBtn Pattern) */}
            <View style={styles.quickActionsRow}>
              {[
                {
                  label: 'Expense',
                  icon: <ArrowUpRight size={18} color={colors.danger} />,
                  bg: colors.dangerSoft,
                  route: '/(tabs)/finances' as const,
                },
                {
                  label: 'Income',
                  icon: <ArrowDownLeft size={18} color={colors.primary} />,
                  bg: colors.primarySoft,
                  route: '/(tabs)/finances' as const,
                },
                {
                  label: 'Budgets',
                  icon: <PieChart size={18} color={colors.secondary} />,
                  bg: colors.secondarySoft,
                  route: '/(tabs)/finances' as const,
                },
                {
                  label: 'Ask Nemo',
                  icon: <Sparkles size={18} color={colors.text} />,
                  bg: colors.surfaceHighlight,
                  route: '/(tabs)/nemo' as const,
                },
              ].map((act) => (
                <Pressable
                  key={act.label}
                  onPress={() => {
                    triggerHaptic('light');
                    router.push(act.route);
                  }}
                  style={styles.quickActionItem}>
                  <View
                    style={[
                      styles.quickActionCircle,
                      { backgroundColor: act.bg, borderColor: colors.border },
                    ]}>
                    {act.icon}
                  </View>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {act.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Inline Ask Nemo Prompt Bar */}
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                router.push('/(tabs)/nemo');
              }}
              style={[
                styles.askNemoBar,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}>
              <NemoMascot expression="happy" size={28} />
              <Text
                style={[
                  Typography.body,
                  { color: colors.textMuted, flex: 1 },
                ]}
                numberOfLines={1}>
                Ask Nemo about your money...
              </Text>
              <View style={styles.askNemoBarIcons}>
                <View
                  style={[
                    styles.askNemoIconPill,
                    { backgroundColor: colors.primarySoft },
                  ]}>
                  <Mic size={15} color={colors.primary} />
                </View>
                <ArrowRight size={16} color={colors.textMuted} />
              </View>
            </Pressable>

            {/* Nemo AI Insight Card */}
            {(topInsight || data.totalExpenses > 0) && (
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  router.push('/(tabs)/nemo');
                }}>
                <Card
                  style={{
                    borderColor:
                      topInsight?.severity === 'warning' ||
                      topInsight?.severity === 'critical' ||
                      isOverPace
                        ? colors.warning
                        : colors.secondary,
                    backgroundColor:
                      topInsight?.severity === 'warning' ||
                      topInsight?.severity === 'critical'
                        ? colors.warningSoft
                        : colors.secondarySoft,
                    gap: Spacing.sm,
                  }}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleRow}>
                      <Sparkles
                        size={16}
                        color={
                          topInsight?.severity === 'warning' || isOverPace
                            ? colors.warning
                            : colors.secondary
                        }
                      />
                      <Text style={[Typography.title3, { color: colors.text }]}>
                        {topInsight ? topInsight.title : 'Nemo AI Insight'}
                      </Text>
                    </View>
                    <MessageCircle size={16} color={colors.textMuted} />
                  </View>
                  {topInsight ? (
                    <Text style={[Typography.body, { color: colors.textSecondary }]}>
                      {topInsight.description}
                    </Text>
                  ) : null}
                  <View
                    style={[
                      styles.paceBanner,
                      {
                        backgroundColor: isOverPace
                          ? 'rgba(245, 158, 11, 0.14)'
                          : 'rgba(16, 185, 129, 0.12)',
                        borderColor: isOverPace
                          ? 'rgba(245, 158, 11, 0.35)'
                          : 'rgba(16, 185, 129, 0.3)',
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.micro,
                        {
                          color: isOverPace ? colors.warning : colors.success,
                          fontWeight: '700',
                        },
                      ]}>
                      DAILY PACE HEADS-UP
                    </Text>
                    <Text
                      style={[
                        Typography.caption,
                        { color: colors.text, fontWeight: '600' },
                      ]}>
                      Spending ~{formatCurrency(dailyBurn)}/day · Safe limit is{' '}
                      {formatCurrency(safeToSpend)}/day
                    </Text>
                  </View>
                </Card>
              </Pressable>
            )}

            {/* Paycheck Smart Splitter */}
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

            {/* Expense Breakdown */}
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
                <>
                  {/* 120x120 SVG Donut Chart + Compact Legend */}
                  {(() => {
                    const topCategories = [...data.expenseBreakdown]
                      .sort((a, b) => b.amount - a.amount)
                      .slice(0, 5);
                    const chartTotal = Math.max(
                      1,
                      data.totalExpenses ||
                        topCategories.reduce((sum, c) => sum + c.amount, 0)
                    );
                    const segmentPalette = [
                      colors.primary,
                      colors.secondary,
                      colors.accent,
                      isDark ? '#E4E4E7' : '#18181B',
                      isDark ? '#71717A' : '#94A3B8',
                    ];
                    const size = 120;
                    const strokeWidth = 14;
                    const radius = (size - strokeWidth) / 2;
                    const circumference = 2 * Math.PI * radius;
                    let cumulativeOffset = 0;

                    return (
                      <View style={styles.donutRow}>
                        <View style={styles.donutWrap}>
                          <Svg width={size} height={size}>
                            <Circle
                              cx={size / 2}
                              cy={size / 2}
                              r={radius}
                              stroke={colors.surfaceHighlight}
                              strokeWidth={strokeWidth}
                              fill="none"
                            />
                            <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                              {topCategories.map((cat, idx) => {
                                const ratio = Math.max(0, cat.amount / chartTotal);
                                const rawLen = ratio * circumference;
                                const gap = topCategories.length > 1 ? 2 : 0;
                                const segLen = Math.max(0, rawLen - gap);
                                const offset = cumulativeOffset;
                                cumulativeOffset += rawLen;
                                if (segLen <= 0) return null;
                                return (
                                  <Circle
                                    key={cat.category}
                                    cx={size / 2}
                                    cy={size / 2}
                                    r={radius}
                                    stroke={segmentPalette[idx % segmentPalette.length]}
                                    strokeWidth={strokeWidth}
                                    strokeDasharray={`${segLen} ${circumference}`}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="butt"
                                    fill="none"
                                  />
                                );
                              })}
                            </G>
                          </Svg>
                          <View style={styles.donutCenter} pointerEvents="none">
                            <Text style={[Typography.micro, { color: colors.textMuted }]}>
                              TOTAL
                            </Text>
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              style={[
                                Typography.title3,
                                { color: colors.text, fontSize: 14, maxWidth: 82 },
                              ]}>
                              {formatCurrency(data.totalExpenses)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.donutLegend}>
                          {topCategories.map((cat, idx) => {
                            const pct = formatPercent(cat.amount, chartTotal);
                            return (
                              <View key={cat.category} style={styles.legendItem}>
                                <View
                                  style={[
                                    styles.dot,
                                    {
                                      backgroundColor:
                                        segmentPalette[idx % segmentPalette.length],
                                    },
                                  ]}
                                />
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    Typography.caption,
                                    { color: colors.textSecondary, flex: 1 },
                                  ]}>
                                  {cat.category}
                                </Text>
                                <Text
                                  style={[
                                    Typography.caption,
                                    { color: colors.text, fontWeight: '600' },
                                  ]}>
                                  {pct}%
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })()}

                  {data.expenseBreakdown.map((item) => {
                    const hasBudget = item.budgetLimit > 0;
                    const pct = hasBudget
                      ? Math.max(0, Math.round((item.amount / item.budgetLimit) * 100))
                      : formatPercent(item.amount, Math.max(1, data.totalExpenses));
                    const isOver = hasBudget && pct >= 100;
                    const isWarning = hasBudget && pct >= 85 && pct < 100;
                    const barColor = isOver
                      ? '#EF4444'
                      : isWarning
                        ? '#F59E0B'
                        : isDark
                          ? '#E4E4E7'
                          : colors.text;
                    const amountColor = isOver
                      ? '#EF4444'
                      : isWarning
                        ? '#F59E0B'
                        : colors.textSecondary;

                    return (
                      <View key={item.category} style={{ gap: 6 }}>
                        <View style={styles.breakdownRow}>
                          <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                            {item.category}
                          </Text>
                          <Text style={[Typography.caption, { color: amountColor }]}>
                            {formatCurrency(item.amount)}
                            {hasBudget
                              ? ` / ${formatCurrency(item.budgetLimit)} (${pct}%)`
                              : ` (${pct}%)`}
                          </Text>
                        </View>
                        <ProgressBar progress={pct} color={barColor} height={8} />
                      </View>
                    );
                  })}
                </>
              )}
            </Card>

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
                  const monthlyNeeded = getMonthlySavingsNeeded(
                    goal.currentAmount,
                    goal.targetAmount,
                    goal.targetDate
                  );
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
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {formatCurrency(monthlyNeeded)}/mo needed
                      </Text>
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
                      {sub.frequency && sub.frequency.toLowerCase() !== 'monthly' ? (
                        <Text style={[Typography.micro, { color: colors.textMuted }]}>
                          {sub.frequency.toUpperCase()}
                        </Text>
                      ) : null}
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
                            tx.type === 'income' ? colors.success : colors.danger,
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
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 100,
    gap: Spacing.lg,
  },
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
  },
  quickActionItem: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  quickActionCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  skeletonWrap: {
    gap: Spacing.md,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  skeletonHalf: {
    flex: 1,
  },
  skeletonBlock: {
    backgroundColor: '#18181B',
    opacity: 0.72,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  heroCard: {
    borderRadius: 24,
    padding: Spacing.xl,
    borderWidth: 1,
  },
  heroCardEstimated: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroMicroLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  heroBalanceText: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.4,
    lineHeight: 46,
    fontVariant: ['tabular-nums'],
    marginTop: 10,
  },
  heroFooter: {
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  bentoGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  bentoTile: {
    flex: 1,
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  bentoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bentoLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  bentoValueBlock: {
    gap: 2,
  },
  bentoPrimaryValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  bentoPaceWrap: {
    gap: 6,
  },
  rateBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  rateBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  cashflowStack: {
    gap: 8,
  },
  cashflowRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  cashflowAmount: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  askNemoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.xl,
    borderWidth: 1,
  },
  askNemoBarIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  askNemoIconPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paceBanner: {
    marginTop: 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 2,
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
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
  donutWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutLegend: {
    flex: 1,
    gap: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
