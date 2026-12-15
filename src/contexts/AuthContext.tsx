import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { hasSupabaseConfig } from '../lib/env';
import { getSupabaseClient } from '../lib/supabase';
import type { AdminRole, CustomerProfile } from '../types/database';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: CustomerProfile | null;
  adminRole: AdminRole | null;
  mfaRequired: boolean;
  loading: boolean;
  authError: string | null;
  refreshAuthData: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [mfaRequired, setMfaRequired] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserDetails = useCallback(async (currentUser: User | null) => {
    if (!currentUser || !hasSupabaseConfig()) {
      setProfile(null);
      setAdminRole(null);
      setMfaRequired(false);
      return;
    }

    try {
      const supabase = getSupabaseClient();
      const [profileRes, adminRes, aalRes] = await Promise.all([
        supabase
          .from('customer_profiles')
          .select('*')
          .eq('user_id', currentUser.id)
          .maybeSingle(),
        supabase
          .from('admins')
          .select('role')
          .eq('user_id', currentUser.id)
          .maybeSingle(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);

      setProfile((profileRes.data as CustomerProfile | null) ?? null);
      const role = adminRes.data?.role;
      setAdminRole(role === 'OWNER' || role === 'ADMIN' ? role : null);
      const needsMfa = Boolean(
        aalRes.data && aalRes.data.nextLevel === 'aal2' && aalRes.data.currentLevel !== 'aal2',
      );
      setMfaRequired(needsMfa);
    } catch {
      setProfile(null);
      setAdminRole(null);
      setMfaRequired(false);
    }
  }, []);

  const refreshAuthData = useCallback(async () => {
    if (!hasSupabaseConfig()) {
      setLoading(false);
      return;
    }
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        setAuthError('تعذر التحقق من جلسة المستخدم.');
      } else {
        setAuthError(null);
        setSession(data.session);
        setUser(data.session?.user ?? null);
        await loadUserDetails(data.session?.user ?? null);
      }
    } catch {
      setAuthError('تعذر الاتصال بخدمة المصادقة.');
    } finally {
      setLoading(false);
    }
  }, [loadUserDetails]);

  useEffect(() => {
    if (!hasSupabaseConfig()) {
      setLoading(false);
      return;
    }
    const supabase = getSupabaseClient();
    refreshAuthData();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadUserDetails(nextSession?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadUserDetails, refreshAuthData]);

  const signOut = useCallback(async () => {
    if (!hasSupabaseConfig()) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setAdminRole(null);
    setMfaRequired(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        adminRole,
        mfaRequired,
        loading,
        authError,
        refreshAuthData,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
