const express = require('express');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/preferences', async (req, res) => {
  try {
    let preferences = await prisma.notificationPref.findUnique({
      where: { userId: req.userId },
    });

    if (!preferences) {
      preferences = await prisma.notificationPref.create({
        data: { userId: req.userId },
      });
    }

    return res.json({ preferences });
  } catch (err) {
    console.error('Get notification preferences error:', err);
    return res.status(500).json({ error: 'Failed to fetch notification preferences' });
  }
});

router.put('/preferences', async (req, res) => {
  try {
    const { budgetAlerts, goalReminders, spendingLimitAlerts, monthlySummary } = req.body || {};
    const data = {};
    if (budgetAlerts !== undefined) data.budgetAlerts = Boolean(budgetAlerts);
    if (goalReminders !== undefined) data.goalReminders = Boolean(goalReminders);
    if (spendingLimitAlerts !== undefined) {
      data.spendingLimitAlerts = Boolean(spendingLimitAlerts);
    }
    if (monthlySummary !== undefined) data.monthlySummary = Boolean(monthlySummary);

    const preferences = await prisma.notificationPref.upsert({
      where: { userId: req.userId },
      update: data,
      create: {
        userId: req.userId,
        ...data,
      },
    });

    return res.json({ preferences });
  } catch (err) {
    console.error('Update notification preferences error:', err);
    return res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

module.exports = router;
