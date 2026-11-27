import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '@/db/supabase';
import {
  fastApiGetProfile,
  fastApiHealth,
  isFastApiPrimary,
} from '@/db/fastapi';
import type { User } from '@supabase/supabase-js';
import type { Profile, FarmType } from '@/types/types';
import { toast } from 'sonner';

export async function getProfile(userId: string): Promise<Profile | null> {
  if (isFastApiPrimary) {
    const fastApiProfile = await fastApiGetProfile(userId);
    if (fastApiProfile) return fastApiProfile;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('Failed to fetch profile:', error);
    return null;
  }
  return data;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signInWithUsername: (username: string, password: string) => Promise<{ error: Error | null }>;
  signInWithGmailLink: (gmail: string) => Promise<{ error: Error | null }>;
  sendPasswordReset: (emailOrUsername: string) => Promise<{ error: Error | null }>;
  signUpWithUsername: (
    username: string,
    password: string,
    farmType: FarmType,
    gmailId?: string
  ) => Promise<{ error: Error | null; hasSession?: boolean }>;
  enterDemoMode: (username?: string, farmType?: FarmType) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function toLoginEmail(usernameOrEmail: string) {
  const trimmed = usernameOrEmail.trim();
  return trimmed.includes('@') ? trimmed : `${trimmed}@miaoda.com`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const demoModeRef = useRef(localStorage.getItem('smartfarm_demo_mode') === 'true');

  const getDemoProfile = (): Profile => {
    const now = new Date().toISOString();
    try {
      const saved = JSON.parse(localStorage.getItem('smartfarm_profile') || 'null');
      return {
        id: 'demo-user',
        username: saved?.username || 'Demo Farmer',
        email: null,
        gmail_id: saved?.gmail_id || null,
        phone: null,
        role: 'user',
        farm_type: saved?.farm_type || 'both',
        location: saved?.location || 'Local Demo',
        created_at: saved?.created_at || now,
        updated_at: now,
      };
    } catch {
      return {
        id: 'demo-user',
        username: 'Demo Farmer',
        email: null,
        gmail_id: null,
        phone: null,
        role: 'user',
        farm_type: 'both',
        location: 'Local Demo',
        created_at: now,
        updated_at: now,
      };
    }
  };

  const enableDemoMode = (username?: string, farmType?: FarmType) => {
    demoModeRef.current = true;
    localStorage.setItem('smartfarm_demo_mode', 'true');
    const demo = getDemoProfile();
    const updatedProfile: Profile = {
      ...demo,
      username: username ?? demo.username,
      farm_type: farmType ?? demo.farm_type,
    };
    localStorage.setItem('smartfarm_profile', JSON.stringify(updatedProfile));
    setUser({ id: 'demo-user' } as User);
    setProfile(updatedProfile);
  };

  const refreshProfile = async () => {
    if (!user) {
      setProfile(null);
      return;
    }

    if (demoModeRef.current || user.id === 'demo-user') {
      setProfile(getDemoProfile());
      return;
    }

    const profileData = await getProfile(user.id);
    setProfile(profileData);
  };

  useEffect(() => {
    if (demoModeRef.current) {
      setUser({ id: 'demo-user' } as User);
      setProfile(getDemoProfile());
      setLoading(false);
      return;
    }

    if (!isSupabaseConfigured) {
      setUser({ id: 'demo-user' } as User);
      setProfile(getDemoProfile());
      setLoading(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session?.user) {
          setUser(session.user);
          getProfile(session.user.id).then((loadedProfile) => {
            if (loadedProfile) {
              setProfile(loadedProfile);
            } else {
              // Ensure a minimal profile exists if trigger has not populated it yet.
              const fallbackUsername =
                (session.user.user_metadata?.username as string) ||
                session.user.email?.replace('@miaoda.com', '') ||
                'farmer';
              setProfile({
                id: session.user.id,
                username: fallbackUsername,
                email: session.user.email || null,
                gmail_id: (session.user.user_metadata?.gmail_id as string) || null,
                phone: null,
                role: 'user',
                farm_type: (session.user.user_metadata?.farm_type as FarmType) || 'both',
                location: null,
                created_at: session.user.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
              });
            }
          });
        } else if (!demoModeRef.current) {
          setUser(null);
          setProfile(null);
        }
      })
      .catch((error) => {
        console.error('Failed to fetch user session, switching to demo mode:', error);
        enableDemoMode();
        toast.warning('Live backend unreachable. Running in demo mode.');
      })
      .finally(() => {
        setLoading(false);
      });

    // Do NOT use await inside onAuthStateChange callback to avoid auth deadlocks.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        demoModeRef.current = false;
        localStorage.removeItem('smartfarm_demo_mode');
        setUser(session.user);
        getProfile(session.user.id).then((loadedProfile) => {
          if (loadedProfile) {
            setProfile(loadedProfile);
          }
        });
      } else if (!demoModeRef.current) {
        setUser(null);
        setProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signInWithUsername = async (username: string, password: string) => {
    if (isFastApiPrimary) {
      const fastApiAlive = await fastApiHealth();
      if (fastApiAlive) {
        try {
          const response = await fetch(
            `${import.meta.env.VITE_FASTAPI_URL?.replace(/\/$/, '')}/api/auth/login`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, password }),
            }
          );

          if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            throw new Error(errorData?.detail || 'Login failed');
          }

          const data = await response.json();
          demoModeRef.current = false;
          localStorage.removeItem('smartfarm_demo_mode');
          setUser({ id: data.user.id } as User);
          setProfile(data.profile);
          return { error: null };
        } catch (error) {
          return { error: error as Error };
        }
      }
    }

    if (!isSupabaseConfigured) {
      enableDemoMode(username);
      return { error: null };
    }

    try {
      const email = toLoginEmail(username);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      demoModeRef.current = false;
      localStorage.removeItem('smartfarm_demo_mode');
      if (data.user) {
        setUser(data.user);
        const loadedProfile = await getProfile(data.user.id);
        setProfile(loadedProfile);
      }
      return { error: null };
    } catch (error) {
      const message = (error as Error).message?.toLowerCase() || '';
      if (
        message.includes('fetch') ||
        message.includes('network') ||
        message.includes('failed to fetch')
      ) {
        enableDemoMode(username);
        toast.warning('Live backend unreachable. Signed in with demo mode.');
        return { error: null };
      }
      return { error: error as Error };
    }
  };

  const signInWithGmailLink = async (gmail: string) => {
    if (!isSupabaseConfigured) {
      enableDemoMode(gmail.split('@')[0]);
      return { error: null };
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: gmail.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/rural/dashboard`,
        },
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const sendPasswordReset = async (emailOrUsername: string) => {
    if (!isSupabaseConfigured) {
      return { error: new Error('Password reset requires a live Supabase connection.') };
    }
    try {
      const email = toLoginEmail(emailOrUsername);
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/settings`,
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signUpWithUsername = async (
    username: string,
    password: string,
    farmType: FarmType,
    gmailId?: string
  ) => {
    if (isFastApiPrimary) {
      const fastApiAlive = await fastApiHealth();
      if (fastApiAlive) {
        try {
          const response = await fetch(
            `${import.meta.env.VITE_FASTAPI_URL?.replace(/\/$/, '')}/api/auth/register`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username,
                password,
                farm_type: farmType,
                gmail_id: gmailId || null,
              }),
            }
          );

          if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            throw new Error(errorData?.detail || 'Registration failed');
          }

          const data = await response.json();
          demoModeRef.current = false;
          localStorage.removeItem('smartfarm_demo_mode');
          setUser({ id: data.user.id } as User);
          setProfile(data.profile);
          return { error: null, hasSession: true };
        } catch (error) {
          return { error: error as Error };
        }
      }
    }

    if (!isSupabaseConfigured) {
      enableDemoMode(username, farmType);
      return { error: null, hasSession: true };
    }

    try {
      const email = toLoginEmail(username);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username,
            farm_type: farmType,
            gmail_id: gmailId || null,
          },
        },
      });

      if (error) throw error;

      if (data.user) {
        const profilePayload = {
          id: data.user.id,
          username,
          email,
          gmail_id: gmailId || null,
          farm_type: farmType,
          role: 'user' as const,
        };

        const { error: profileError } = await supabase
          .from('profiles')
          .upsert(profilePayload, { onConflict: 'id' });

        if (profileError) {
          console.warn('Profile upsert notice after signup:', profileError.message);
        }

        if (data.session) {
          demoModeRef.current = false;
          localStorage.removeItem('smartfarm_demo_mode');
          setUser(data.user);
          const loadedProfile = await getProfile(data.user.id);
          setProfile(
            loadedProfile || {
              ...profilePayload,
              phone: null,
              location: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }
          );
        }
      }

      return { error: null, hasSession: Boolean(data.session) };
    } catch (error) {
      const message = (error as Error).message?.toLowerCase() || '';
      if (
        message.includes('fetch') ||
        message.includes('network') ||
        message.includes('failed to fetch')
      ) {
        enableDemoMode(username, farmType);
        toast.warning('Live backend unreachable. Demo account created locally.');
        return { error: null, hasSession: true };
      }
      return { error: error as Error };
    }
  };

  const signOut = async () => {
    try {
      demoModeRef.current = false;
      localStorage.removeItem('smartfarm_demo_mode');
      setUser(null);
      setProfile(null);

      if (isSupabaseConfigured) {
        try {
          await supabase.auth.signOut();
        } catch (error) {
          console.error('Supabase sign out error:', error);
        }
      }

      localStorage.removeItem('darkMode');
      localStorage.removeItem('notifications');
      localStorage.removeItem('emailNotifications');
      localStorage.removeItem('publicProfile');
      localStorage.removeItem('dataCollection');
      localStorage.removeItem('language');
      localStorage.removeItem('timezone');

      toast.success('Logged out successfully!');
    } catch (error) {
      console.error('Sign out failed:', error);
      toast.error('Failed to log out');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithUsername,
        signInWithGmailLink,
        sendPasswordReset,
        signUpWithUsername,
        enterDemoMode: enableDemoMode,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
