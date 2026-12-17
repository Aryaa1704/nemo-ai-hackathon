const express = require('express');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const goals = await prisma.savingsGoal.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: 'asc' },
    });
    return res.json({ goals });
  } catch (err) {
    console.error('Get goals error:', err);
    return res.status(500).json({ error: 'Failed to fetch savings goals' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { title, targetAmount, currentAmount, targetDate } = req.body || {};
    if (!title || targetAmount === undefined) {
      return res.status(400).json({ error: 'title and targetAmount are required' });
    }

    const goal = await prisma.savingsGoal.create({
      data: {
        userId: req.userId,
        title: String(title).trim(),
        targetAmount: Math.max(1, Number(targetAmount) || 0),
        currentAmount: Math.max(0, Number(currentAmount) || 0),
        targetDate: targetDate ? new Date(targetDate) : null,
      },
    });

    return res.status(201).json({ goal });
  } catch (err) {
    console.error('Create goal error:', err);
    return res.status(500).json({ error: 'Failed to create savings goal' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const existing = await prisma.savingsGoal.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Savings goal not found' });
    }

    const { title, targetAmount, currentAmount, targetDate } = req.body || {};
    const data = {};
    if (title !== undefined) data.title = String(title).trim();
    if (targetAmount !== undefined) data.targetAmount = Math.max(1, Number(targetAmount) || 0);
    if (currentAmount !== undefined) data.currentAmount = Math.max(0, Number(currentAmount) || 0);
    if (targetDate !== undefined) data.targetDate = targetDate ? new Date(targetDate) : null;

    const goal = await prisma.savingsGoal.update({
      where: { id: existing.id },
      data,
    });

    return res.json({ goal });
  } catch (err) {
    console.error('Update goal error:', err);
    return res.status(500).json({ error: 'Failed to update savings goal' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const existing = await prisma.savingsGoal.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Savings goal not found' });
    }

    await prisma.savingsGoal.delete({ where: { id: existing.id } });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete goal error:', err);
    return res.status(500).json({ error: 'Failed to delete savings goal' });
  }
});

module.exports = router;
