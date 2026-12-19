const express = require('express');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const {
  getCategoryColor,
  safeJsonParse,
  getMonthDateRange,
} = require('../utils/helpers');

const router = express.Router();
router.use(authMiddleware);

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const formatMoney = (n) =>
  '₹' +
  round2(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function generateInsights({
  totalIncome,
  totalExpenses,
  expenseBreakdown,
  subscriptions,
  savingsGoals,
  existingDebt,
  currentSavings,
}) {
  const insights = [];

  const overBudget = expenseBreakdown.filter(
    (item) => item.budgetLimit > 0 && item.amount > item.budgetLimit
  );
  if (overBudget.length > 0) {
    const top = overBudget.sort((a, b) => b.amount - b.budgetLimit - (a.amount - a.budgetLimit))[0];
    const diff = round2(top.amount - top.budgetLimit);
    insights.push({
      id: `over-budget-${top.category.toLowerCase()}`,
      title: `${top.category} is ${formatMoney(diff)} over budget`,
      description: `You've spent ${formatMoney(top.amount)} vs. your ${formatMoney(top.budgetLimit)} ${top.category} limit this month.`,
      severity: 'warning',
    });
  }

  if (totalIncome > 0) {
    const net = totalIncome - totalExpenses;
    const rate = Math.round((net / totalIncome) * 100);
    if (rate >= 20) {
      insights.push({
        id: 'healthy-savings-rate',
        title: `Strong ${rate}% savings rate`,
        description: `You're keeping ${formatMoney(net)} of your monthly income after expenses.`,
        severity: 'positive',
      });
    } else if (rate < 10 && totalExpenses > 0) {
      insights.push({
        id: 'tight-cashflow',
        title: 'Cash flow is tight this month',
        description: `Expenses are ${100 - Math.max(rate, 0)}% of your income. Trimming discretionary categories can free up savings.`,
        severity: 'warning',
      });
    }
  }

  const subTotal = subscriptions.reduce((s, sub) => s + (Number(sub.amount) || 0), 0);
  if (subscriptions.length >= 3 || subTotal >= 40) {
    insights.push({
      id: 'recurring-subscriptions',
      title: `${subscriptions.length} active recurring bills`,
      description: `Your tracked subscriptions and recurring bills total ${formatMoney(subTotal)}/month.`,
      severity: 'info',
    });
  }

  if (savingsGoals.length > 0) {
    const closest = [...savingsGoals].sort((a, b) => {
      const pctA = a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
      const pctB = b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
      return pctB - pctA;
    })[0];
    if (closest && closest.targetAmount > 0) {
      const pct = Math.min(100, Math.round((closest.currentAmount / closest.targetAmount) * 100));
      insights.push({
        id: `goal-progress-${closest.id}`,
        title: `${closest.title}: ${pct}% funded`,
        description: `${formatMoney(closest.currentAmount)} saved toward your ${formatMoney(closest.targetAmount)} target.`,
        severity: pct >= 75 ? 'positive' : 'info',
      });
    }
  }

  if (existingDebt > 0 && currentSavings > existingDebt * 1.5) {
    insights.push({
      id: 'debt-opportunity',
      title: 'Debt payoff opportunity',
      description: `With ${formatMoney(currentSavings)} in savings, an extra payment toward your ${formatMoney(existingDebt)} debt could save on interest.`,
      severity: 'info',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'getting-started',
      title: 'Add transactions or upload a statement',
      description: 'Log your recent spending or import a PDF bank statement for personalized Nemo insights.',
      severity: 'info',
    });
  }

  return insights.slice(0, 4);
}

router.get('/', async (req, res) => {
  try {
    const { start, end, monthYear } = getMonthDateRange(req.query.month);

    const [profile, monthTransactions, recentTransactions, budgets, savingsGoals] =
      await Promise.all([
        prisma.financialProfile.findUnique({ where: { userId: req.userId } }),
        prisma.transaction.findMany({
          where: {
            userId: req.userId,
            date: { gte: start, lt: end },
          },
          orderBy: { date: 'desc' },
        }),
        prisma.transaction.findMany({
          where: { userId: req.userId },
          orderBy: { date: 'desc' },
          take: 10,
        }),
        prisma.budget.findMany({
          where: {
            userId: req.userId,
            monthYear: { in: [monthYear, 'default'] },
          },
        }),
        prisma.savingsGoal.findMany({
          where: { userId: req.userId },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

    const txIncome = monthTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);

    const txExpenses = monthTransactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const estimatedBreakdown = safeJsonParse(profile?.monthlyExpensesBreakdown, {}) || {};
    const estimatedExpenseTotal = Object.values(estimatedBreakdown).reduce(
      (s, v) => s + (Number(v) || 0),
      0
    );

    const hasExpenseTx = monthTransactions.some((t) => t.type === 'expense');
    const hasIncomeTx = monthTransactions.some((t) => t.type === 'income');

    const totalIncome = round2(hasIncomeTx ? txIncome : profile?.monthlyIncome || 0);
    const totalExpenses = round2(hasExpenseTx ? txExpenses : estimatedExpenseTotal);
    const availableBalance = round2(totalIncome - totalExpenses);
    const now = new Date();
    const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysRemainingInMonth = Math.max(1, totalDaysInMonth - now.getDate() + 1);
    const safeToSpendToday = Math.max(0, round2(availableBalance / daysRemainingInMonth));
    const isEstimated =
      !hasExpenseTx && !hasIncomeTx ? Boolean(profile?.isEstimated ?? true) : false;

    const budgetMap = {};
    for (const b of budgets) {
      if (!budgetMap[b.category] || b.monthYear === monthYear) {
        budgetMap[b.category] = b.monthlyLimit;
      }
    }

    const categoryTotals = {};
    if (hasExpenseTx) {
      for (const tx of monthTransactions) {
        if (tx.type === 'expense') {
          categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
        }
      }
    } else {
      for (const [cat, amt] of Object.entries(estimatedBreakdown)) {
        categoryTotals[cat] = Number(amt) || 0;
      }
    }

    const allCategories = Array.from(
      new Set([...Object.keys(categoryTotals), ...Object.keys(budgetMap)])
    );

    const expenseBreakdown = allCategories
      .map((category) => ({
        category,
        amount: round2(categoryTotals[category] || 0),
        budgetLimit: round2(budgetMap[category] || 0),
        color: getCategoryColor(category),
      }))
      .sort((a, b) => b.amount - a.amount);

    const monthlyBudgetTotal = round2(
      Object.values(budgetMap).reduce((s, v) => s + (Number(v) || 0), 0)
    );

    const recurringTx = monthTransactions.filter(
      (t) =>
        t.type === 'expense' &&
        (t.isRecurring || String(t.category).toLowerCase() === 'subscriptions')
    );

    const subscriptions = recurringTx.map((t) => ({
      id: t.id,
      name: t.description,
      amount: round2(t.amount),
      frequency: t.frequency || 'monthly',
      category: t.category,
    }));

    const paycheckSplit = {
      needs: round2(totalIncome * 0.5),
      wants: round2(totalIncome * 0.3),
      savings: round2(totalIncome * 0.2),
    };

    const currentSavings = round2(profile?.currentSavings || 0);
    const existingDebt = round2(profile?.existingDebt || 0);

    const insights = generateInsights({
      totalIncome,
      totalExpenses,
      expenseBreakdown,
      subscriptions,
      savingsGoals,
      existingDebt,
      currentSavings,
    });

    return res.json({
      totalIncome,
      totalExpenses,
      availableBalance,
      safeToSpendToday,
      daysRemainingInMonth,
      currentSavings,
      existingDebt,
      monthlyBudgetTotal,
      expenseBreakdown,
      recentTransactions,
      savingsGoals,
      insights,
      subscriptions,
      paycheckSplit,
      isEstimated,
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    return res.status(500).json({ error: 'Failed to load dashboard data' });
  }
});

module.exports = router;
