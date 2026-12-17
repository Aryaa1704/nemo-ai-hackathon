const express = require('express');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { getMonthDateRange } = require('../utils/helpers');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { type, category, month } = req.query;
    const where = { userId: req.userId };

    if (type && (type === 'income' || type === 'expense')) {
      where.type = type;
    }
    if (category) {
      where.category = String(category);
    }
    if (month && /^\d{4}-\d{2}$/.test(String(month))) {
      const { start, end } = getMonthDateRange(String(month));
      where.date = { gte: start, lt: end };
    }

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { date: 'desc' },
    });

    return res.json({ transactions });
  } catch (err) {
    console.error('List transactions error:', err);
    return res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { type, amount, category, description, date, isRecurring, frequency } = req.body || {};
    if (!type || amount === undefined || !category || !description) {
      return res.status(400).json({
        error: 'type, amount, category, and description are required',
      });
    }

    const normalizedType = type === 'income' ? 'income' : 'expense';
    const parsedAmount = Math.abs(Number(amount));
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const transaction = await prisma.transaction.create({
      data: {
        userId: req.userId,
        type: normalizedType,
        amount: parsedAmount,
        category: String(category).trim(),
        description: String(description).trim(),
        date: date ? new Date(date) : new Date(),
        isRecurring: Boolean(isRecurring),
        frequency: isRecurring ? frequency || 'monthly' : null,
        source: 'manual',
      },
    });

    return res.status(201).json({ transaction });
  } catch (err) {
    console.error('Create transaction error:', err);
    return res.status(500).json({ error: 'Failed to create transaction' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const existing = await prisma.transaction.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    const { type, amount, category, description, date, isRecurring, frequency } = req.body || {};
    const data = {};
    if (type !== undefined) data.type = type === 'income' ? 'income' : 'expense';
    if (amount !== undefined) data.amount = Math.abs(Number(amount));
    if (category !== undefined) data.category = String(category).trim();
    if (description !== undefined) data.description = String(description).trim();
    if (date !== undefined) data.date = new Date(date);
    if (isRecurring !== undefined) data.isRecurring = Boolean(isRecurring);
    if (frequency !== undefined) data.frequency = frequency;

    const transaction = await prisma.transaction.update({
      where: { id: existing.id },
      data,
    });

    return res.json({ transaction });
  } catch (err) {
    console.error('Update transaction error:', err);
    return res.status(500).json({ error: 'Failed to update transaction' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const existing = await prisma.transaction.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    await prisma.transaction.delete({ where: { id: existing.id } });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete transaction error:', err);
    return res.status(500).json({ error: 'Failed to delete transaction' });
  }
});

module.exports = router;
