import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type {
  AuthResponse,
  BankStatementResponse,
  Budget,
  DashboardData,
  ExtractedTransaction,
  FinancialProfile,
  MeResponse,
  NemoChatResponse,
  NemoConversation,
  NemoMessage,
  NotificationPreferences,
  OnboardingVoiceResponse,
  SavingsGoal,
  Transaction,
  User,
} from '../types/api';

const TOKEN_KEY = '@nemo_auth_token';

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.replace(/\/+$/, '');
  }
  return 'https://nemoai-nu.vercel.app/api';
}

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let cachedToken: string | null = null;

export async function getStoredToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  cachedToken = token;
  return token;
}

export async function setStoredToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  skipAuth = false
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = await getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error
        ? `Network error: ${err.message}`
        : 'Unable to reach Nemo AI server',
      0
    );
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof parsed === 'object' &&
      parsed !== null &&
      'error' in parsed &&
      typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : typeof parsed === 'object' &&
            parsed !== null &&
            'message' in parsed &&
            typeof (parsed as { message: unknown }).message === 'string'
          ? (parsed as { message: string }).message
          : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, parsed);
  }

  return parsed as T;
}

export const api = {
  // Auth
  register(payload: { name: string; email: string; password: string }) {
    return request<AuthResponse>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    );
  },

  login(payload: { email: string; password: string }) {
    return request<AuthResponse>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    );
  },

  demoLogin() {
    return request<AuthResponse>(
      '/auth/demo',
      { method: 'POST', body: JSON.stringify({}) },
      true
    );
  },

  getMe() {
    return request<MeResponse>('/auth/me');
  },

  updateMe(payload: {
    name?: string;
    ageRange?: string;
    employmentStatus?: string;
    occupation?: string;
    onboardingComplete?: boolean;
  }) {
    return request<{ user: User }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Onboarding & Financial Profile
  getProfile() {
    return request<{ profile: FinancialProfile; summary?: unknown }>('/profile');
  },

  updateProfile(payload: Partial<FinancialProfile>) {
    return request<{ profile: FinancialProfile }>('/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async uploadBankStatement(file: {
    uri: string;
    name: string;
    mimeType?: string;
    file?: File;
  }): Promise<BankStatementResponse> {
    const formData = new FormData();
    if (Platform.OS === 'web' && file.file) {
      formData.append('file', file.file, file.name);
    } else if (Platform.OS === 'web') {
      const resp = await fetch(file.uri);
      const blob = await resp.blob();
      formData.append('file', blob, file.name);
    } else {
      formData.append('file', {
        uri: file.uri,
        name: file.name || 'statement.pdf',
        type: file.mimeType || 'application/pdf',
      } as unknown as Blob);
    }

    return request<BankStatementResponse>('/profile/bank-statement', {
      method: 'POST',
      body: formData,
    });
  },

  confirmBankStatement(transactions: ExtractedTransaction[]) {
    return request<{ ok?: boolean; savedCount?: number; profile?: FinancialProfile }>(
      '/profile/bank-statement/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ transactions }),
      }
    );
  },

  // Dashboard
  getDashboard() {
    return request<DashboardData>('/dashboard');
  },

  // Transactions
  getTransactions(params?: { type?: string; category?: string; month?: string }) {
    const query = new URLSearchParams();
    if (params?.type) query.set('type', params.type);
    if (params?.category) query.set('category', params.category);
    if (params?.month) query.set('month', params.month);
    const qs = query.toString();
    return request<{ transactions: Transaction[] }>(
      `/transactions${qs ? `?${qs}` : ''}`
    );
  },

  createTransaction(payload: {
    type: 'income' | 'expense';
    amount: number;
    category: string;
    description: string;
    date: string;
    isRecurring?: boolean;
  }) {
    return request<{ transaction: Transaction }>('/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTransaction(id: string, payload: Partial<Transaction>) {
    return request<{ transaction: Transaction }>(`/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTransaction(id: string) {
    return request<{ ok: boolean }>(`/transactions/${id}`, {
      method: 'DELETE',
    });
  },

  // Budgets & Goals
  getBudgets() {
    return request<{ budgets: Budget[] }>('/budgets');
  },

  upsertBudget(payload: { category: string; monthlyLimit: number; monthYear?: string }) {
    return request<{ budget: Budget }>('/budgets', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getGoals() {
    return request<{ goals: SavingsGoal[] }>('/goals');
  },

  createGoal(payload: {
    title: string;
    targetAmount: number;
    currentAmount?: number;
    targetDate?: string;
  }) {
    return request<{ goal: SavingsGoal }>('/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateGoal(id: string, payload: Partial<SavingsGoal>) {
    return request<{ goal: SavingsGoal }>(`/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteGoal(id: string) {
    return request<{ ok: boolean }>(`/goals/${id}`, {
      method: 'DELETE',
    });
  },

  // Nemo AI Companion
  getConversations() {
    return request<{ conversations: NemoConversation[] }>('/nemo/conversations');
  },

  createConversation(title?: string) {
    return request<{ conversation: NemoConversation }>('/nemo/conversations', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  getConversation(id: string) {
    return request<{ conversation: NemoConversation; messages: NemoMessage[] }>(
      `/nemo/conversations/${id}`
    );
  },

  deleteConversation(id: string) {
    return request<{ ok: boolean }>(`/nemo/conversations/${id}`, {
      method: 'DELETE',
    });
  },

  chatWithNemo(payload: {
    conversationId?: string;
    message: string;
    voiceMode?: boolean;
  }) {
    return request<NemoChatResponse>('/nemo/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  onboardingVoice(payload: {
    step: string | number;
    transcript: string;
    currentData: Record<string, unknown>;
  }) {
    return request<OnboardingVoiceResponse>('/nemo/onboarding-voice', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async transcribeAudio(
    uri: string,
    mimeType = 'audio/m4a'
  ): Promise<{ transcript?: string; text?: string }> {
    const formData = new FormData();
    const ext = mimeType.includes('webm')
      ? 'webm'
      : mimeType.includes('wav')
        ? 'wav'
        : mimeType.includes('mp3') || mimeType.includes('mpeg')
          ? 'mp3'
          : 'm4a';
    const filename = `recording.${ext}`;

    if (Platform.OS === 'web') {
      const resp = await fetch(uri);
      const blob = await resp.blob();
      formData.append('audio', blob, filename);
    } else {
      formData.append('audio', {
        uri,
        name: filename,
        type: mimeType,
      } as unknown as Blob);
    }

    return request<{ transcript?: string; text?: string }>('/nemo/transcribe', {
      method: 'POST',
      body: formData,
    });
  },

  // Notifications
  getNotificationPreferences() {
    return request<{ preferences: NotificationPreferences }>(
      '/notifications/preferences'
    );
  },

  updateNotificationPreferences(payload: Partial<NotificationPreferences>) {
    return request<{ preferences: NotificationPreferences }>(
      '/notifications/preferences',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },
};
