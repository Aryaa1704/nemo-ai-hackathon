const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { signToken, authMiddleware } = require('../middleware/auth');
const { sanitizeUser, formatProfile, getCurrentMonthYear } = require('../utils/helpers');

const router = express.Router();

async function seedDemoDataForUser(userId) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const monthYear = getCurrentMonthYear();
  const day = (d) => new Date(y, m, Math.min(d, 28), 12, 0, 0, 0);

  await prisma.financialProfile.upsert({
    where: { userId },
    update: {},
    create: {
      userId,
      monthlyIncome: 5800,
      primarySource: 'Software Engineer Salary',
      additionalSources: JSON.stringify(['Freelance Design ($600/mo)']),
      payFrequency: 'biweekly',
      currentSavings: 14250,
      existingDebt: 6400,
      monthlyDebtPayment: 320,
      goals: JSON.stringify(['Build 6-month emergency fund', 'Pay off student loan', 'Save for Japan trip']),
      challenges: JSON.stringify(['Dining out too often', 'Tracking recurring subscriptions']),
      monthlyExpensesBreakdown: JSON.stringify({
        Housing: 1650,
        Food: 620,
        Transportation: 280,
        Utilities: 195,
        Subscriptions: 84,
        Entertainment: 210,
        Shopping: 340,
      }),
      isEstimated: false,
    },
  });

  const existingTxCount = await prisma.transaction.count({ where: { userId } });
  if (existingTxCount === 0) {
    await prisma.transaction.createMany({
      data: [
        {
          userId,
          type: 'income',
          amount: 2600,
          category: 'Salary',
          description: 'Biweekly Payroll Deposit',
          date: day(1),
          isRecurring: true,
          frequency: 'biweekly',
          source: 'seed',
        },
        {
          userId,
          type: 'income',
          amount: 2600,
          category: 'Salary',
          description: 'Biweekly Payroll Deposit',
          date: day(15),
          isRecurring: true,
          frequency: 'biweekly',
          source: 'seed',
        },
        {
          userId,
          type: 'income',
          amount: 600,
          category: 'Freelance',
          description: 'UI Consultation Invoice',
          date: day(10),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 1650,
          category: 'Housing',
          description: 'Monthly Apartment Rent',
          date: day(1),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 145.4,
          category: 'Food',
          description: 'Trader Joe\'s Weekly Groceries',
          date: day(3),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 128.75,
          category: 'Food',
          description: 'Whole Foods Market',
          date: day(11),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 64.5,
          category: 'Dining',
          description: 'Bistro Dinner with Friends',
          date: day(8),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 112.3,
          category: 'Utilities',
          description: 'City Electric & Water',
          date: day(5),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 65.0,
          category: 'Utilities',
          description: 'Fiber Internet',
          date: day(7),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 15.99,
          category: 'Subscriptions',
          description: 'Netflix Standard',
          date: day(4),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 11.99,
          category: 'Subscriptions',
          description: 'Spotify Premium',
          date: day(6),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 20.0,
          category: 'Subscriptions',
          description: 'Cloud Storage & AI Pro',
          date: day(9),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 85.0,
          category: 'Transportation',
          description: 'Metro Pass & Rideshare',
          date: day(6),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 189.99,
          category: 'Shopping',
          description: 'Running Shoes & Gear',
          date: day(12),
          isRecurring: false,
          source: 'seed',
        },
        {
          userId,
          type: 'expense',
          amount: 320.0,
          category: 'Debt',
          description: 'Student Loan Monthly Payment',
          date: day(14),
          isRecurring: true,
          frequency: 'monthly',
          source: 'seed',
        },
      ],
    });
  }

  const existingBudgets = await prisma.budget.count({ where: { userId } });
  if (existingBudgets === 0) {
    const defaultBudgets = [
      { category: 'Housing', monthlyLimit: 1700 },
      { category: 'Food', monthlyLimit: 500 },
      { category: 'Dining', monthlyLimit: 250 },
      { category: 'Transportation', monthlyLimit: 250 },
      { category: 'Utilities', monthlyLimit: 220 },
      { category: 'Subscriptions', monthlyLimit: 75 },
      { category: 'Shopping', monthlyLimit: 300 },
      { category: 'Entertainment', monthlyLimit: 200 },
      { category: 'Debt', monthlyLimit: 350 },
    ];
    for (const b of defaultBudgets) {
      await prisma.budget.upsert({
        where: {
          userId_category_monthYear: {
            userId,
            category: b.category,
            monthYear,
          },
        },
        update: { monthlyLimit: b.monthlyLimit },
        create: {
          userId,
          category: b.category,
          monthlyLimit: b.monthlyLimit,
          monthYear,
        },
      });
    }
  }

  const existingGoals = await prisma.savingsGoal.count({ where: { userId } });
  if (existingGoals === 0) {
    await prisma.savingsGoal.createMany({
      data: [
        {
          userId,
          title: '6-Month Emergency Fund',
          targetAmount: 18000,
          currentAmount: 11250,
          targetDate: new Date(y + 1, 5, 1),
        },
        {
          userId,
          title: 'Japan Autumn Trip',
          targetAmount: 4500,
          currentAmount: 2100,
          targetDate: new Date(y + 1, 9, 15),
        },
        {
          userId,
          title: 'New Laptop Fund',
          targetAmount: 2000,
          currentAmount: 900,
          targetDate: new Date(y, m + 4, 1),
        },
      ],
    });
  }

  await prisma.notificationPref.upsert({
    where: { userId },
    update: {},
    create: {
      userId,
      budgetAlerts: true,
      goalReminders: true,
      spendingLimitAlerts: true,
      monthlySummary: true,
    },
  });

  const existingConvos = await prisma.conversation.count({ where: { userId } });
  if (existingConvos === 0) {
    await prisma.conversation.create({
      data: {
        userId,
        title: 'Welcome to Nemo AI',
        messages: {
          create: [
            {
              role: 'assistant',
              content:
                "Hi Alex! I'm Nemo, your personal finance companion. Your cash flow is looking healthy this month—ask me to log an expense, review your subscriptions, or plan your next savings milestone.",
              expression: 'happy',
            },
          ],
        },
      },
    });
  }
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await prisma.user.create({
      data: {
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        financialProfile: { create: {} },
        notificationPref: { create: {} },
      },
    });

    const token = signToken(user);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register user' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in' });
  }
});

