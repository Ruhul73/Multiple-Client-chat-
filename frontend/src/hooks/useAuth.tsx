import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getStoredToken, setStoredToken } from "../services/apiClient";
import {
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateProfile,
} from "../services/authApi";
import type { User } from "../types/api";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (displayName: string) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
    };
    window.addEventListener("chathub:unauthorized", onUnauthorized);
    return () => window.removeEventListener("chathub:unauthorized", onUnauthorized);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;
    const stored = getStoredToken();
    if (!stored) {
      setLoading(false);
      return;
    }

    fetchCurrentUser()
      .then((currentUser) => {
        if (!cancelled) {
          setUser(currentUser);
          setToken(stored);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const resp = await loginAccount({ email, password });
    setStoredToken(resp.access_token);
    setToken(resp.access_token);
    setUser(resp.user);
  }, []);

  const register = useCallback(async (displayName: string, email: string, password: string) => {
    const resp = await registerAccount({ display_name: displayName, email, password });
    setStoredToken(resp.access_token);
    setToken(resp.access_token);
    setUser(resp.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await logoutAccount();
      }
    } catch {
      // Ignore network/401 on logout and clear local state anyway
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const saveProfile = useCallback(async (displayName: string) => {
    const updated = await updateProfile(displayName);
    setUser(updated);
    return updated;
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, saveProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
