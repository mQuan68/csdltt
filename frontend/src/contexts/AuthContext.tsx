// frontend/src/contexts/AuthContext.tsx
"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { saveToken, getToken, removeToken } from "@/lib/auth";
import type { User } from "@/lib/types";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  register: (data: {
    username: string;
    email: string;
    password: string;
    full_name: string;
    role: string;
    profile?: Record<string, unknown>;
  }) => Promise<void>;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = useCallback(async (): Promise<User | null> => {
    try {
      const token = getToken();
      if (!token) {
        setUser(null);
        setLoading(false);
        return null;
      }
      const userData = await api.getMe();
      setUser(userData);
      return userData;
    } catch {
      removeToken();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (username: string, password: string): Promise<User> => {
    const res = await api.login({ username, password });
    saveToken(res.access_token);
    const loggedInUser = await api.getMe();
    setUser(loggedInUser);
    return loggedInUser;
  };

  const register = async (data: {
    username: string;
    email: string;
    password: string;
    full_name: string;
    role: string;
    profile?: Record<string, unknown>;
  }) => {
    await api.register(data);
  };

  const logout = () => {
    removeToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        register,
        refreshUser: fetchUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth phải được sử dụng bên trong AuthProvider");
  }
  return context;
}

