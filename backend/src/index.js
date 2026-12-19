require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const dashboardRoutes = require('./routes/dashboard');
const transactionRoutes = require('./routes/transactions');
const budgetRoutes = require('./routes/budgets');
const goalRoutes = require('./routes/goals');
const notificationRoutes = require('./routes/notifications');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'nemo-ai-backend', status: 'running', health: '/api/health' });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'nemo-ai-backend',
    aiConfigured: {
      groq: Boolean((process.env.GROQ_API_KEY || '').trim()),
      gemini: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      openrouter: Boolean((process.env.OPENROUTER_API_KEY || '').trim()),
      openai: Boolean((process.env.OPENAI_API_KEY || '').trim()),
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/notifications', notificationRoutes);

try {
  const nemoRoutes = require('./routes/nemo');
  app.use('/api/nemo', nemoRoutes);
} catch (err) {
  if (err.code === 'MODULE_NOT_FOUND') {
    console.warn('src/routes/nemo.js not found yet; /api/nemo returning 501 until created.');
    app.use('/api/nemo', (req, res) => {
      res.status(501).json({ error: 'Nemo AI routes not initialized yet' });
    });
  } else {
    throw err;
  }
}

app.use((err, req, res, next) => {
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    console.error('Unhandled error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  }
  return next();
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Nemo AI backend listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
