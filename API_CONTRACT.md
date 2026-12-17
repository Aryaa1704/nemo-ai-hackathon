# Nemo AI — Shared API & Data Contract

- **Backend Base URL:** `http://localhost:4000/api` (Mobile uses configurable `EXPO_PUBLIC_API_URL` defaulting to `http://10.0.2.2:4000/api` on Android emulator / `http://localhost:4000/api` on web)
- **Auth:** `Authorization: Bearer <jwt>` (with `/api/auth/demo` for instant 1-tap demo login)

## Endpoints

### Auth (`/api/auth`)
- `POST /api/auth/register` `{ name, email, password }` -> `{ token, user }`
- `POST /api/auth/login` `{ email, password }` -> `{ token, user }`
- `POST /api/auth/demo` `{}` -> `{ token, user }` (creates/logs into a rich seeded demo user or fresh demo user)
- `GET /api/auth/me` -> `{ user, financialProfile, notificationPref }`
- `PATCH /api/auth/me` `{ name?, ageRange?, employmentStatus?, occupation?, onboardingComplete? }` -> `{ user }`

### Onboarding & Financial Profile (`/api/profile`)
- `GET /api/profile` -> `{ profile, summary }`
- `PUT /api/profile` `{ monthlyIncome?, primarySource?, additionalSources?, payFrequency?, currentSavings?, existingDebt?, monthlyDebtPayment?, goals?, challenges?, monthlyExpensesBreakdown?, onboardingComplete? }` -> `{ profile }`
- `POST /api/profile/bank-statement` (multipart `file` PDF) -> `{ fileName, extractedTransactions: [{ date, description, amount, type, category, isRecurring }], summary: { totalIncome, totalExpenses, categories } }`
- `POST /api/profile/bank-statement/confirm` `{ transactions: [...] }` -> saves confirmed transactions to DB & updates profile

### Dashboard & Insights (`/api/dashboard`)
- `GET /api/dashboard` -> `{ totalIncome, totalExpenses, availableBalance, currentSavings, existingDebt, monthlyBudgetTotal, expenseBreakdown: [{ category, amount, budgetLimit, color }], recentTransactions, savingsGoals, insights: [{ id, title, description, severity }], subscriptions: [{ name, amount, frequency }], paycheckSplit: { needs, wants, savings }, isEstimated }`

### Transactions (`/api/transactions`)
- `GET /api/transactions?type=&category=&month=` -> `{ transactions }`
- `POST /api/transactions` `{ type, amount, category, description, date, isRecurring? }` -> `{ transaction }`
- `PATCH /api/transactions/:id` -> `{ transaction }`
- `DELETE /api/transactions/:id` -> `{ ok: true }`

### Budgets & Savings Goals (`/api/budgets`, `/api/goals`)
- `GET /api/budgets` -> `{ budgets }`
- `PUT /api/budgets` `{ category, monthlyLimit, monthYear? }` -> `{ budget }`
- `GET /api/goals` -> `{ goals }`
- `POST /api/goals` `{ title, targetAmount, currentAmount?, targetDate? }` -> `{ goal }`
- `PATCH /api/goals/:id` -> `{ goal }`
- `DELETE /api/goals/:id` -> `{ ok: true }`

### Nemo AI Companion (`/api/nemo`)
- `GET /api/nemo/conversations` -> `{ conversations }`
- `POST /api/nemo/conversations` `{ title? }` -> `{ conversation }`
- `GET /api/nemo/conversations/:id` -> `{ conversation, messages }`
- `DELETE /api/nemo/conversations/:id` -> `{ ok: true }`
- `POST /api/nemo/chat` `{ conversationId?, message, voiceMode? }` -> `{ conversationId, reply, expression: "idle"|"happy"|"thinking"|"concerned"|"celebrating", actionTaken?: { type, summary, data }, updatedDashboard?: boolean }`
- `POST /api/nemo/onboarding-voice` `{ step, transcript, currentData }` -> `{ reply, extractedFields, nextStep, isComplete }`

### Notifications (`/api/notifications`)
- `GET /api/notifications/preferences` -> `{ preferences }`
- `PUT /api/notifications/preferences` `{ budgetAlerts?, goalReminders?, spendingLimitAlerts?, monthlySummary? }` -> `{ preferences }`
