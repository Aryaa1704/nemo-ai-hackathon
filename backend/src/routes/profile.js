const express = require('express');
const multer = require('multer');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { formatProfile, serializeJson, safeJsonParse } = require('../utils/helpers');

const router = express.Router();
router.use(authMiddleware);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype === 'application/pdf' ||
      (file.originalname && file.originalname.toLowerCase().endsWith('.pdf'))
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are supported'));
    }
  },
});

function buildProfileSummary(profile) {
  if (!profile) {
    return {
      monthlyIncome: 0,
      estimatedMonthlyExpenses: 0,
      netMonthlyCashFlow: 0,
      savingsRate: 0,
    };
  }
  const breakdown = safeJsonParse(profile.monthlyExpensesBreakdown, {}) || {};
  const estimatedMonthlyExpenses = Object.values(breakdown).reduce(
    (sum, val) => sum + (Number(val) || 0),
    0
  );
  const monthlyIncome = Number(profile.monthlyIncome) || 0;
  const netMonthlyCashFlow = monthlyIncome - estimatedMonthlyExpenses;
  const savingsRate =
    monthlyIncome > 0 ? Math.round((netMonthlyCashFlow / monthlyIncome) * 100) : 0;

  return {
    monthlyIncome,
    estimatedMonthlyExpenses,
    netMonthlyCashFlow,
    savingsRate,
  };
}

router.get('/', async (req, res) => {
  try {
    let profile = await prisma.financialProfile.findUnique({
      where: { userId: req.userId },
    });

    if (!profile) {
      profile = await prisma.financialProfile.create({
        data: { userId: req.userId },
      });
    }

    return res.json({
      profile: formatProfile(profile),
      summary: buildProfileSummary(profile),
    });
  } catch (err) {
    console.error('Get profile error:', err);
    return res.status(500).json({ error: 'Failed to load financial profile' });
  }
});

router.put('/', async (req, res) => {
  try {
    const {
      monthlyIncome,
      primarySource,
      additionalSources,
      payFrequency,
      currentSavings,
      existingDebt,
      monthlyDebtPayment,
      goals,
      challenges,
      monthlyExpensesBreakdown,
      onboardingComplete,
      isEstimated,
    } = req.body || {};

    const data = {};
    if (monthlyIncome !== undefined) data.monthlyIncome = Number(monthlyIncome) || 0;
    if (primarySource !== undefined) data.primarySource = primarySource;
    if (additionalSources !== undefined) data.additionalSources = serializeJson(additionalSources);
    if (payFrequency !== undefined) data.payFrequency = payFrequency;
    if (currentSavings !== undefined) data.currentSavings = Number(currentSavings) || 0;
    if (existingDebt !== undefined) data.existingDebt = Number(existingDebt) || 0;
    if (monthlyDebtPayment !== undefined) data.monthlyDebtPayment = Number(monthlyDebtPayment) || 0;
    if (goals !== undefined) data.goals = serializeJson(goals);
    if (challenges !== undefined) data.challenges = serializeJson(challenges);
    if (monthlyExpensesBreakdown !== undefined) {
      data.monthlyExpensesBreakdown = serializeJson(monthlyExpensesBreakdown);
    }
    if (isEstimated !== undefined) data.isEstimated = Boolean(isEstimated);

    const profile = await prisma.financialProfile.upsert({
      where: { userId: req.userId },
      update: data,
      create: {
        userId: req.userId,
        ...data,
      },
    });

    if (onboardingComplete !== undefined) {
      await prisma.user.update({
        where: { id: req.userId },
        data: { onboardingComplete: Boolean(onboardingComplete) },
      });
    }

    return res.json({ profile: formatProfile(profile) });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update financial profile' });
  }
});

router.post('/bank-statement', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'PDF file is required under field "file"' });
    }

    let pdfParser;
    try {
      pdfParser = require('../services/pdfParser');
    } catch (e) {
      return res.status(501).json({
        error: 'PDF parser service (src/services/pdfParser.js) is not available yet',
      });
    }

    const parseFn =
      typeof pdfParser === 'function'
        ? pdfParser
        : pdfParser.parseBankStatementPdf ||
          pdfParser.parseBankStatement ||
          pdfParser.parsePdf ||
          pdfParser.default;

    if (typeof parseFn !== 'function') {
      return res.status(500).json({ error: 'PDF parser service has no parse function' });
    }

    const result = await parseFn(req.file.buffer, req.file.originalname);
    const extractedTransactions = result.extractedTransactions || result.transactions || [];

    const totalIncome = extractedTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const totalExpenses = extractedTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const categories = {};
    for (const tx of extractedTransactions) {
      if (tx.type === 'expense') {
        const cat = tx.category || 'Other';
        categories[cat] = (categories[cat] || 0) + (Number(tx.amount) || 0);
      }
    }

    return res.json({
      fileName: req.file.originalname,
      extractedTransactions,
      summary: result.summary || {
        totalIncome: Math.round(totalIncome * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        categories,
      },
    });
  } catch (err) {
    console.error('Bank statement parse error:', err);
    return res.status(500).json({ error: err.message || 'Failed to parse bank statement' });
  }
});

router.post('/bank-statement/confirm', async (req, res) => {
  try {
    const { transactions } = req.body || {};
    if (!Array.isArray(transactions) || transactions.length === 0) {
      return res.status(400).json({ error: 'transactions array is required' });
    }

    const toCreate = transactions.map((tx) => ({
      userId: req.userId,
      type: tx.type === 'income' ? 'income' : 'expense',
      amount: Math.abs(Number(tx.amount) || 0),
      category: tx.category || (tx.type === 'income' ? 'Salary' : 'Other'),
      description: String(tx.description || 'Bank Statement Import').trim(),
      date: tx.date ? new Date(tx.date) : new Date(),
      isRecurring: Boolean(tx.isRecurring),
      frequency: tx.isRecurring ? tx.frequency || 'monthly' : null,
      source: 'pdf',
    }));

    await prisma.transaction.createMany({ data: toCreate });

    const totalImportedIncome = toCreate
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);

    const existingProfile = await prisma.financialProfile.findUnique({
      where: { userId: req.userId },
    });

    const profileUpdate = { isEstimated: false };
    if (
      totalImportedIncome > 0 &&
      (!existingProfile || !existingProfile.monthlyIncome || existingProfile.monthlyIncome === 0)
    ) {
      profileUpdate.monthlyIncome = totalImportedIncome;
    }

    const profile = await prisma.financialProfile.upsert({
      where: { userId: req.userId },
      update: profileUpdate,
      create: {
        userId: req.userId,
        ...profileUpdate,
      },
    });

    return res.status(201).json({
      importedCount: toCreate.length,
      profile: formatProfile(profile),
    });
  } catch (err) {
    console.error('Bank statement confirm error:', err);
    return res.status(500).json({ error: 'Failed to confirm bank statement transactions' });
  }
});

module.exports = router;
