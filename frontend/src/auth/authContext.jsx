import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getUser,
  saveUser,
  saveAccessToken,
  getAccessToken,
  clearAuth,
} from './authStorage.js';
import { api } from '../services/api.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const res = await api.auth.me();
      if (res.success && res.user && ['SUPER_ADMIN', 'ADMIN'].includes(res.user.role)) {
        setUser(res.user);
        saveUser(res.user);
      } else {
        clearAuth();
        setUser(null);
      }
    } catch {
      const stored = getUser();
      if (stored && ['SUPER_ADMIN', 'ADMIN'].includes(stored.role)) {
        setUser(stored);
      } else {
        clearAuth();
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = getUser();
    const storedToken = getAccessToken();
    const isProtectedRoute =
      typeof window !== 'undefined' && /^\/(admin|login|dashboard)/i.test(window.location.pathname);

    if (storedUser && ['SUPER_ADMIN', 'ADMIN'].includes(storedUser.role)) {
      setUser(storedUser);
    }
    if (storedToken) setAccessToken(storedToken);

    // Avoid firing an unnecessary 401 `/auth/me` request on public pages when no session is stored
    if (!storedToken && !storedUser && !isProtectedRoute) {
      setIsLoading(false);
      return;
    }

    refreshUser();
  }, []);

  const login = async (emailOrUser, passwordOrToken) => {
    if (typeof emailOrUser === 'object' && emailOrUser !== null) {
      setUser(emailOrUser);
      saveUser(emailOrUser);
      if (passwordOrToken) {
        setAccessToken(passwordOrToken);
        saveAccessToken(passwordOrToken);
      }
      return;
    }

    const res = await api.auth.login({ email: emailOrUser, password: passwordOrToken });
    if (res.success && res.user) {
      setUser(res.user);
      saveUser(res.user);
      if (res.token) {
        setAccessToken(res.token);
        saveAccessToken(res.token);
      }
    }
    return res;
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } finally {
      clearAuth();
      setUser(null);
      setAccessToken(null);
    }
  };

  const role = user?.role || null;
  const isAuthenticated = Boolean(user && ['SUPER_ADMIN', 'ADMIN'].includes(user.role));
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = isAuthenticated;

  return (
    <AuthContext.Provider
      value={{
        user,
        currentUser: user,
        accessToken,
        isLoading,
        loading: isLoading,
        isAuthenticated,
        role,
        isSuperAdmin,
        isAdmin,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
