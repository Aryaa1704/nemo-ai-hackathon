const prisma = require('../db');

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-120b';
const GROQ_FALLBACK_MODELS = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const VALID_EXPRESSIONS = ['idle', 'happy', 'thinking', 'concerned', 'celebrating'];

const CATEGORY_ALIASES = {
  food: 'Food & Dining',
  dining: 'Food & Dining',
  restaurant: 'Food & Dining',
  coffee: 'Food & Dining',
  lunch: 'Food & Dining',
  dinner: 'Food & Dining',
  breakfast: 'Food & Dining',
  snack: 'Food & Dining',
  groceries: 'Groceries',
  grocery: 'Groceries',
  supermarket: 'Groceries',
  transport: 'Transport',
  uber: 'Transport',
  ola: 'Transport',
  cab: 'Transport',
  fuel: 'Transport',
  petrol: 'Transport',
  metro: 'Transport',
  bus: 'Transport',
  flight: 'Transport',
  travel: 'Transport',
  shopping: 'Shopping',
  clothes: 'Shopping',
  amazon: 'Shopping',
  flipkart: 'Shopping',
  utilities: 'Utilities',
  electricity: 'Utilities',
  water: 'Utilities',
  internet: 'Utilities',
  wifi: 'Utilities',
  phone: 'Utilities',
  recharge: 'Utilities',
  rent: 'Housing & Rent',
  housing: 'Housing & Rent',
  maintenance: 'Housing & Rent',
  entertainment: 'Entertainment',
  movie: 'Entertainment',
  movies: 'Entertainment',
  games: 'Entertainment',
  subscription: 'Subscriptions',
  subscriptions: 'Subscriptions',
  netflix: 'Subscriptions',
  spotify: 'Subscriptions',
  health: 'Health & Fitness',
  medical: 'Health & Fitness',
  pharmacy: 'Health & Fitness',
  gym: 'Health & Fitness',
  doctor: 'Health & Fitness',
  education: 'Education',
  course: 'Education',
  books: 'Education',
  salary: 'Salary & Income',
  income: 'Salary & Income',
  freelance: 'Salary & Income',
  bonus: 'Salary & Income',
};

