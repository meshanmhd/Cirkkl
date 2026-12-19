import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getMe, login as apiLogin, logout as apiLogout, signup as apiSignup } from "@/src/api/auth";
import { clearTokens, getAccessToken, setAuthFailureListener } from "@/src/api/client";
import { MeOutput, SignupOutput } from "@/src/types";

interface AuthContextValue {
  user: MeOutput | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<SignupOutput>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signIn: async () => {},
  signUp: async () => ({ requiresEmailVerification: false }),
  signOut: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeOutput | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        setUser(null);
        return;
      }
      const me = await getMe();
      setUser(me);
    } catch {
      await clearTokens();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    setAuthFailureListener(() => {
      setUser(null);
    });
    return () => {
      setAuthFailureListener(null);
    };
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    await apiLogin({ email, password });
    const me = await getMe();
    setUser(me);
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const res = await apiSignup({ name, email, password, role: "member" });
    if (res.accessToken && res.refreshToken) {
      const me = await getMe();
      setUser(me);
    }
    return res;
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
