import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile, Role } from '../lib/types';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (p: { email: string; password: string; fullName: string; role: Role; phone?: string; city?: string }) => Promise<{ error?: string; needsConfirm?: boolean }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  isAdmin: boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid?: string) => {
    if (!uid) { setProfile(null); return; }
    const { data } = await supabase.from('profiles').select('id,full_name,phone,avatar_url,role,city').eq('id', uid).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, s) => {
      setSession(s);
      await loadProfile(s?.user.id);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? { error: error.message } : {};
  };

  const signUp = async (p: { email: string; password: string; fullName: string; role: Role; phone?: string; city?: string }) => {
    const { data, error } = await supabase.auth.signUp({
      email: p.email,
      password: p.password,
      options: { data: { full_name: p.fullName, role: p.role, phone: p.phone ?? null, city: p.city ?? null } },
    });
    if (error) return { error: error.message };
    if (!data.session) return { needsConfirm: true };
    return {};
  };

  const signOut = async () => { await supabase.auth.signOut(); setProfile(null); };

  const refresh = async () => { await loadProfile(session?.user.id); };

  return (
    <Ctx.Provider value={{ session, profile, loading, signIn, signUp, signOut, refresh, isAdmin: profile?.role === 'admin' }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
