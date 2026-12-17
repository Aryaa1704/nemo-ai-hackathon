import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { api, getStoredToken, setStoredToken } from '../services/api';
import type { FinancialProfile, NotificationPreferences, User } from '../types/api';

interface AuthContextValue {
  user: User | null;
  financialProfile: FinancialProfile | null;
  notificationPref: NotificationPreferences | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  dashboardVersion: number;
  bumpDashboard: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  loginDemo: () => Promise<User>;
  refreshMe: () => Promise<void>;
  setUserState: (user: User | null) => void;
  setFinancialProfileState: (profile: FinancialProfile | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  financialProfile: null,
  notificationPref: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,
  dashboardVersion: 0,
  bumpDashboard: () => {},
  login: async () => {
    throw new Error('AuthProvider not mounted');
  },
  register: async () => {
    throw new Error('AuthProvider not mounted');
  },
  loginDemo: async () => {
    throw new Error('AuthProvider not mounted');
  },
  refreshMe: async () => {},
  setUserState: () => {},
  setFinancialProfileState: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [financialProfile, setFinancialProfile] = useState<FinancialProfile | null>(null);
  const [notificationPref, setNotificationPref] = useState<NotificationPreferences | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardVersion, setDashboardVersion] = useState(0);

  const bumpDashboard = useCallback(() => {
    setDashboardVersion((v) => v + 1);
  }, []);

  const refreshMe = useCallback(async () => {
    const data = await api.getMe();
    setUser(data.user);
    setFinancialProfile(data.financialProfile);
    setNotificationPref(data.notificationPref);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const stored = await getStoredToken();
        if (stored) {
          if (mounted) setToken(stored);
          const data = await api.getMe();
          if (mounted) {
            setUser(data.user);
            setFinancialProfile(data.financialProfile);
            setNotificationPref(data.notificationPref);
          }
        }
      } catch {
        await setStoredToken(null);
        if (mounted) {
          setToken(null);
          setUser(null);
          setFinancialProfile(null);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAuthSuccess = useCallback(
    async (authToken: string, authUser: User) => {
      await setStoredToken(authToken);
      setToken(authToken);
      setUser(authUser);
      try {
        await refreshMe();
      } catch {
        // Basic user is already set from auth response
      }
      return authUser;
    },
    [refreshMe]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      return handleAuthSuccess(res.token, res.user);
    },
    [handleAuthSuccess]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.register({ name, email, password });
      return handleAuthSuccess(res.token, res.user);
    },
    [handleAuthSuccess]
  );

  const loginDemo = useCallback(async () => {
    const res = await api.demoLogin();
    return handleAuthSuccess(res.token, res.user);
  }, [handleAuthSuccess]);

  const logout = useCallback(async () => {
    await setStoredToken(null);
    setToken(null);
    setUser(null);
    setFinancialProfile(null);
    setNotificationPref(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        financialProfile,
        notificationPref,
        token,
        isLoading,
        isAuthenticated: Boolean(token && user),
        dashboardVersion,
        bumpDashboard,
        login,
        register,
        loginDemo,
        refreshMe,
        setUserState: setUser,
        setFinancialProfileState: setFinancialProfile,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
