import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { Hospital, Profile, UserRole } from '../../types/database';

interface SignUpPayload {
  email: string;
  password: string;
  role: Exclude<UserRole, 'admin'>;
  fullName: string;
  phone: string;
  countryCode: string;
  city: string;
  hospitalName?: string;
  licenseNumber?: string;
  address?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  hospital: Hospital | null;
  loading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  completeProfile: (payload: Omit<SignUpPayload, 'email' | 'password'>) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (payload: SignUpPayload) => Promise<{ error: string | null; needsEmailConfirm?: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email rate limit exceeded')) {
    return 'Too many confirmation emails sent recently. Please wait a few minutes or sign in if you already registered.';
  }
  if (lower.includes('duplicate key')) {
    if (lower.includes('phone')) {
      return 'This phone number is already associated with another account.';
    }
    if (lower.includes('license')) {
      return 'A hospital with this license number is already registered.';
    }
    if (lower.includes('hospitals')) {
      return 'This hospital account is already registered.';
    }
    return 'An account with these details already exists. Please sign in instead.';
  }
  return message;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfileData = async (uid: string, authUser?: User | null) => {
    setProfileError(null);
    const { data: existingProfile, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (fetchError) {
      setProfileError(fetchError.message);
      return;
    }

    let profileData = existingProfile;

    // Complete profile/hospital creation on first sign-in after email confirmation
    if (!profileData && authUser?.user_metadata?.role) {
      const meta = authUser.user_metadata;
      const role = meta.role as Exclude<UserRole, 'admin'>;
      const { error: insertError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: uid,
            role,
            full_name: meta.full_name || authUser.email || 'User',
            email: authUser.email || '',
            phone: meta.phone || null,
            country_code: meta.country_code || 'NG',
            city: meta.city || 'Unspecified',
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

      if (insertError) {
        setProfileError(formatAuthError(insertError.message));
      } else {
        const { data: fetchedAfterUpsert } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', uid)
          .maybeSingle();
        profileData = fetchedAfterUpsert;

        if (role === 'hospital' && profileData) {
          const { error: hospInsertError } = await supabase
            .from('hospitals')
            .upsert(
              {
                owner_id: uid,
                name: meta.hospital_name || meta.full_name || 'Hospital',
                license_number: meta.license_number || 'PENDING-LICENSE',
                country_code: meta.country_code || 'NG',
                city: meta.city || 'Unspecified',
                address: meta.address || meta.city || 'Unspecified',
                verification_status: 'pending',
              },
              { onConflict: 'owner_id', ignoreDuplicates: true }
            );
          if (hospInsertError) setProfileError(formatAuthError(hospInsertError.message));
        }
      }
    }

    setProfile(profileData as Profile | null);

    if (profileData?.role === 'hospital') {
      const { data: hospData } = await supabase
        .from('hospitals')
        .select('*')
        .eq('owner_id', uid)
        .maybeSingle();
      setHospital(hospData as Hospital | null);
    } else {
      setHospital(null);
    }
  };

  const completeProfile = async (payload: Omit<SignUpPayload, 'email' | 'password'>) => {
    if (!user) return { error: 'Not signed in.' };
    const { error: insertError } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        role: payload.role,
        full_name: payload.fullName,
        email: user.email || '',
        phone: payload.phone || null,
        country_code: payload.countryCode,
        city: payload.city,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );
    if (insertError) return { error: formatAuthError(insertError.message) };

    if (payload.role === 'hospital') {
      const { error: hospError } = await supabase.from('hospitals').upsert(
        {
          owner_id: user.id,
          name: payload.hospitalName || payload.fullName,
          license_number: payload.licenseNumber || 'PENDING-LICENSE',
          country_code: payload.countryCode,
          city: payload.city,
          address: payload.address || payload.city,
          verification_status: 'pending',
        },
        { onConflict: 'owner_id', ignoreDuplicates: true }
      );
      if (hospError) return { error: formatAuthError(hospError.message) };
    }

    await loadProfileData(user.id, user);
    return { error: null };
  };

  const refreshProfile = async () => {
    if (user) {
      await loadProfileData(user.id, user);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        loadProfileData(data.session.user.id, data.session.user).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          setLoading(true);
          loadProfileData(nextSession.user.id, nextSession.user).finally(() => setLoading(false));
        }
      } else if (event === 'SIGNED_OUT') {
        setProfile(null);
        setHospital(null);
        setLoading(false);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? formatAuthError(error.message) : null };
  };

  const signUp = async (payload: SignUpPayload) => {
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          role: payload.role,
          full_name: payload.fullName,
          phone: payload.phone || null,
          country_code: payload.countryCode,
          city: payload.city,
          hospital_name: payload.hospitalName || null,
          license_number: payload.licenseNumber || null,
          address: payload.address || null,
        },
      },
    });

    if (error) return { error: formatAuthError(error.message) };
    if (!data.user) return { error: 'Account creation failed.' };
    if (data.user.identities && data.user.identities.length === 0) {
      return { error: 'An account with this email already exists. Please sign in instead.' };
    }

    // If email confirmation is disabled or session is active, upsert profile safely (avoids race with onAuthStateChange)
    if (data.session) {
      const { error: profileError } = await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          role: payload.role,
          full_name: payload.fullName,
          email: payload.email,
          phone: payload.phone || null,
          country_code: payload.countryCode,
          city: payload.city,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      if (profileError) return { error: formatAuthError(profileError.message) };

      if (payload.role === 'hospital') {
        const { error: hospError } = await supabase.from('hospitals').upsert(
          {
            owner_id: data.user.id,
            name: payload.hospitalName || payload.fullName,
            license_number: payload.licenseNumber || 'PENDING-LICENSE',
            country_code: payload.countryCode,
            city: payload.city,
            address: payload.address || payload.city,
            verification_status: 'pending',
          },
          { onConflict: 'owner_id', ignoreDuplicates: true }
        );
        if (hospError) return { error: formatAuthError(hospError.message) };
      }

      await loadProfileData(data.user.id, data.user);
      return { error: null };
    }

    return { error: null, needsEmailConfirm: true };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setHospital(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        hospital,
        loading,
        profileError,
        refreshProfile,
        completeProfile,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