function normalizeCategory(raw) {
  if (!raw || typeof raw !== 'string') return 'Other';
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  if (CATEGORY_ALIASES[lower]) return CATEGORY_ALIASES[lower];
  for (const [key, val] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(key)) return val;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeExpression(expr) {
  if (typeof expr === 'string' && VALID_EXPRESSIONS.includes(expr.toLowerCase())) {
    return expr.toLowerCase();
  }
  return 'idle';
}

function extractJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        return JSON.parse(trimmed.slice(firstBracket, lastBracket + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchWithTimeout(url, options, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq(messages, { temperature = 0.3, jsonMode = true } = {}) {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) return null;

  const modelsToTry = [GROQ_MODEL, ...GROQ_FALLBACK_MODELS];
  let lastError = null;

  for (const model of modelsToTry) {
    const body = {
      model,
      messages,
      temperature,
      max_tokens: 1500,
    };
    if (jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    try {
      const res = await fetchWithTimeout(GROQ_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Groq API error ${res.status} (${model}): ${errText.slice(0, 200)}`);
      }

      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error(`Groq returned empty content (${model})`);
      return content;
    } catch (err) {
      lastError = err;
      console.warn(`[NemoAI] Groq model ${model} failed:`, err.message);
    }
  }

  throw lastError || new Error('All Groq models failed');
}

async function callGemini(messages, { temperature = 0.3, jsonMode = true } = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const systemParts = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');

  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: 1500,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  if (systemParts) {
    body.systemInstruction = { parts: [{ text: systemParts }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error('Gemini returned empty content');
  return content;
}

let rrIndex = 0;

async function callOpenAICompat(endpoint, apiKey, model, messages, { temperature = 0.3, jsonMode = true } = {}) {
  if (!apiKey) return null;
  const body = {
    model,
    messages,
    temperature,
    max_tokens: 1200,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };
  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Provider error ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Provider returned empty content');
  return content;
}

/**
 * 3-Tier Load-Distributed AI Waterfall Model:
 * Rotates starting provider across configured keys (Groq, Gemini, OpenRouter/OpenAI)
 * to distribute load, and waterfalls to the next provider on any failure/rate-limit.
 */
async function callAIWaterfall(messages, options = { temperature: 0.3, jsonMode: true }) {
  const providers = [];
  if ((process.env.GROQ_API_KEY || '').trim()) {
    providers.push({ name: 'groq', fn: () => callGroq(messages, options) });
  }
  if ((process.env.GEMINI_API_KEY || '').trim()) {
    providers.push({ name: 'gemini', fn: () => callGemini(messages, options) });
  }
  if ((process.env.OPENROUTER_API_KEY || '').trim()) {
    providers.push({
      name: 'openrouter',
      fn: () =>
        callOpenAICompat(
          'https://openrouter.ai/api/v1/chat/completions',
          process.env.OPENROUTER_API_KEY.trim(),
          process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-exp:free',
          messages,
          options
        ),
    });
  }
  if ((process.env.OPENAI_API_KEY || '').trim()) {
    providers.push({
      name: 'openai',
      fn: () =>
        callOpenAICompat(
          'https://api.openai.com/v1/chat/completions',
          process.env.OPENAI_API_KEY.trim(),
          'gpt-4o-mini',
          messages,
          options
        ),
    });
  }

  if (providers.length === 0) return null;

  const start = rrIndex % providers.length;
  rrIndex = (rrIndex + 1) % providers.length;
  const ordered = [...providers.slice(start), ...providers.slice(0, start)];

  for (const p of ordered) {
    try {
      const raw = await p.fn();
      if (raw) {
        if (!options.jsonMode) return { provider: p.name, raw, parsed: null };
        const parsed = extractJsonObject(raw);
        if (parsed) return { provider: p.name, raw, parsed };
      }
    } catch (err) {
      console.warn(`[NemoAI] ${p.name} waterfall fallback:`, err.message);
    }
  }

  return null;
}

function formatMoney(num) {
  const n = Number(num) || 0;
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

async function loadUserFinancialContext(userId) {
  const [user, financialProfile, transactions, budgets, savingsGoals] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        ageRange: true,
        employmentStatus: true,
        occupation: true,
        onboardingComplete: true,
      },
    }),
    prisma.financialProfile.findUnique({ where: { userId } }),
    prisma.transaction.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      take: 60,
    }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.savingsGoal.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
  ]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const currentMonthTx = transactions.filter((t) => new Date(t.date) >= monthStart);
  const activeTx = currentMonthTx.length > 0 ? currentMonthTx : transactions;

  let txIncome = 0;
  let txExpenses = 0;
  const categoryTotals = {};
  const recurringMap = new Map();

  for (const tx of activeTx) {
    if (String(tx.type).toUpperCase() === 'INCOME') {
      txIncome += tx.amount;
    } else {
      txExpenses += tx.amount;
      categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
    }
    if (tx.isRecurring) {
      const key = `${tx.description.toLowerCase()}|${tx.amount}`;
      if (!recurringMap.has(key)) {
        recurringMap.set(key, {
          description: tx.description,
          amount: tx.amount,
          category: tx.category,
          type: tx.type,
          frequency: tx.frequency || 'monthly',
        });
      }
    }
  }

  const profileIncome = financialProfile?.monthlyIncome || 0;
  const totalIncome = txIncome > 0 ? txIncome : profileIncome;
  const totalExpenses = txExpenses;
  const availableBalance = totalIncome - totalExpenses;

  const budgetStatus = budgets.map((b) => {
    const spent = categoryTotals[b.category] || 0;
    return {
      category: b.category,
      monthlyLimit: b.monthlyLimit,
      spent,
      remaining: b.monthlyLimit - spent,
      percentUsed: b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0,
    };
  });

  const goalsStatus = savingsGoals.map((g) => ({
    id: g.id,
    title: g.title,
    targetAmount: g.targetAmount,
    currentAmount: g.currentAmount,
    remaining: Math.max(0, g.targetAmount - g.currentAmount),
    percentComplete: g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0,
    targetDate: g.targetDate ? g.targetDate.toISOString().slice(0, 10) : null,
  }));

  return {
    user,
    financialProfile,
    transactions,
    budgets,
    savingsGoals,
    computed: {
      totalIncome,
      totalExpenses,
      availableBalance,
      currentSavings: financialProfile?.currentSavings || 0,
      existingDebt: financialProfile?.existingDebt || 0,
      monthlyDebtPayment: financialProfile?.monthlyDebtPayment || 0,
      categoryTotals,
      budgetStatus,
      goalsStatus,
      subscriptions: Array.from(recurringMap.values()).filter((r) => String(r.type).toUpperCase() === 'EXPENSE'),
      recentTransactions: transactions.slice(0, 15).map((t) => ({
        date: new Date(t.date).toISOString().slice(0, 10),
        type: t.type,
        amount: t.amount,
        category: t.category,
        description: t.description,
        isRecurring: t.isRecurring,
      })),
    },
  };
}

async function executeAgenticAction(userId, action) {
  if (!action || !action.type) {
    return { actionTaken: null, updatedDashboard: false };
  }

  const type = String(action.type).toUpperCase();
  const payload = action.params || action.data || action;

  try {
    if (type === 'ADD_TRANSACTION') {
      const amount = Number(payload.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { actionTaken: null, updatedDashboard: false };
      }
      const txType = String(payload.type || 'EXPENSE').toUpperCase() === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const category = txType === 'INCOME'
        ? normalizeCategory(payload.category || 'Salary & Income')
        : normalizeCategory(payload.category || payload.description || 'Other');
      const description = String(payload.description || category).trim().slice(0, 120);
      const txDate = payload.date && !Number.isNaN(Date.parse(payload.date)) ? new Date(payload.date) : new Date();

      const tx = await prisma.transaction.create({
        data: {
          userId,
          type: txType.toLowerCase(),
          amount,
          category,
          description,
          date: txDate,
          isRecurring: Boolean(payload.isRecurring),
          source: 'nemo_ai',
        },
      });

      return {
        actionTaken: {
          type: 'ADD_TRANSACTION',
          summary: `Logged ${txType.toLowerCase()} of ${formatMoney(amount)} for ${description} (${category})`,
          data: tx,
        },
        updatedDashboard: true,
      };
    }

    if (type === 'UPDATE_INCOME') {
      const monthlyIncome = Number(payload.monthlyIncome ?? payload.amount);
      if (!Number.isFinite(monthlyIncome) || monthlyIncome < 0) {
        return { actionTaken: null, updatedDashboard: false };
      }

      const profile = await prisma.financialProfile.upsert({
        where: { userId },
        update: {
          monthlyIncome,
          ...(payload.primarySource ? { primarySource: String(payload.primarySource) } : {}),
          isEstimated: false,
        },
        create: {
          userId,
          monthlyIncome,
          primarySource: payload.primarySource ? String(payload.primarySource) : 'Salary',
          isEstimated: false,
        },
      });

      return {
        actionTaken: {
          type: 'UPDATE_INCOME',
          summary: `Updated monthly income to ${formatMoney(monthlyIncome)}`,
          data: profile,
        },
        updatedDashboard: true,
      };
    }

    if (type === 'SET_BUDGET') {
      const monthlyLimit = Number(payload.monthlyLimit ?? payload.amount);
      if (!Number.isFinite(monthlyLimit) || monthlyLimit <= 0) {
        return { actionTaken: null, updatedDashboard: false };
      }
      const category = normalizeCategory(payload.category || 'Other');
      const monthYear = payload.monthYear ? String(payload.monthYear) : 'default';

      const budget = await prisma.budget.upsert({
        where: {
          userId_category_monthYear: { userId, category, monthYear },
        },
        update: { monthlyLimit },
        create: { userId, category, monthlyLimit, monthYear },
      });

      return {
        actionTaken: {
          type: 'SET_BUDGET',
          summary: `Set ${category} monthly budget to ${formatMoney(monthlyLimit)}`,
          data: budget,
        },
        updatedDashboard: true,
      };
    }

    if (type === 'CREATE_GOAL') {
      const targetAmount = Number(payload.targetAmount ?? payload.amount);
      const title = String(payload.title || 'Savings Goal').trim().slice(0, 100);
      if (!Number.isFinite(targetAmount) || targetAmount <= 0 || !title) {
        return { actionTaken: null, updatedDashboard: false };
      }
      const currentAmount = Number(payload.currentAmount) > 0 ? Number(payload.currentAmount) : 0;
      const targetDate = payload.targetDate && !Number.isNaN(Date.parse(payload.targetDate))
        ? new Date(payload.targetDate)
        : null;

      const goal = await prisma.savingsGoal.create({
        data: { userId, title, targetAmount, currentAmount, targetDate },
      });

      return {
        actionTaken: {
          type: 'CREATE_GOAL',
          summary: `Created savings goal "${title}" for ${formatMoney(targetAmount)}`,
          data: goal,
        },
        updatedDashboard: true,
      };
    }

    if (type === 'CONTRIBUTE_GOAL') {
      const amount = Number(payload.amount);
      const searchTitle = String(payload.title || '').trim().toLowerCase();
      if (!Number.isFinite(amount) || amount <= 0) {
        return { actionTaken: null, updatedDashboard: false };
      }

      const goals = await prisma.savingsGoal.findMany({ where: { userId } });
      const match = goals.find((g) => g.title.toLowerCase().includes(searchTitle)) || goals[0];
      if (!match) return { actionTaken: null, updatedDashboard: false };

      const updated = await prisma.savingsGoal.update({
        where: { id: match.id },
        data: { currentAmount: match.currentAmount + amount },
      });

      return {
        actionTaken: {
          type: 'CONTRIBUTE_GOAL',
          summary: `Added ${formatMoney(amount)} to "${updated.title}" (now ${formatMoney(updated.currentAmount)} / ${formatMoney(updated.targetAmount)})`,
          data: updated,
        },
        updatedDashboard: true,
      };
    }

    if (type === 'UPDATE_PROFILE') {
      const updates = {};
      if (Number.isFinite(Number(payload.currentSavings))) updates.currentSavings = Number(payload.currentSavings);
      if (Number.isFinite(Number(payload.existingDebt))) updates.existingDebt = Number(payload.existingDebt);
      if (Number.isFinite(Number(payload.monthlyDebtPayment))) updates.monthlyDebtPayment = Number(payload.monthlyDebtPayment);
      if (Object.keys(updates).length === 0) return { actionTaken: null, updatedDashboard: false };

      const profile = await prisma.financialProfile.upsert({
        where: { userId },
        update: updates,
        create: { userId, ...updates },
      });

      return {
        actionTaken: {
          type: 'UPDATE_PROFILE',
          summary: 'Updated financial profile details',
          data: profile,
        },
        updatedDashboard: true,
      };
    }
  } catch (err) {
    console.error('[NemoAI] Action execution failed:', err.message);
  }

  return { actionTaken: null, updatedDashboard: false };
}

function parseAmountToken(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[₹$,\s]/g, '').toLowerCase();
  const lakhMatch = cleaned.match(/^(\d+(?:\.\d+)?)(?:l|lac|lakh|lakhs)$/);
  if (lakhMatch) return Math.round(parseFloat(lakhMatch[1]) * 100000);
  const kMatch = cleaned.match(/^(\d+(?:\.\d+)?)k$/);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

function detectLocalIntent(message) {
  const text = message.trim();
  const lower = text.toLowerCase();

  // 1. Update monthly income
  const incomeMatch = text.match(/(?:update|set|change)\s+(?:my\s+)?(?:monthly\s+)?income\s+(?:to|at|=)\s*([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i)
    || text.match(/(?:my\s+)?(?:monthly\s+)?(?:income|salary)\s+is\s+([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i);
  if (incomeMatch) {
    const amount = parseAmountToken(incomeMatch[1]);
    if (amount && amount > 0) {
      return { type: 'UPDATE_INCOME', params: { monthlyIncome: amount } };
    }
  }

  // 2. Create savings goal
  const goalMatch = text.match(/(?:create|add|set|make|start)\s+(?:a\s+)?(?:new\s+)?(?:savings?\s+)?goal\s+(?:for\s+)?([a-z0-9\s&-]{2,40}?)\s+(?:of|for|at|target)?\s*([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i)
    || text.match(/(?:save|saving)\s+([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)\s+for\s+([a-z0-9\s&-]{2,40})/i);
  if (goalMatch) {
    const firstIsNum = parseAmountToken(goalMatch[1]);
    if (firstIsNum && firstIsNum > 0) {
      return {
        type: 'CREATE_GOAL',
        params: { title: goalMatch[2].trim(), targetAmount: firstIsNum },
      };
    }
    const secondNum = parseAmountToken(goalMatch[2]);
    if (secondNum && secondNum > 0) {
      return {
        type: 'CREATE_GOAL',
        params: { title: goalMatch[1].trim(), targetAmount: secondNum },
      };
    }
  }

  // 3. Contribute to goal
  const contribMatch = text.match(/(?:add|put|save|contribute)\s+([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)\s+(?:to|towards|into)\s+(?:my\s+)?([a-z0-9\s&-]{2,40}?)(?:\s+goal)?$/i);
  if (contribMatch) {
    const amount = parseAmountToken(contribMatch[1]);
    if (amount && amount > 0) {
      return {
        type: 'CONTRIBUTE_GOAL',
        params: { title: contribMatch[2].trim(), amount },
      };
    }
  }

  // 4. Set budget
  const budgetMatch = text.match(/(?:set|update|create|make)\s+(?:my\s+|a\s+)?([a-z\s&]{2,25}?)\s+budget\s+(?:to|of|at|=)\s*([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i)
    || text.match(/(?:budget)\s+([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)\s+(?:for|on)\s+([a-z\s&]{2,25})/i);
  if (budgetMatch) {
    const firstNum = parseAmountToken(budgetMatch[1]);
    if (firstNum && firstNum > 0) {
      return {
        type: 'SET_BUDGET',
        params: { category: normalizeCategory(budgetMatch[2]), monthlyLimit: firstNum },
      };
    }
    const secondNum = parseAmountToken(budgetMatch[2]);
    if (secondNum && secondNum > 0) {
      return {
        type: 'SET_BUDGET',
        params: { category: normalizeCategory(budgetMatch[1]), monthlyLimit: secondNum },
      };
    }
  }

  // 5. Add transaction (expense or income)
  const txMatch = text.match(/(?:add|log|record|spent|paid|bought|received|earned)\s+(?:an?\s+)?(?:(?:expense|income)\s+(?:of\s+)?)?([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)\s+(?:(?:expense|income)\s+)?(?:for|on|from|at|as)?\s*(.+)/i);
  if (txMatch) {
    const amount = parseAmountToken(txMatch[1]);
    if (amount && amount > 0) {
      const desc = txMatch[2]
        .trim()
        .replace(/^(?:(?:expense|income)\s+)?(?:for|on|from|at|as)\s+/i, '')
        .replace(/[.!?]+$/, '')
        .trim();
      const isIncome = /\b(received|earned|salary|income|bonus|refund|freelance)\b/i.test(lower);
      return {
        type: 'ADD_TRANSACTION',
        params: {
          type: isIncome ? 'INCOME' : 'EXPENSE',
          amount,
          description: desc || (isIncome ? 'Income' : 'Expense'),
          category: isIncome ? 'Salary & Income' : normalizeCategory(desc),
        },
      };
    }
  }

  return null;
}

async function localNemoChat(userId, message, context, voiceMode = false) {
  const lower = message.toLowerCase();
  const { user, computed } = context;
  const firstName = user?.name ? user.name.split(' ')[0] : 'there';

  // Check if user is requesting an agentic action
  const intent = detectLocalIntent(message);
  if (intent) {
    const { actionTaken, updatedDashboard } = await executeAgenticAction(userId, intent);
    if (actionTaken) {
      const expression = intent.type === 'CREATE_GOAL' || intent.type === 'CONTRIBUTE_GOAL' || intent.type === 'UPDATE_INCOME'
        ? 'celebrating'
        : 'happy';
      const reply = voiceMode
        ? `Done! I've ${actionTaken.summary.toLowerCase()}. Your dashboard is updated.`
        : `Done, ${firstName}! I've ${actionTaken.summary.toLowerCase()}. Your dashboard has been updated.`;
      return { reply, expression, actionTaken, updatedDashboard };
    }
  }

  // Answer data-grounded queries
  const topCategories = Object.entries(computed.categoryTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  // Affordability Check handler
  if (/(afford|buy|purchase|worth|short|trip|spend\s+on)/i.test(lower)) {
    const amountMatch = message.match(/(?:₹|\$|rs\.?|inr)?\s*(\d[\d,.]*(?:\s*(?:k|l|lac|lakh|lakhs))?)\b/i);
    const cost = amountMatch ? parseAmountToken(amountMatch[1]) : null;
    if (cost && cost > 0) {
      if (cost <= computed.availableBalance) {
        const remaining = computed.availableBalance - cost;
        return {
          reply: `Yes, ${firstName}! You can afford ${formatMoney(cost)} from your ${formatMoney(computed.availableBalance)} available balance, leaving you with ${formatMoney(remaining)} left this month.`,
          expression: 'happy',
          actionTaken: null,
          updatedDashboard: false,
        };
      }

      const shortfall = cost - Math.max(0, computed.availableBalance);
      let savingsAdvice;
      if (computed.currentSavings >= cost) {
        savingsAdvice = `Your current savings of ${formatMoney(computed.currentSavings)} can cover the full amount if you choose to dip into savings.`;
      } else if (computed.currentSavings >= shortfall) {
        savingsAdvice = `Your current savings of ${formatMoney(computed.currentSavings)} can cover the ${formatMoney(shortfall)} shortfall.`;
      } else if (computed.availableBalance > 0) {
        const months = Math.ceil(shortfall / computed.availableBalance);
        savingsAdvice = `At your current pace (${formatMoney(computed.availableBalance)}/month available), it would take about ${months} month${months === 1 ? '' : 's'} of saving to cover it.`;
      } else if (computed.totalIncome > 0) {
        const suggestedSave = Math.round(computed.totalIncome * 0.2);
        const months = suggestedSave > 0 ? Math.ceil(shortfall / suggestedSave) : null;
        savingsAdvice = months
          ? `Saving 20% of your income (${formatMoney(suggestedSave)}/month), it would take about ${months} month${months === 1 ? '' : 's'} to bridge the gap.`
          : `Trimming monthly expenses will help you save the ${formatMoney(shortfall)} needed.`;
      } else {
        savingsAdvice = `Trimming monthly expenses will help you save the ${formatMoney(shortfall)} needed.`;
      }

      return {
        reply: `You're ${formatMoney(shortfall)} short of your ${formatMoney(cost)} goal/item from this month's ${formatMoney(computed.availableBalance)} available balance. ${savingsAdvice}`,
        expression: 'concerned',
        actionTaken: null,
        updatedDashboard: false,
      };
    }
  }

  if (/\b(hello|hi|hey|good morning|good evening|who are you|help)\b/i.test(lower)) {
    return {
      reply: `Hey ${firstName}! I'm Nemo, your AI financial companion. Your current monthly income is ${formatMoney(computed.totalIncome)}, expenses are ${formatMoney(computed.totalExpenses)}, and available balance is ${formatMoney(computed.availableBalance)}. You can ask about your spending, budgets, or tell me to log a transaction or set a goal!`,
      expression: 'happy',
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  if (/\b(budget|budgets|limit|overspend|over budget)\b/i.test(lower)) {
    if (computed.budgetStatus.length === 0) {
      return {
        reply: `You don't have any budgets set up yet, ${firstName}. Tell me something like "set food budget to ₹10,000" and I'll create one for you!`,
        expression: 'thinking',
        actionTaken: null,
        updatedDashboard: false,
      };
    }
    const over = computed.budgetStatus.filter((b) => b.spent > b.monthlyLimit);
    const summary = computed.budgetStatus
      .slice(0, 4)
      .map((b) => `${b.category}: ${formatMoney(b.spent)}/${formatMoney(b.monthlyLimit)} (${b.percentUsed}%)`)
      .join(', ');
    if (over.length > 0) {
      return {
        reply: `Heads up, ${firstName} — you're over budget in ${over.map((b) => b.category).join(', ')}. Here's your status: ${summary}.`,
        expression: 'concerned',
        actionTaken: null,
        updatedDashboard: false,
      };
    }
    return {
      reply: `You're on track with all ${computed.budgetStatus.length} budgets! ${summary}.`,
      expression: 'happy',
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  if (/\b(goal|goals|saving|savings|save)\b/i.test(lower)) {
    if (computed.goalsStatus.length === 0) {
      return {
        reply: `Your current savings stand at ${formatMoney(computed.currentSavings)}, and you haven't created a specific savings goal yet. Say "create a savings goal for MacBook ₹1,20,000" to get started!`,
        expression: 'thinking',
        actionTaken: null,
        updatedDashboard: false,
      };
    }
    const summary = computed.goalsStatus
      .slice(0, 3)
      .map((g) => `"${g.title}" (${formatMoney(g.currentAmount)} / ${formatMoney(g.targetAmount)}, ${g.percentComplete}%)`)
      .join('; ');
    return {
      reply: `You have ${formatMoney(computed.currentSavings)} in total savings and ${computed.goalsStatus.length} active goal(s): ${summary}.`,
      expression: 'celebrating',
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  if (/\b(subscription|subscriptions|recurring|bills)\b/i.test(lower)) {
    if (computed.subscriptions.length === 0) {
      return {
        reply: `I don't see any recurring subscriptions logged yet, ${firstName}.`,
        expression: 'idle',
        actionTaken: null,
        updatedDashboard: false,
      };
    }
    const totalSub = computed.subscriptions.reduce((s, r) => s + r.amount, 0);
    const list = computed.subscriptions.slice(0, 5).map((s) => `${s.description} (${formatMoney(s.amount)})`).join(', ');
    return {
      reply: `You have ${computed.subscriptions.length} recurring expenses totaling ${formatMoney(totalSub)}/month: ${list}.`,
      expression: 'thinking',
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  if (/\b(spend|spent|spending|expense|expenses|where|category|categories|transaction)\b/i.test(lower)) {
    const topStr = topCategories.length > 0
      ? `Top categories: ${topCategories.map(([c, a]) => `${c} (${formatMoney(a)})`).join(', ')}.`
      : 'No categorized expenses yet.';
    const expr = computed.availableBalance < 0 ? 'concerned' : 'thinking';
    return {
      reply: `Your total expenses are ${formatMoney(computed.totalExpenses)} against ${formatMoney(computed.totalIncome)} income. ${topStr}`,
      expression: expr,
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  if (/\b(debt|loan|owe|emi)\b/i.test(lower)) {
    return {
      reply: computed.existingDebt > 0
        ? `Your recorded debt is ${formatMoney(computed.existingDebt)} with a monthly debt payment of ${formatMoney(computed.monthlyDebtPayment)}.`
        : `Great news — you have no recorded debt in your profile!`,
      expression: computed.existingDebt > 0 ? 'concerned' : 'celebrating',
      actionTaken: null,
      updatedDashboard: false,
    };
  }

  // Default overview / advice
  const expr = computed.availableBalance < 0 ? 'concerned' : 'happy';
  const topStr = topCategories.length > 0
    ? `Your biggest expense is ${topCategories[0][0]} (${formatMoney(topCategories[0][1])}).`
    : '';
  return {
    reply: `Here's your snapshot, ${firstName}: Income is ${formatMoney(computed.totalIncome)}, expenses are ${formatMoney(computed.totalExpenses)}, leaving ${formatMoney(computed.availableBalance)} available. ${topStr} Ask me to log an expense, set a budget, or check your goals anytime!`,
    expression: expr,
    actionTaken: null,
    updatedDashboard: false,
  };
}

/**
 * Main Nemo AI chat handler with strict AI Waterfall (Groq -> Gemini -> Local Smart Engine)
 * and agentic DB tool execution.
 */
async function chat({ userId, message, history = [], voiceMode = false }) {
  const context = await loadUserFinancialContext(userId);
  const { user, computed } = context;

  const systemPrompt = `You are Nemo, a friendly, sharp, empathetic personal finance AI companion.
STRICT RULES:
1. NEVER hallucinate or invent numbers. ONLY cite figures from the USER FINANCIAL CONTEXT below. Format all currency amounts in Indian Rupees (₹ / INR).
2. When asked "Can I afford X?" or about affording/buying an item, compare the item cost against availableBalance and currentSavings, stating the exact ₹ shortfall or remaining buffer.
3. You can execute real database actions when the user asks to log a transaction, update income, set a budget, create a savings goal, contribute to a goal, or update savings/debt.
4. Keep replies ${voiceMode ? 'very concise (1-2 natural spoken sentences, no markdown or bullet points)' : 'concise, clear, and actionable (2-4 sentences)'}.
5. Always respond with valid JSON matching this exact schema:
{
  "reply": "string",
  "expression": "idle" | "happy" | "thinking" | "concerned" | "celebrating",
  "action": null | {
    "type": "ADD_TRANSACTION" | "UPDATE_INCOME" | "SET_BUDGET" | "CREATE_GOAL" | "CONTRIBUTE_GOAL" | "UPDATE_PROFILE",
    "params": { ... }
  }
}

Action params schemas:
- ADD_TRANSACTION: { "type": "EXPENSE"|"INCOME", "amount": number, "category": string, "description": string, "isRecurring": boolean }
- UPDATE_INCOME: { "monthlyIncome": number, "primarySource"?: string }
- SET_BUDGET: { "category": string, "monthlyLimit": number }
- CREATE_GOAL: { "title": string, "targetAmount": number, "currentAmount"?: number }
- CONTRIBUTE_GOAL: { "title": string, "amount": number }
- UPDATE_PROFILE: { "currentSavings"?: number, "existingDebt"?: number, "monthlyDebtPayment"?: number }

USER FINANCIAL CONTEXT:
${JSON.stringify({
  name: user?.name,
  employmentStatus: user?.employmentStatus,
  occupation: user?.occupation,
  monthlyIncome: computed.totalIncome,
  totalExpenses: computed.totalExpenses,
  availableBalance: computed.availableBalance,
  currentSavings: computed.currentSavings,
  existingDebt: computed.existingDebt,
  monthlyDebtPayment: computed.monthlyDebtPayment,
  categorySpending: computed.categoryTotals,
  budgets: computed.budgetStatus,
  savingsGoals: computed.goalsStatus,
  subscriptions: computed.subscriptions,
  recentTransactions: computed.recentTransactions,
})}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: message },
  ];

  const aiResult = await callAIWaterfall(messages, { temperature: 0.3, jsonMode: true });
  if (aiResult?.parsed && typeof aiResult.parsed.reply === 'string') {
    const parsed = aiResult.parsed;
    const { actionTaken, updatedDashboard } = await executeAgenticAction(userId, parsed.action);
    return {
      reply: parsed.reply,
      expression: normalizeExpression(parsed.expression),
      actionTaken,
      updatedDashboard,
    };
  }

  return localNemoChat(userId, message, context, voiceMode);
}

const ONBOARDING_STEPS = ['name', 'employment', 'income', 'expenses', 'savings_debt', 'goals', 'complete'];

function localVoiceOnboarding({ step = 'name', transcript = '', currentData = {} }) {
  const text = String(transcript || '').trim();
  const lower = text.toLowerCase();
  const extractedFields = {};
  let nextStep = step;
  let isComplete = false;
  let reply = '';

  const nums = [...text.matchAll(/([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/gi)]
    .map((m) => parseAmountToken(m[1]))
    .filter((n) => n !== null && n > 0);

  if (step === 'name') {
    const hasDisallowedNameContent =
      /[\d$₹]/.test(text) ||
      /\b(?:savings|debt|income|expenses?|goals?|rent)\b/i.test(text);
    if (!hasDisallowedNameContent) {
      const nameMatch = text.match(/(?:my name is|i am|i'm|call me|this is)\s+([a-z][a-z\s]{1,30})/i);
      const candidate = nameMatch ? nameMatch[1].trim() : text.split(/[,.!?]/)[0].trim();
      if (candidate && candidate.length <= 40) {
        extractedFields.name = candidate.replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
    const ageMatch = text.match(/\b(18-24|25-34|35-44|45-54|55\+)\b/) || text.match(/\b(\d{2})\s*(?:years?\s*old|yo)?\b/i);
    if (ageMatch) {
      const ageNum = parseInt(ageMatch[1], 10);
      if (Number.isFinite(ageNum)) {
        if (ageNum < 25) extractedFields.ageRange = '18-24';
        else if (ageNum < 35) extractedFields.ageRange = '25-34';
        else if (ageNum < 45) extractedFields.ageRange = '35-44';
        else if (ageNum < 55) extractedFields.ageRange = '45-54';
        else extractedFields.ageRange = '55+';
      } else {
        extractedFields.ageRange = ageMatch[1];
      }
    }
    nextStep = 'employment';
    reply = `Nice to meet you${extractedFields.name ? `, ${extractedFields.name}` : ''}! What do you do for work — are you salaried, freelancing, a student, or running a business?`;
  } else if (step === 'employment') {
    if (/\b(freelanc|self-employ|consult|contract)\b/i.test(lower)) extractedFields.employmentStatus = 'self-employed';
    else if (/\b(student|college|university|study)\b/i.test(lower)) extractedFields.employmentStatus = 'student';
    else if (/\b(business|founder|entrepreneur|owner)\b/i.test(lower)) extractedFields.employmentStatus = 'business';
    else if (/\b(retire)\b/i.test(lower)) extractedFields.employmentStatus = 'retired';
    else if (/\b(unemploy|looking|between jobs)\b/i.test(lower)) extractedFields.employmentStatus = 'unemployed';
    else extractedFields.employmentStatus = 'employed';

    const occMatch = text.match(/(?:work as|i'm a|i am a|as a|occupation is)\s+([a-z\s]{2,35})/i);
    if (occMatch) extractedFields.occupation = occMatch[1].trim();
    else if (text.length <= 50) extractedFields.occupation = text;

    nextStep = 'income';
    reply = `Got it! Roughly how much do you bring in per month, and how often do you get paid?`;
  } else if (step === 'income') {
    if (nums.length > 0) extractedFields.monthlyIncome = nums[0];
    if (/\b(bi-?weekly|every two weeks|fortnight)\b/i.test(lower)) extractedFields.payFrequency = 'biweekly';
    else if (/\b(weekly|every week)\b/i.test(lower)) extractedFields.payFrequency = 'weekly';
    else extractedFields.payFrequency = 'monthly';

    if (/\b(freelance|client)\b/i.test(lower)) extractedFields.primarySource = 'Freelance';
    else if (/\b(business)\b/i.test(lower)) extractedFields.primarySource = 'Business';
    else extractedFields.primarySource = 'Salary';

    nextStep = 'expenses';
    reply = `Thanks! What are your main monthly expenses like rent, groceries, or bills?`;
  } else if (step === 'expenses') {
    const breakdown = {};
    const pairs = [
      ['Housing & Rent', /(?:rent|housing|mortgage)\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh))?)/i],
      ['Food & Dining', /(?:food|dining|eating out)\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh))?)/i],
      ['Groceries', /(?:grocer(?:y|ies))\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh))?)/i],
      ['Transport', /(?:transport|commute|fuel|cab|uber)\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh))?)/i],
      ['Utilities', /(?:utilities|bills|electricity|internet)\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh))?)/i],
    ];
    for (const [cat, regex] of pairs) {
      const m = text.match(regex);
      if (m) {
        const val = parseAmountToken(m[1]);
        if (val && val > 0) breakdown[cat] = val;
      }
    }
    if (Object.keys(breakdown).length === 0 && nums.length > 0) {
      breakdown['General Expenses'] = nums[0];
    }
    extractedFields.monthlyExpensesBreakdown = breakdown;
    nextStep = 'savings_debt';
    reply = `Noted! Do you have any current savings or existing debt we should factor in?`;
  } else if (step === 'savings_debt') {
    const savMatch = text.match(/(?:sav(?:e|ed|ings?))\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i);
    const debtMatch = text.match(/(?:debt|loan|owe)\s*(?:is|of|around|:)?\s*([₹$\d.,]+(?:\s*(?:k|lakh|lakhs))?)/i);
    if (savMatch) {
      const v = parseAmountToken(savMatch[1]);
      if (v !== null) extractedFields.currentSavings = v;
    } else if (/\bno\s+savings\b/i.test(lower)) {
      extractedFields.currentSavings = 0;
    } else if (nums.length > 0) {
      extractedFields.currentSavings = nums[0];
    }

    if (debtMatch) {
      const v = parseAmountToken(debtMatch[1]);
      if (v !== null) extractedFields.existingDebt = v;
    } else if (/\b(no debt|debt free|zero debt|none)\b/i.test(lower)) {
      extractedFields.existingDebt = 0;
    }

    nextStep = 'goals';
    reply = `Almost done! What's your top financial goal right now — building an emergency fund, saving for something big, or paying off debt?`;
  } else {
    extractedFields.goals = text ? [text] : ['Build Emergency Fund'];
    nextStep = 'complete';
    isComplete = true;
    const name = currentData?.name ? `, ${currentData.name}` : '';
    reply = `Awesome${name}! Your financial profile is all set. Let's dive into your personalized dashboard!`;
  }

  return {
    reply,
    extractedFields,
    nextStep,
    isComplete,
  };
}

/**
 * Voice Onboarding NLP parser using strict AI Waterfall (Groq -> Gemini -> Local Smart Engine).
 */
async function processVoiceOnboarding({ step = 'name', transcript = '', currentData = {} }) {
  const safeStep = ONBOARDING_STEPS.includes(step) ? step : 'name';

  const systemPrompt = `You are Nemo, guiding a user through voice onboarding for a personal finance app (all currency amounts are in Indian Rupees, ₹ / INR).
Current step: "${safeStep}" (Steps in order: name -> employment -> income -> expenses -> savings_debt -> goals -> complete).
Current collected data: ${JSON.stringify(currentData || {})}

Extract any structured fields from the user's spoken transcript and return ONLY valid JSON:
{
  "reply": "Warm, concise 1-2 sentence spoken response asking the next step's question (or celebrating completion).",
  "extractedFields": {
    // Only include fields clearly mentioned:
    // name, ageRange ("18-24"|"25-34"|"35-44"|"45-54"|"55+"), employmentStatus, occupation,
    // monthlyIncome (number), primarySource, payFrequency ("monthly"|"biweekly"|"weekly"),
    // monthlyExpensesBreakdown (object of category->number), currentSavings (number),
    // existingDebt (number), monthlyDebtPayment (number), goals (array of strings)
  },
  "nextStep": "name" | "employment" | "income" | "expenses" | "savings_debt" | "goals" | "complete",
  "isComplete": boolean
}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Transcript: "${transcript}"` },
  ];

  const aiResult = await callAIWaterfall(messages, { temperature: 0.2, jsonMode: true });
  if (aiResult?.parsed && typeof aiResult.parsed.reply === 'string') {
    const p = aiResult.parsed;
    const next = ONBOARDING_STEPS.includes(p.nextStep) ? p.nextStep : 'complete';
    return {
      reply: p.reply,
      extractedFields: p.extractedFields && typeof p.extractedFields === 'object' ? p.extractedFields : {},
      nextStep: next,
      isComplete: Boolean(p.isComplete) || next === 'complete',
    };
  }

  return localVoiceOnboarding({ step: safeStep, transcript, currentData });
}

const GROQ_TRANSCRIPTION_ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';

/**
 * Transcribe audio buffer to text using Groq Whisper -> Gemini multimodal -> graceful fallback.
 */
async function transcribeAudio(buffer, originalname = 'audio.webm', mimetype = 'audio/webm') {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { text: '', fallback: true, error: 'Empty audio buffer' };
  }

  const cleanMime = (typeof mimetype === 'string' && mimetype.trim())
    ? mimetype.split(';')[0].trim()
    : 'audio/webm';
  const filename = (typeof originalname === 'string' && originalname.trim())
    ? originalname.trim()
    : 'audio.webm';

  let lastError = null;

  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    try {
      const formData = new FormData();
      formData.append('file', new Blob([buffer], { type: cleanMime }), filename);
      formData.append('model', GROQ_WHISPER_MODEL);

      const res = await fetchWithTimeout(
        GROQ_TRANSCRIPTION_ENDPOINT,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
          },
          body: formData,
        },
        25000
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Groq transcription error ${res.status}: ${errText.slice(0, 200)}`);
      }

      const data = await res.json();
      const text = typeof data?.text === 'string' ? data.text.trim() : '';
      return { text };
    } catch (err) {
      lastError = err.message;
      console.warn('[NemoAI] Groq transcription fallback:', err.message);
    }
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: 'Transcribe the spoken audio accurately into plain text. Return only the transcription text with no commentary, timestamps, or formatting. If there is no speech, return an empty string.',
                  },
                  {
                    inlineData: {
                      mimeType: cleanMime,
                      data: buffer.toString('base64'),
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 1000,
            },
          }),
        },
        25000
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Gemini transcription error ${res.status}: ${errText.slice(0, 200)}`);
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof rawText === 'string') {
        return { text: rawText.trim() };
      }
      throw new Error('Gemini returned empty transcription content');
    } catch (err) {
      lastError = err.message;
      console.warn('[NemoAI] Gemini transcription fallback:', err.message);
    }
  }

  return {
    text: '',
    fallback: true,
    error: lastError || 'No speech API key configured',
  };
}

module.exports = {
  chat,
  processVoiceOnboarding,
  transcribeAudio,
  callAIWaterfall,
  extractJsonObject,
  normalizeCategory,
  loadUserFinancialContext,
};