router.post('/demo', async (req, res) => {
  try {
    const demoEmail = 'demo@nemoai.app';
    let user = await prisma.user.findUnique({ where: { email: demoEmail } });

    if (!user) {
      const passwordHash = await bcrypt.hash('demo-nemo-password', 10);
      user = await prisma.user.create({
        data: {
          name: 'Alex Rivera',
          email: demoEmail,
          passwordHash,
          ageRange: '25-34',
          employmentStatus: 'Full-time',
          occupation: 'Product Engineer',
          onboardingComplete: true,
          isDemo: true,
        },
      });
    }

    await seedDemoDataForUser(user.id);

    const token = signToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Demo login error:', err);
    return res.status(500).json({ error: 'Failed to start demo session' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: {
        financialProfile: true,
        notificationPref: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { financialProfile, notificationPref, ...userFields } = user;
    return res.json({
      user: sanitizeUser(userFields),
      financialProfile: formatProfile(financialProfile),
      notificationPref,
    });
  } catch (err) {
    console.error('Get me error:', err);
    return res.status(500).json({ error: 'Failed to fetch user profile' });
  }
});

router.patch('/me', authMiddleware, async (req, res) => {
  try {
    const { name, ageRange, employmentStatus, occupation, onboardingComplete } = req.body || {};
    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (ageRange !== undefined) data.ageRange = ageRange;
    if (employmentStatus !== undefined) data.employmentStatus = employmentStatus;
    if (occupation !== undefined) data.occupation = occupation;
    if (onboardingComplete !== undefined) data.onboardingComplete = Boolean(onboardingComplete);

    const user = await prisma.user.update({
      where: { id: req.userId },
      data,
    });

    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Patch me error:', err);
    return res.status(500).json({ error: 'Failed to update user' });
  }
});

module.exports = router;
