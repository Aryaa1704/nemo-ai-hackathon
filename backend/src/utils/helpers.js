const CATEGORY_COLORS = {
  Housing: '#4F46E5',
  Rent: '#4F46E5',
  Food: '#10B981',
  Groceries: '#10B981',
  Dining: '#F59E0B',
  Transportation: '#3B82F6',
  Transport: '#3B82F6',
  Utilities: '#8B5CF6',
  Subscriptions: '#EC4899',
  Entertainment: '#F97316',
  Shopping: '#06B6D4',
  Healthcare: '#EF4444',
  Health: '#EF4444',
  Debt: '#DC2626',
  Savings: '#14B8A6',
  Income: '#22C55E',
  Salary: '#22C55E',
  Freelance: '#16A34A',
  Other: '#6B7280',
};

function getCategoryColor(category) {
  if (!category) return CATEGORY_COLORS.Other;
  const exact = CATEGORY_COLORS[category];
  if (exact) return exact;
  const foundKey = Object.keys(CATEGORY_COLORS).find(
    (k) => k.toLowerCase() === String(category).toLowerCase()
  );
  return foundKey ? CATEGORY_COLORS[foundKey] : CATEGORY_COLORS.Other;
}

function safeJsonParse(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function serializeJson(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function formatProfile(profile) {
  if (!profile) return null;
  return {
    ...profile,
    additionalSources: safeJsonParse(profile.additionalSources, []),
    goals: safeJsonParse(profile.goals, []),
    challenges: safeJsonParse(profile.challenges, []),
    monthlyExpensesBreakdown: safeJsonParse(profile.monthlyExpensesBreakdown, {}),
  };
}

function getCurrentMonthYear() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getMonthDateRange(monthStr) {
  const target = monthStr && /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : getCurrentMonthYear();
  const [year, month] = target.split('-').map(Number);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 1, 0, 0, 0, 0);
  return { start, end, monthYear: target };
}

module.exports = {
  CATEGORY_COLORS,
  getCategoryColor,
  safeJsonParse,
  serializeJson,
  sanitizeUser,
  formatProfile,
  getCurrentMonthYear,
  getMonthDateRange,
};
