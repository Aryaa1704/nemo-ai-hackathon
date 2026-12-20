import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from 'expo-router';
import {
  Check,
  Edit3,
  FileText,
  Plus,
  Repeat,
  Target,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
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
  ProgressBar,
  triggerHaptic,
} from '../../components/ui/Primitives';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  Palette,
  Radii,
  Spacing,
  Typography,
  getCategoryColor,
} from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api, ApiError } from '../../services/api';
import type {
  Budget,
  ExtractedTransaction,
  SavingsGoal,
  Transaction,
} from '../../types/api';
import {
  formatCurrency,
  formatDateShort,
  formatPercent,
  getMonthlySavingsNeeded,
} from '../../utils/format';

type SectionTab = 'transactions' | 'budgets' | 'goals';

const FINANCES_CACHE_KEY = '@nemo_cache_finances';

const CATEGORY_ALIASES: Record<string, string> = {
  Transportation: 'Transport',
};

function normalizeCategory(category: string): string {
  return CATEGORY_ALIASES[category] || category;
}

export default function FinancesScreen() {
  const { colors } = useTheme();
  const { bumpDashboard, dashboardVersion } = useAuth();

  const [activeTab, setActiveTab] = useState<SectionTab>('transactions');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  // Transaction Modal
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<string>('Food');
  const [txDescription, setTxDescription] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txRecurring, setTxRecurring] = useState(false);
  const [savingTx, setSavingTx] = useState(false);

  // Budget Modal
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState<string>('Food');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  // Goal Modal
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // PDF Import Modal
  const [importingPdf, setImportingPdf] = useState(false);
  const [confirmingPdf, setConfirmingPdf] = useState(false);
  const [pdfModalVisible, setPdfModalVisible] = useState(false);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [extractedTxs, setExtractedTxs] = useState<ExtractedTransaction[]>([]);
  const [pdfSummary, setPdfSummary] = useState<{
    totalIncome: number;
    totalExpenses: number;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(FINANCES_CACHE_KEY)
      .then((raw) => {
        if (!active || !raw || hasLoadedRef.current) return;
        const parsed = JSON.parse(raw) as {
          transactions?: Transaction[];
          budgets?: Budget[];
          goals?: SavingsGoal[];
        };
        if (parsed) {
          setTransactions(parsed.transactions || []);
          setBudgets(parsed.budgets || []);
          setGoals(parsed.goals || []);
          hasLoadedRef.current = true;
          setLoading(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (inFlightRef.current && !isRefresh) return;
    inFlightRef.current = true;
    if (isRefresh) setRefreshing(true);
    else if (!hasLoadedRef.current) setLoading(true);
    setError(null);
    try {
      const [txRes, budRes, goalRes] = await Promise.all([
        api.getTransactions(),
        api.getBudgets(),
        api.getGoals(),
      ]);
      const nextTx = txRes.transactions || [];
      const nextBud = budRes.budgets || [];
      const nextGoals = goalRes.goals || [];
      setTransactions(nextTx);
      setBudgets(nextBud);
      setGoals(nextGoals);
      hasLoadedRef.current = true;
      AsyncStorage.setItem(
        FINANCES_CACHE_KEY,
        JSON.stringify({
          transactions: nextTx,
          budgets: nextBud,
          goals: nextGoals,
        })
      ).catch(() => {});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load finances.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll(false);
    }, [loadAll, dashboardVersion])
  );

  const categoriesAvailable = useMemo(() => {
    const set = new Set<string>(['All']);
    transactions
      .filter((t) => typeFilter === 'all' || t.type === typeFilter)
      .forEach((t) => set.add(normalizeCategory(t.category)));
    return Array.from(set);
  }, [transactions, typeFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (
        categoryFilter !== 'All' &&
        normalizeCategory(t.category) !== categoryFilter
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, typeFilter, categoryFilter]);

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const key = normalizeCategory(t.category);
        map[key] = (map[key] || 0) + Number(t.amount || 0);
      });
    return map;
  }, [transactions]);

  // Transaction CRUD
  const openNewTx = () => {
    setEditingTx(null);
    setTxType('expense');
    setTxAmount('');
    setTxCategory('Food');
    setTxDescription('');
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxRecurring(false);
    setTxModalVisible(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxAmount(String(tx.amount));
    setTxCategory(tx.category);
    setTxDescription(tx.description);
    setTxDate(tx.date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
    setTxRecurring(Boolean(tx.isRecurring));
    setTxModalVisible(true);
  };

  const handleSaveTx = async () => {
    const amt = Number(txAmount);
    if (!amt || amt <= 0 || !txDescription.trim()) return;
    setSavingTx(true);
    try {
      if (editingTx) {
        await api.updateTransaction(editingTx.id, {
          type: txType,
          amount: amt,
          category: txCategory,
          description: txDescription.trim(),
          date: txDate,
          isRecurring: txRecurring,
        });
      } else {
        await api.createTransaction({
          type: txType,
          amount: amt,
          category: txCategory,
          description: txDescription.trim(),
          date: txDate,
          isRecurring: txRecurring,
        });
      }
      triggerHaptic('success');
      setTxModalVisible(false);
      bumpDashboard();
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save transaction.');
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    triggerHaptic('medium');
    try {
      await api.deleteTransaction(id);
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      bumpDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete transaction.');
    }
  };

  // Budget CRUD
  const openEditBudget = (category = 'Food', currentLimit = 500) => {
    setBudgetCategory(category);
    setBudgetLimit(String(currentLimit));
    setBudgetModalVisible(true);
  };

  const handleSaveBudget = async () => {
    const limit = Number(budgetLimit);
    if (!limit || limit <= 0) return;
    setSavingBudget(true);
    try {
      await api.upsertBudget({ category: budgetCategory, monthlyLimit: limit });
      triggerHaptic('success');
      setBudgetModalVisible(false);
      bumpDashboard();
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  // Goal CRUD
  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('0');
    setGoalModalVisible(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setGoalTitle(g.title);
    setGoalTarget(String(g.targetAmount));
    setGoalCurrent(String(g.currentAmount));
    setGoalModalVisible(true);
  };

  const handleSaveGoal = async () => {
    const target = Number(goalTarget);
    const current = Number(goalCurrent) || 0;
    if (!goalTitle.trim() || !target || target <= 0) return;
    setSavingGoal(true);
    try {
      if (editingGoal) {
        await api.updateGoal(editingGoal.id, {
          title: goalTitle.trim(),
          targetAmount: target,
          currentAmount: current,
        });
      } else {
        await api.createGoal({
          title: goalTitle.trim(),
          targetAmount: target,
          currentAmount: current,
        });
      }
      triggerHaptic('success');
      setGoalModalVisible(false);
      bumpDashboard();
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleBoostGoal = async (g: SavingsGoal, delta: number) => {
    triggerHaptic('light');
    try {
      const updated = Math.min(g.targetAmount, g.currentAmount + delta);
      await api.updateGoal(g.id, { currentAmount: updated });
      bumpDashboard();
      await loadAll(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update goal.');
    }
  };

  const handleDeleteGoal = async (id: string) => {
    triggerHaptic('medium');
    try {
      await api.deleteGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
      bumpDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete goal.');
    }
  };

  // PDF Import
  const handleImportPdf = async () => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setImportingPdf(true);
      try {
        const res = await api.uploadBankStatement({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'application/pdf',
          file: (asset as unknown as { file?: File }).file,
        });
        setPdfFileName(res.fileName || asset.name);
        setExtractedTxs(res.extractedTransactions || []);
        setPdfSummary(
          res.summary
            ? {
                totalIncome: res.summary.totalIncome || 0,
                totalExpenses: res.summary.totalExpenses || 0,
              }
            : null
        );
        setPdfModalVisible(true);
        triggerHaptic('success');
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not parse PDF bank statement.'
        );
      } finally {
        setImportingPdf(false);
      }
    } catch {
      setError('Unable to open document picker.');
    }
  };

  const handleConfirmPdf = async () => {
    if (extractedTxs.length === 0) return;
    setConfirmingPdf(true);
    setError(null);
    try {
      await api.confirmBankStatement(extractedTxs);
      triggerHaptic('success');
      setPdfModalVisible(false);
      setExtractedTxs([]);
      setPdfSummary(null);
      setPdfFileName(null);
      bumpDashboard();
      await loadAll(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not import extracted transactions.'
      );
    } finally {
      setConfirmingPdf(false);
    }
  };

  const removeExtractedTx = (index: number) => {
    triggerHaptic('light');
    setExtractedTxs((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[Typography.title1, { color: colors.text }]}>Finances</Text>
        <View style={styles.headerActions}>
          {activeTab === 'transactions' && (
            <Pressable
              onPress={handleImportPdf}
              disabled={importingPdf}
              style={[
                styles.importBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  opacity: importingPdf ? 0.7 : 1,
                },
              ]}>
              <FileText size={16} color={colors.primary} />
              <Text style={[Typography.caption, { color: colors.text, fontWeight: '600' }]}>
                {importingPdf ? 'Parsing...' : 'Import PDF'}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => {
              if (activeTab === 'transactions') openNewTx();
              else if (activeTab === 'budgets') openEditBudget();
              else openNewGoal();
            }}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}>
            <Plus size={18} color={Palette.navy950} />
            <Text style={[Typography.caption, { color: Palette.navy950, fontWeight: '700' }]}>
              {activeTab === 'transactions'
                ? 'Add'
                : activeTab === 'budgets'
                  ? 'Set Budget'
                  : 'New Goal'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Segmented Switch */}
      <View style={{ paddingHorizontal: Spacing.xl, marginBottom: Spacing.md }}>
        <View
          style={[
            styles.segment,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          {(
            [
              { key: 'transactions', label: 'Transactions' },
              { key: 'budgets', label: 'Budgets' },
              { key: 'goals', label: 'Goals' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  triggerHaptic('light');
                  setActiveTab(tab.key);
                }}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: colors.surfaceHighlight },
                ]}>
                <Text
                  style={[
                    Typography.caption,
                    {
                      color: active ? colors.text : colors.textMuted,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAll(true)}
            tintColor={colors.primary}
          />
        }>
        {error ? (
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <Text style={[Typography.caption, { color: colors.danger }]}>{error}</Text>
          </Card>
        ) : null}

        {loading &&
        transactions.length === 0 &&
        budgets.length === 0 &&
        goals.length === 0 ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3, 4].map((idx) => (
              <View
                key={idx}
                style={[styles.skeletonCard, { height: idx === 0 ? 46 : 70 }]}
              />
            ))}
          </View>
        ) : (
          <>

        {/* TRANSACTIONS TAB */}
        {activeTab === 'transactions' && (
          <View style={{ gap: Spacing.md }}>
            {/* Type Filter */}
            <View style={styles.filterRow}>
              {(['all', 'expense', 'income'] as const).map((t) => {
                const active = typeFilter === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setTypeFilter(t);
                      setCategoryFilter('All');
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.caption,
                        { color: active ? colors.primary : colors.textSecondary },
                      ]}>
                      {t === 'all' ? 'All' : t === 'expense' ? 'Expenses' : 'Income'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Category Filter */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}>
              {categoriesAvailable.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCategoryFilter(cat)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active
                          ? colors.secondarySoft
                          : colors.surface,
                        borderColor: active ? colors.secondary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.micro,
                        { color: active ? colors.secondary : colors.textMuted },
                      ]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {filteredTransactions.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
                <Text style={[Typography.body, { color: colors.textMuted }]}>
                  No transactions match this filter.
                </Text>
              </Card>
            ) : (
              filteredTransactions.map((tx) => (
                <Card key={tx.id} style={styles.txCard}>
                  <View
                    style={[
                      styles.catDot,
                      { backgroundColor: getCategoryColor(tx.category) },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <View style={styles.txTitleRow}>
                      <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                        {tx.description}
                      </Text>
                      {tx.isRecurring ? (
                        <Repeat size={13} color={colors.accent} />
                      ) : null}
                    </View>
                    <Text style={[Typography.micro, { color: colors.textMuted }]}>
                      {tx.category} · {formatDateShort(tx.date)}
                    </Text>
                  </View>

                  <Text
                    style={[
                      Typography.title3,
                      {
                        color:
                          tx.type === 'income' ? colors.success : colors.text,
                      },
                    ]}>
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount, true)}
                  </Text>

                  <View style={styles.txActions}>
                    <Pressable onPress={() => openEditTx(tx)} hitSlop={8}>
                      <Edit3 size={16} color={colors.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => handleDeleteTx(tx.id)} hitSlop={8}>
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                </Card>
              ))
            )}
          </View>
        )}

        {/* BUDGETS TAB */}
        {activeTab === 'budgets' && (
          <View style={{ gap: Spacing.md }}>
            {budgets.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: 32, gap: Spacing.sm }}>
                <Text style={[Typography.body, { color: colors.textMuted }]}>
                  No category budgets configured yet.
                </Text>
                <PrimaryButton
                  label="Create First Budget"
                  onPress={() => openEditBudget('Food', 500)}
                  variant="secondary"
                />
              </Card>
            ) : (
              budgets.map((b) => {
                const normalizedBudgetCat = normalizeCategory(b.category);
                const spent = b.spent ?? spentByCategory[normalizedBudgetCat] ?? 0;
                const pct = formatPercent(spent, b.monthlyLimit);
                const over = spent > b.monthlyLimit;
                return (
                  <Card key={b.category} style={{ gap: Spacing.sm }}>
                    <View style={styles.budgetTop}>
                      <View style={styles.txTitleRow}>
                        <View
                          style={[
                            styles.catDot,
                            { backgroundColor: getCategoryColor(b.category) },
                          ]}
                        />
                        <Text style={[Typography.title3, { color: colors.text }]}>
                          {b.category}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => openEditBudget(b.category, b.monthlyLimit)}
                        hitSlop={8}>
                        <Edit3 size={16} color={colors.textMuted} />
                      </Pressable>
                    </View>

                    <View style={styles.budgetTop}>
                      <Text
                        style={[
                          Typography.caption,
                          { color: over ? colors.danger : colors.textSecondary },
                        ]}>
                        {formatCurrency(spent)} spent of{' '}
                        {formatCurrency(b.monthlyLimit)}
                      </Text>
                      <Badge
                        label={over ? 'OVER BUDGET' : `${pct}% USED`}
                        tone={over ? 'danger' : pct > 80 ? 'warning' : 'primary'}
                      />
                    </View>

                    <ProgressBar
                      progress={pct}
                      color={over ? colors.danger : getCategoryColor(b.category)}
                      height={9}
                    />
                  </Card>
                );
              })
            )}
          </View>
        )}

        {/* GOALS TAB */}
        {activeTab === 'goals' && (
          <View style={{ gap: Spacing.md }}>
            {goals.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: 32, gap: Spacing.sm }}>
                <Target size={28} color={colors.primary} />
                <Text style={[Typography.body, { color: colors.textMuted }]}>
                  No savings goals yet.
                </Text>
                <PrimaryButton
                  label="Add Savings Goal"
                  onPress={openNewGoal}
                  variant="secondary"
                />
              </Card>
            ) : (
              goals.map((g) => {
                const pct = formatPercent(g.currentAmount, g.targetAmount);
                const monthlyNeeded = getMonthlySavingsNeeded(
                  g.currentAmount,
                  g.targetAmount,
                  g.targetDate
                );
                return (
                  <Card key={g.id} style={{ gap: Spacing.md }}>
                    <View style={styles.budgetTop}>
                      <Text style={[Typography.title3, { color: colors.text }]}>
                        {g.title}
                      </Text>
                      <View style={styles.txActions}>
                        <Pressable onPress={() => openEditGoal(g)} hitSlop={8}>
                          <Edit3 size={16} color={colors.textMuted} />
                        </Pressable>
                        <Pressable onPress={() => handleDeleteGoal(g.id)} hitSlop={8}>
                          <Trash2 size={16} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.budgetTop}>
                      <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                        {formatCurrency(g.currentAmount)} /{' '}
                        {formatCurrency(g.targetAmount)}
                      </Text>
                      <Badge
                        label={`${pct}%`}
                        tone={pct >= 100 ? 'primary' : 'secondary'}
                      />
                    </View>

                    <ProgressBar progress={pct} color={colors.primary} height={10} />

                    <Text style={[Typography.caption, { color: colors.textMuted }]}>
                      {formatCurrency(monthlyNeeded)}/mo needed to reach target on time
                    </Text>

                    <View style={styles.goalBoostRow}>
                      {[500, 1000, 2500].map((amt) => (
                        <Pressable
                          key={amt}
                          onPress={() => handleBoostGoal(g, amt)}
                          style={[
                            styles.boostChip,
                            {
                              backgroundColor: colors.primarySoft,
                              borderColor: colors.primary,
                            },
                          ]}>
                          <Text style={[Typography.micro, { color: colors.primary }]}>
                            +₹{amt.toLocaleString('en-IN')}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        )}
          </>
        )}
      </ScrollView>

      {/* Transaction Modal */}
      <Modal
        visible={txModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTxModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={[Typography.title2, { color: colors.text }]}>
                {editingTx ? 'Edit Transaction' : 'New Transaction'}
              </Text>
              <Pressable onPress={() => setTxModalVisible(false)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <View
              style={[
                styles.segment,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}>
              {(['expense', 'income'] as const).map((t) => {
                const active = txType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setTxType(t);
                      setTxCategory(t === 'expense' ? 'Food' : 'Salary');
                    }}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: colors.surfaceHighlight },
                    ]}>
                    <Text
                      style={[
                        Typography.caption,
                        { color: active ? colors.text : colors.textMuted },
                      ]}>
                      {t === 'expense' ? 'Expense' : 'Income'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={txDescription}
              onChangeText={setTxDescription}
              placeholder="Description (e.g., Trader Joe's)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <TextInput
              value={txAmount}
              onChangeText={setTxAmount}
              placeholder="Amount (e.g., 45.50)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}>
              {(txType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(
                (cat) => {
                  const active = txCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setTxCategory(cat)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.surfaceSubtle,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          Typography.micro,
                          { color: active ? colors.primary : colors.textSecondary },
                        ]}>
                        {cat}
                      </Text>
                    </Pressable>
                  );
                }
              )}
            </ScrollView>

            <View style={styles.switchRow}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                Recurring monthly
              </Text>
              <Switch
                value={txRecurring}
                onValueChange={setTxRecurring}
                trackColor={{ false: colors.surfaceHighlight, true: colors.primary }}
              />
            </View>

            <PrimaryButton
              label={editingTx ? 'Save Changes' : 'Add Transaction'}
              onPress={handleSaveTx}
              loading={savingTx}
              icon={<Check size={17} color={Palette.navy950} />}
            />
          </View>
        </View>
      </Modal>

      {/* Budget Modal */}
      <Modal
        visible={budgetModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBudgetModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={[Typography.title2, { color: colors.text }]}>
                Set Category Budget
              </Text>
              <Pressable onPress={() => setBudgetModalVisible(false)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}>
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = budgetCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setBudgetCategory(cat)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.surfaceSubtle,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.micro,
                        { color: active ? colors.primary : colors.textSecondary },
                      ]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <TextInput
              value={budgetLimit}
              onChangeText={setBudgetLimit}
              placeholder="Monthly Limit (₹)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <PrimaryButton
              label="Save Budget"
              onPress={handleSaveBudget}
              loading={savingBudget}
            />
          </View>
        </View>
      </Modal>

      {/* Goal Modal */}
      <Modal
        visible={goalModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGoalModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={[Typography.title2, { color: colors.text }]}>
                {editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
              </Text>
              <Pressable onPress={() => setGoalModalVisible(false)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="Goal title (e.g., Emergency Fund)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <TextInput
              value={goalTarget}
              onChangeText={setGoalTarget}
              placeholder="Target Amount (₹)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <TextInput
              value={goalCurrent}
              onChangeText={setGoalCurrent}
              placeholder="Current Saved (₹)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <PrimaryButton
              label={editingGoal ? 'Save Goal' : 'Create Goal'}
              onPress={handleSaveGoal}
              loading={savingGoal}
            />
          </View>
        </View>
      </Modal>

      {/* PDF Import Preview Modal */}
      <Modal
        visible={pdfModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!confirmingPdf) setPdfModalVisible(false);
        }}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                <Text style={[Typography.title2, { color: colors.text }]}>
                  Review Imported Statement
                </Text>
                {pdfFileName ? (
                  <Text
                    style={[Typography.micro, { color: colors.textMuted, marginTop: 2 }]}
                    numberOfLines={1}>
                    {pdfFileName}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => !confirmingPdf && setPdfModalVisible(false)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {pdfSummary && (
              <View
                style={[
                  styles.pdfSummaryRow,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.micro, { color: colors.textMuted }]}>
                    INCOME
                  </Text>
                  <Text style={[Typography.bodyMedium, { color: colors.success, fontWeight: '700' }]}>
                    +{formatCurrency(pdfSummary.totalIncome)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.micro, { color: colors.textMuted }]}>
                    EXPENSES
                  </Text>
                  <Text style={[Typography.bodyMedium, { color: colors.danger, fontWeight: '700' }]}>
                    -{formatCurrency(pdfSummary.totalExpenses)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[Typography.micro, { color: colors.textMuted }]}>
                    FOUND
                  </Text>
                  <Text style={[Typography.bodyMedium, { color: colors.text, fontWeight: '700' }]}>
                    {extractedTxs.length}
                  </Text>
                </View>
              </View>
            )}

            <ScrollView
              style={styles.pdfList}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: Spacing.sm }}>
              {extractedTxs.length === 0 ? (
                <Text
                  style={[
                    Typography.body,
                    { color: colors.textMuted, textAlign: 'center', paddingVertical: Spacing.xl },
                  ]}>
                  No transactions remaining to import.
                </Text>
              ) : (
                extractedTxs.map((tx, idx) => (
                  <View
                    key={`${tx.date}-${tx.description}-${idx}`}
                    style={[
                      styles.pdfTxRow,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[Typography.bodyMedium, { color: colors.text }]}
                        numberOfLines={1}>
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
                          color: tx.type === 'income' ? colors.success : colors.danger,
                          fontWeight: '700',
                        },
                      ]}>
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, true)}
                    </Text>
                    <Pressable
                      onPress={() => removeExtractedTx(idx)}
                      hitSlop={8}>
                      <Trash2 size={15} color={colors.textMuted} />
                    </Pressable>
                  </View>
                ))
              )}
            </ScrollView>

            <PrimaryButton
              label={`Confirm & Import ${extractedTxs.length} Transaction${extractedTxs.length === 1 ? '' : 's'}`}
              onPress={handleConfirmPdf}
              loading={confirmingPdf}
              disabled={extractedTxs.length === 0}
              icon={<Check size={17} color={Palette.navy950} />}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: Radii.lg,
    padding: 4,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  scroll: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.md,
  },
  skeletonList: {
    gap: Spacing.md,
  },
  skeletonCard: {
    backgroundColor: '#18181B',
    opacity: 0.72,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  txTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 4,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goalBoostRow: {
    flexDirection: 'row',
    gap: 8,
  },
  boostChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    borderWidth: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalInput: {
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pdfSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  pdfList: {
    maxHeight: 320,
  },
  pdfTxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
