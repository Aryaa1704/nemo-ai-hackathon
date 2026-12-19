export type NemoExpression =
  | 'idle'
  | 'happy'
  | 'thinking'
  | 'concerned'
  | 'celebrating';

export interface User {
  id: string;
  name: string;
  email: string;
  ageRange?: string;
  employmentStatus?: string;
  occupation?: string;
  onboardingComplete?: boolean;
  isDemo?: boolean;
  createdAt?: string;
}

export interface FinancialProfile {
  id?: string;
  userId?: string;
  monthlyIncome: number;
  primarySource?: string;
  additionalSources?: string[];
  payFrequency?: 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | string;
  currentSavings: number;
  existingDebt: number;
  monthlyDebtPayment?: number;
  goals?: string[];
  challenges?: string[];
  monthlyExpensesBreakdown?: Record<string, number>;
  onboardingComplete?: boolean;
}

export interface NotificationPreferences {
  budgetAlerts: boolean;
  goalReminders: boolean;
  spendingLimitAlerts: boolean;
  monthlySummary: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
  financialProfile: FinancialProfile | null;
  notificationPref: NotificationPreferences | null;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  date: string;
  isRecurring?: boolean;
  createdAt?: string;
}

export interface Budget {
  id?: string;
  category: string;
  monthlyLimit: number;
  monthYear?: string;
  spent?: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string | null;
  createdAt?: string;
}

export interface ExpenseBreakdownItem {
  category: string;
  amount: number;
  budgetLimit: number;
  color?: string;
}

export interface DashboardInsight {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'success' | 'critical' | string;
}

export interface SubscriptionItem {
  name: string;
  amount: number;
  frequency: string;
}

export interface PaycheckSplit {
  needs: number;
  wants: number;
  savings: number;
}

export interface DashboardData {
  totalIncome: number;
  totalExpenses: number;
  availableBalance: number;
  safeToSpendToday?: number;
  daysRemainingInMonth?: number;
  currentSavings: number;
  existingDebt: number;
  monthlyBudgetTotal: number;
  expenseBreakdown: ExpenseBreakdownItem[];
  recentTransactions: Transaction[];
  savingsGoals: SavingsGoal[];
  insights: DashboardInsight[];
  subscriptions: SubscriptionItem[];
  paycheckSplit: PaycheckSplit;
  isEstimated: boolean;
}

export interface ExtractedTransaction {
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  isRecurring?: boolean;
}

export interface BankStatementResponse {
  fileName: string;
  extractedTransactions: ExtractedTransaction[];
  summary: {
    totalIncome: number;
    totalExpenses: number;
    categories: Record<string, number>;
  };
}

export interface NemoConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessage?:
    | string
    | { content?: string; role?: string; createdAt?: string }
    | null;
}

export interface NemoActionTaken {
  type: string;
  summary: string;
  data?: Record<string, unknown>;
}

export interface NemoMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  expression?: NemoExpression;
  actionTaken?: NemoActionTaken | null;
  createdAt: string;
}

export interface NemoChatResponse {
  conversationId: string;
  reply: string;
  expression: NemoExpression;
  actionTaken?: NemoActionTaken | null;
  updatedDashboard?: boolean;
}

export interface OnboardingVoiceResponse {
  reply: string;
  extractedFields: Record<string, unknown>;
  nextStep: string | number;
  isComplete: boolean;
}
