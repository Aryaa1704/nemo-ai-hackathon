const express = require('express');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { getCurrentMonthYear, getCategoryColor } = require('../utils/helpers');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const monthYear = req.query.month ? String(req.query.month) : getCurrentMonthYear();
    const budgets = await prisma.budget.findMany({
      where: {
        userId: req.userId,
        monthYear: { in: [monthYear, 'default'] },
      },
      orderBy: { category: 'asc' },
    });

    const formatted = budgets.map((b) => ({
      ...b,
      color: getCategoryColor(b.category),
    }));

    return res.json({ budgets: formatted });
  } catch (err) {
    console.error('Get budgets error:', err);
    return res.status(500).json({ error: 'Failed to fetch budgets' });
  }
});

router.put('/', async (req, res) => {
  try {
    const { category, monthlyLimit, monthYear } = req.body || {};
    if (!category || monthlyLimit === undefined) {
      return res.status(400).json({ error: 'category and monthlyLimit are required' });
    }

    const parsedLimit = Math.max(0, Number(monthlyLimit) || 0);
    const targetMonth = monthYear ? String(monthYear) : getCurrentMonthYear();
    const cleanCategory = String(category).trim();

    const budget = await prisma.budget.upsert({
      where: {
        userId_category_monthYear: {
          userId: req.userId,
          category: cleanCategory,
          monthYear: targetMonth,
        },
      },
      update: { monthlyLimit: parsedLimit },
      create: {
        userId: req.userId,
        category: cleanCategory,
        monthlyLimit: parsedLimit,
        monthYear: targetMonth,
      },
    });

    return res.json({
      budget: {
        ...budget,
        color: getCategoryColor(budget.category),
      },
    });
  } catch (err) {
    console.error('Upsert budget error:', err);
    return res.status(500).json({ error: 'Failed to save budget' });
  }
});

module.exports = router;
