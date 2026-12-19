import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getMe, login as apiLogin, logout as apiLogout, signup as apiSignup } from "@/src/api/auth";
import { getManagedEvents } from "@/src/api/events";
import { clearTokens, getAccessToken, setAuthFailureListener } from "@/src/api/client";
import { ManagedEventItem, MeOutput, SignupOutput } from "@/src/types";

interface AuthContextValue {
  user: MeOutput | null;
  loading: boolean;
  managedEvents: ManagedEventItem[];
  isManagingEvents: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<SignupOutput>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshManagedEvents: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  managedEvents: [],
  isManagingEvents: false,
  signIn: async () => {},
  signUp: async () => ({ requiresEmailVerification: false }),
  signOut: async () => {},
  refreshUser: async () => {},
  refreshManagedEvents: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeOutput | null>(null);
  const [managedEvents, setManagedEvents] = useState<ManagedEventItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshManagedEvents = useCallback(async () => {
    try {
      const res = await getManagedEvents();
      setManagedEvents(res.items ?? []);
    } catch {
      setManagedEvents([]);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        setUser(null);
        setManagedEvents([]);
        return;
      }
      const me = await getMe();
      setUser(me);
      await refreshManagedEvents();
    } catch {
      await clearTokens();
      setUser(null);
      setManagedEvents([]);
    }
  }, [refreshManagedEvents]);

  useEffect(() => {
    setAuthFailureListener(() => {
      setUser(null);
      setManagedEvents([]);
    });
    return () => {
      setAuthFailureListener(null);
    };
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await apiLogin({ email, password });
      const me = await getMe();
      setUser(me);
      await refreshManagedEvents();
    },
    [refreshManagedEvents],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await apiSignup({ name, email, password, role: "member" });
      if (res.accessToken && res.refreshToken) {
        const me = await getMe();
        setUser(me);
        await refreshManagedEvents();
      }
      return res;
    },
    [refreshManagedEvents],
  );

  const signOut = useCallback(async () => {
    await apiLogout();
    setUser(null);
    setManagedEvents([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        managedEvents,
        isManagingEvents: managedEvents.length > 0,
        signIn,
        signUp,
        signOut,
        refreshUser,
        refreshManagedEvents,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
