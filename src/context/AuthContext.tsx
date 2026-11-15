import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { User, Session, EmailOtpType } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { db, ProfileSeedMetadata } from '../lib/database';
import { E164_REGEX } from '../lib/phone';
import { Profile } from '../types/database';

export interface AuthNotification {
  type: 'success' | 'error';
  message: string;
  openMode?: 'signin' | 'signup';
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  isSandboxAuth: boolean;
  error: string | null;
  authNotification: AuthNotification | null;
  isPasswordRecovery: boolean;
  recoveryError: string | null;
  signUp: (email: string, password: string, displayName?: string) => Promise<{ success: boolean; error?: string; requiresEmailConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string; emailUnconfirmed?: boolean }>;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  sendPhoneOtp: (phone: string) => Promise<{ success: boolean; error?: string; cooldownSeconds?: number }>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<{ success: boolean; error?: string }>;
  resendConfirmationEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  signInDemo: () => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<{ success: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  completePasswordRecovery: () => void;
  clearPasswordRecovery: () => void;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<boolean>;
  clearError: () => void;
  clearAuthNotification: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SANDBOX_AUTH_KEY = 'arthverse_sandbox_auth_user';
const RECOVERY_PENDING_KEY = 'arthverse_password_recovery';

function getAuthRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.location.origin;
}

function isRecoveryPendingInStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(RECOVERY_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function setRecoveryPendingInStorage(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      sessionStorage.setItem(RECOVERY_PENDING_KEY, '1');
    } else {
      sessionStorage.removeItem(RECOVERY_PENDING_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function buildProfileSeedMeta(authUser: User): ProfileSeedMetadata {
  const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    null;
  const displayName =
    (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
    fullName ||
    null;
  return {
    email: authUser.email ?? null,
    phone: authUser.phone ?? null,
    fullName,
    displayName,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [authNotification, setAuthNotification] = useState<AuthNotification | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => isRecoveryPendingInStorage());
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [isSandboxAuth, setIsSandboxAuth] = useState<boolean>(false);

  const configured = isSupabaseConfigured();

  // Load session & handle email verification / password recovery callbacks on startup
  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    const restoreSandboxSession = async () => {
      try {
        const savedUserStr = localStorage.getItem(SANDBOX_AUTH_KEY);
        if (savedUserStr && mounted) {
          const savedUser = JSON.parse(savedUserStr);
          setUser(savedUser);
          setIsSandboxAuth(true);
          const prof = await db.getProfile(savedUser.id, buildProfileSeedMeta(savedUser));
          if (mounted) {
            setProfile(prof.data);
            setProfileError(prof.error);
          }
          return true;
        }
      } catch (e) {
        console.error('Failed to restore sandbox session:', e);
      }
      return false;
    };

    async function initAuth() {
      setLoading(true);

      // Synchronously inspect callback URL parameters BEFORE Supabase initialization strips them
      let urlCallbackType: string | null = null;
      let urlHadAuthTokens = false;
      let urlRedirectError: string | null = null;
      let urlErrorCode: string | null = null;
      let urlCode: string | null = null;
      let urlTokenHash: string | null = null;

      if (typeof window !== 'undefined') {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        urlCallbackType = searchParams.get('type') || hashParams.get('type');
        urlCode = searchParams.get('code');
        urlTokenHash = searchParams.get('token_hash');
        urlHadAuthTokens = Boolean(
          hashParams.get('access_token') || urlCode || urlTokenHash
        );
        urlErrorCode = searchParams.get('error_code') || hashParams.get('error_code');
        urlRedirectError =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');
      }

      const urlIsRecovery = urlCallbackType === 'recovery';
      const urlHasError = Boolean(urlRedirectError || urlErrorCode);
      let isLikelyRecoveryError =
        urlHasError &&
        (urlIsRecovery ||
          urlErrorCode === 'otp_expired' ||
          /recovery|reset|otp_expired/i.test(String(urlRedirectError || '')));

      const client = getSupabaseClient();

      if (client && configured) {
        let hasActiveSupabaseSession = false;
        let recoveryEventFired = urlIsRecovery;

        if (urlIsRecovery && !urlHasError) {
          setRecoveryPendingInStorage(true);
          if (mounted) {
            setIsPasswordRecovery(true);
            setRecoveryError(null);
          }
        }

        // Register listener BEFORE getSession() so PASSWORD_RECOVERY is never missed
        const { data: authListener } = client.auth.onAuthStateChange(async (event, newSession) => {
          if (!mounted) return;

          if (event === 'PASSWORD_RECOVERY') {
            recoveryEventFired = true;
            setRecoveryPendingInStorage(true);
            setIsPasswordRecovery(true);
            setRecoveryError(null);
            if (newSession?.user) {
              localStorage.removeItem(SANDBOX_AUTH_KEY);
              setSession(newSession);
              setUser(newSession.user);
              setIsSandboxAuth(false);
              const prof = await db.getProfile(newSession.user.id, buildProfileSeedMeta(newSession.user));
              if (mounted) {
                setProfile(prof.data);
                setProfileError(prof.error);
              }
            }
            return;
          }

          if (event === 'SIGNED_OUT') {
            recoveryEventFired = false;
            setRecoveryPendingInStorage(false);
            setIsPasswordRecovery(false);
            setRecoveryError(null);
            const hasSandbox = Boolean(localStorage.getItem(SANDBOX_AUTH_KEY));
            if (!hasSandbox) {
              setSession(null);
              setUser(null);
              setProfile(null);
              setProfileError(null);
              setIsSandboxAuth(false);
            }
            return;
          }

          if (newSession?.user) {
            localStorage.removeItem(SANDBOX_AUTH_KEY);
            setSession(newSession);
            setUser(newSession.user);
            setIsSandboxAuth(false);
            const shouldStayInRecovery =
              recoveryEventFired || (!urlHadAuthTokens && isRecoveryPendingInStorage());
            if (shouldStayInRecovery) {
              setIsPasswordRecovery(true);
            } else if (urlHadAuthTokens && !urlIsRecovery) {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(false);
            }
            const prof = await db.getProfile(newSession.user.id, buildProfileSeedMeta(newSession.user));
            if (mounted) {
              setProfile(prof.data);
              setProfileError(prof.error);
            }
          }
        });
        subscription = authListener.subscription;

        let resolvedSession: Session | null = null;
        try {
          // Handle explicit OTP token_hash links (?token_hash=...&type=signup|email|recovery)
          if (urlTokenHash && urlCallbackType && !urlRedirectError) {
            const { error: otpError } = await client.auth.verifyOtp({
              token_hash: urlTokenHash,
              type: urlCallbackType as EmailOtpType,
            });
            if (otpError) {
              urlRedirectError = otpError.message;
              if (urlCallbackType === 'recovery') {
                isLikelyRecoveryError = true;
              }
            }
          }

          const { data: { session: currentSession }, error: sessionError } = await client.auth.getSession();
          resolvedSession = currentSession;
          if (sessionError) {
            if (urlHadAuthTokens || urlHasError) {
              urlRedirectError = urlRedirectError || sessionError.message || 'Authentication callback failed.';
              if (urlIsRecovery || /recovery|reset|otp_expired/i.test(urlRedirectError)) {
                isLikelyRecoveryError = true;
              }
            } else {
              throw sessionError;
            }
          }

          // Exchange PKCE code only if getSession() did not already process/fail on it
          const remainingCode =
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('code')
              : null;
          if (!sessionError && !urlRedirectError && !resolvedSession && remainingCode) {
            const { data: exchangeData, error: exchangeErr } = await client.auth.exchangeCodeForSession(remainingCode);
            if (exchangeErr) {
              urlRedirectError = exchangeErr.message;
              if (urlIsRecovery) {
                isLikelyRecoveryError = true;
              }
            } else if (exchangeData.session) {
              resolvedSession = exchangeData.session;
            }
          }

          if (mounted && (urlRedirectError || urlErrorCode)) {
            const rawError = urlRedirectError || urlErrorCode || 'Authentication link error.';
            const friendlyMsg = rawError.toLowerCase().includes('code verifier')
              ? isLikelyRecoveryError
                ? 'This password reset link was opened in a different browser or session. Please request a new password reset email below.'
                : 'Sign-in link opened in a different browser or expired. Please try signing in again.'
              : isLikelyRecoveryError || urlErrorCode === 'otp_expired'
              ? 'This password reset link is invalid or has expired. Please request a new password reset email.'
              : /expired|invalid.*code|bad_oauth/i.test(rawError)
              ? 'This authentication link has expired or is invalid. Please try signing in again.'
              : rawError;

            if (isLikelyRecoveryError) {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(true);
              setRecoveryError(friendlyMsg);
            } else {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(false);
              setError(friendlyMsg);
              setAuthNotification({
                type: 'error',
                message: friendlyMsg,
                openMode: resolvedSession ? undefined : 'signin',
              });
            }

            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', window.location.pathname);
            }
          } else if (mounted && resolvedSession) {
            hasActiveSupabaseSession = true;
            localStorage.removeItem(SANDBOX_AUTH_KEY);
            setSession(resolvedSession);
            setUser(resolvedSession.user);
            setIsSandboxAuth(false);
            const prof = await db.getProfile(resolvedSession.user.id, buildProfileSeedMeta(resolvedSession.user));
            if (mounted) {
              setProfile(prof.data);
              setProfileError(prof.error);
            }

            const inRecovery =
              urlIsRecovery ||
              recoveryEventFired ||
              (!urlHadAuthTokens && isRecoveryPendingInStorage());
            if (inRecovery) {
              setRecoveryPendingInStorage(true);
              setIsPasswordRecovery(true);
              setRecoveryError(null);
              if (urlHadAuthTokens && typeof window !== 'undefined') {
                window.history.replaceState(null, '', window.location.pathname);
              }
            } else {
              if (urlHadAuthTokens) {
                setRecoveryPendingInStorage(false);
                setIsPasswordRecovery(false);
                setRecoveryError(null);
              }
              if (urlHadAuthTokens && typeof window !== 'undefined') {
                const isEmailVerificationCallback =
                  urlCallbackType === 'signup' ||
                  urlCallbackType === 'email' ||
                  Boolean(urlTokenHash);
                const provider = resolvedSession.user?.app_metadata?.provider;

                setAuthNotification({
                  type: 'success',
                  message: isEmailVerificationCallback
                    ? 'Email verified successfully! Welcome to ARTHVERSE.'
                    : provider === 'google'
                    ? 'Signed in with Google! Welcome to ARTHVERSE.'
                    : 'Signed in successfully! Welcome to ARTHVERSE.',
                });
                window.history.replaceState(null, '', window.location.pathname);
              }
            }
          } else if (mounted && typeof window !== 'undefined') {
            if (urlIsRecovery) {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(true);
              setRecoveryError('This password reset link is invalid or has expired. Please request a new password reset email.');
              window.history.replaceState(null, '', window.location.pathname);
            } else if (urlCallbackType === 'signup' || urlCallbackType === 'email') {
              setAuthNotification({
                type: 'success',
                message: 'Your email has been verified. Please sign in to continue.',
                openMode: 'signin',
              });
              window.history.replaceState(null, '', window.location.pathname);
            } else if (urlHadAuthTokens) {
              setAuthNotification({
                type: 'error',
                message: 'Authentication could not be completed. Please try signing in again.',
                openMode: 'signin',
              });
              window.history.replaceState(null, '', window.location.pathname);
            }
          }
        } catch (err: any) {
          console.warn('Supabase auth session load warning:', err.message);
          if (mounted && (urlRedirectError || urlErrorCode || urlHadAuthTokens)) {
            const rawMsg = urlRedirectError || err?.message || 'Authentication link is invalid or has expired.';
            const msg = rawMsg.toLowerCase().includes('code verifier')
              ? isLikelyRecoveryError
                ? 'This password reset link was opened in a different browser or session. Please request a new password reset email below.'
                : 'Sign-in link opened in a different browser or expired. Please try signing in again.'
              : rawMsg;
            if (isLikelyRecoveryError) {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(true);
              setRecoveryError(msg);
            } else {
              setRecoveryPendingInStorage(false);
              setIsPasswordRecovery(false);
              setError(msg);
              setAuthNotification({
                type: 'error',
                message: msg,
                openMode: resolvedSession ? undefined : 'signin',
              });
            }
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', window.location.pathname);
            }
          }
        }

        if (!hasActiveSupabaseSession && !urlHasError && !urlIsRecovery && !urlHadAuthTokens) {
          await restoreSandboxSession();
        }

        if (mounted) setLoading(false);
      } else {
        await restoreSandboxSession();
        if (mounted) setLoading(false);
      }
    }

    initAuth();

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [configured]);

  const refreshProfile = async () => {
    if (!user) return;
    const res = await db.getProfile(user.id, buildProfileSeedMeta(user));
    setProfileError(res.error);
    if (res.data) {
      setProfile(res.data);
    }
  };

  const updateProfile = async (updates: Partial<Profile>): Promise<boolean> => {
    if (!user) return false;
    const res = await db.updateProfile(user.id, updates);
    setProfileError(res.error);
    if (res.data) {
      setProfile(res.data);
      return true;
    }
    return false;
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    setError(null);
    const client = getSupabaseClient();

    if (client && configured) {
      try {
        const emailRedirectTo = getAuthRedirectUrl();
        const { data, error: suError } = await client.auth.signUp({
          email,
          password,
          options: {
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
            data: {
              display_name: displayName || email.split('@')[0],
            },
          },
        });

        if (suError) throw suError;

        if (data.user && !data.session) {
          return {
            success: true,
            requiresEmailConfirmation: true,
          };
        }

        if (data.user && data.session) {
          localStorage.removeItem(SANDBOX_AUTH_KEY);
          setRecoveryPendingInStorage(false);
          setIsPasswordRecovery(false);
          setRecoveryError(null);
          setUser(data.user);
          setSession(data.session);
          setIsSandboxAuth(false);
          const prof = await db.getProfile(data.user.id, buildProfileSeedMeta(data.user));
          setProfile(prof.data);
          setProfileError(prof.error);
          return { success: true };
        }
        return { success: true };
      } catch (err: any) {
        setError(err.message || 'Registration failed');
        return { success: false, error: err.message };
      }
    } else {
      // Sandbox registration
      const fakeId = `sandbox_usr_${Date.now()}`;
      const fakeUser: any = {
        id: fakeId,
        email,
        app_metadata: {},
        user_metadata: { display_name: displayName || email.split('@')[0] },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(SANDBOX_AUTH_KEY, JSON.stringify(fakeUser));
      setUser(fakeUser);
      setIsSandboxAuth(true);

      // Create initial profile in sandbox
      await db.updateProfile(fakeId, {
        id: fakeId,
        display_name: displayName || email.split('@')[0],
        currency: 'INR',
        income_pattern: 'irregular',
        starting_balance: 10000,
        expected_next_income_date: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
        expected_next_income_amount: 8000,
        preferred_monthly_budget: 12000,
        onboarding_completed: false, // trigger onboarding!
      });

      const prof = await db.getProfile(fakeId);
      setProfile(prof.data);
      return { success: true };
    }
  };

  const signIn = async (email: string, password: string) => {
    setError(null);
    const client = getSupabaseClient();

    if (client && configured) {
      try {
        const { data, error: siError } = await client.auth.signInWithPassword({
          email,
          password,
        });

        if (siError) throw siError;

        if (data.user) {
          localStorage.removeItem(SANDBOX_AUTH_KEY);
          setRecoveryPendingInStorage(false);
          setIsPasswordRecovery(false);
          setRecoveryError(null);
          setUser(data.user);
          setSession(data.session);
          setIsSandboxAuth(false);
          const prof = await db.getProfile(data.user.id, buildProfileSeedMeta(data.user));
          setProfile(prof.data);
          setProfileError(prof.error);
          return { success: true };
        }
        return { success: false, error: 'User record not returned' };
      } catch (err: any) {
        const msg = err?.message || 'Authentication failed';
        const emailUnconfirmed = /email not confirmed|confirm your email|not confirmed/i.test(msg);
        setError(msg);
        return { success: false, error: msg, emailUnconfirmed };
      }
    } else {
      // Sandbox sign-in
      const fakeId = `sandbox_usr_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const fakeUser: any = {
        id: fakeId,
        email,
        app_metadata: {},
        user_metadata: { display_name: email.split('@')[0] },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(SANDBOX_AUTH_KEY, JSON.stringify(fakeUser));
      setUser(fakeUser);
      setIsSandboxAuth(true);

      const prof = await db.getProfile(fakeId, buildProfileSeedMeta(fakeUser));
      setProfile(prof.data);
      setProfileError(prof.error);
      return { success: true };
    }
  };

  const signInWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    setError(null);
    const client = getSupabaseClient();

    if (!client || !configured) {
      const msg = 'Google sign-in requires a connected Supabase project with Google OAuth enabled.';
      setError(msg);
      return { success: false, error: msg };
    }

    // Clear any stale password-recovery flag before initiating a new Google OAuth flow
    setRecoveryPendingInStorage(false);
    setIsPasswordRecovery(false);
    setRecoveryError(null);

    try {
      const redirectTo = getAuthRedirectUrl();
      const { error: oauthErr } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          ...(redirectTo ? { redirectTo } : {}),
          queryParams: {
            prompt: 'select_account',
          },
        },
      });

      if (oauthErr) throw oauthErr;
      return { success: true };
    } catch (err: any) {
      const rawMsg = err?.message || 'Unable to start Google sign-in.';
      const friendlyMsg = /provider is not enabled|unsupported provider/i.test(rawMsg)
        ? 'Google OAuth is not enabled in Supabase Auth settings yet.'
        : rawMsg;
      setError(friendlyMsg);
      return { success: false, error: friendlyMsg };
    }
  };

  const sendPhoneOtp = async (
    phone: string
  ): Promise<{ success: boolean; error?: string; cooldownSeconds?: number }> => {
    setError(null);
    const cleanPhone = phone.trim();
    if (!E164_REGEX.test(cleanPhone)) {
      return {
        success: false,
        error: 'Please provide a valid phone number in international format (e.g. +919876543210).',
      };
    }

    const client = getSupabaseClient();
    if (!client || !configured) {
      const msg =
        'Phone OTP sign-in requires a connected Supabase project with an SMS provider enabled.';
      setError(msg);
      return { success: false, error: msg };
    }

    try {
      const { error: otpErr } = await client.auth.signInWithOtp({
        phone: cleanPhone,
        options: {
          channel: 'sms',
        },
      });
      if (otpErr) throw otpErr;
      return { success: true };
    } catch (err: any) {
      const rawMsg = err?.message || 'Failed to send verification code.';
      const rateMatch = rawMsg.match(/after\s+(\d+)\s+seconds/i);
      const cooldownSeconds = rateMatch ? Math.max(1, parseInt(rateMatch[1], 10)) : undefined;

      let friendlyMsg = rawMsg;
      if (
        /unsupported phone provider|phone logins are disabled|phone signups are disabled|sms provider is not|provider is not enabled/i.test(
          rawMsg
        )
      ) {
        friendlyMsg =
          'SMS OTP sign-in is not enabled in Supabase Authentication yet. Please enable Phone Auth and configure an SMS provider in Supabase.';
      } else if (/rate limit|too many requests/i.test(rawMsg) && !rateMatch) {
        friendlyMsg = 'Too many OTP requests. Please wait a moment before requesting another code.';
      }

      setError(friendlyMsg);
      return { success: false, error: friendlyMsg, cooldownSeconds };
    }
  };

  const verifyPhoneOtp = async (
    phone: string,
    token: string
  ): Promise<{ success: boolean; error?: string }> => {
    setError(null);
    const cleanPhone = phone.trim();
    const cleanToken = token.replace(/\D/g, '');

    if (!E164_REGEX.test(cleanPhone)) {
      return { success: false, error: 'Invalid phone number.' };
    }
    if (!/^\d{6}$/.test(cleanToken)) {
      return { success: false, error: 'Please enter the 6-digit verification code.' };
    }

    const client = getSupabaseClient();
    if (!client || !configured) {
      const msg = 'Phone OTP verification requires a connected Supabase project.';
      setError(msg);
      return { success: false, error: msg };
    }

    try {
      const { data, error: verifyErr } = await client.auth.verifyOtp({
        phone: cleanPhone,
        token: cleanToken,
        type: 'sms',
      });
      if (verifyErr) throw verifyErr;

      if (data.user && data.session) {
        localStorage.removeItem(SANDBOX_AUTH_KEY);
        setRecoveryPendingInStorage(false);
        setIsPasswordRecovery(false);
        setRecoveryError(null);
        setUser(data.user);
        setSession(data.session);
        setIsSandboxAuth(false);
        const prof = await db.getProfile(data.user.id, buildProfileSeedMeta(data.user));
        setProfile(prof.data);
        setProfileError(prof.error);
        return { success: true };
      }

      return { success: false, error: 'Verification succeeded but no active session was returned.' };
    } catch (err: any) {
      const rawMsg = err?.message || 'Verification failed.';
      const friendlyMsg =
        /otp_expired|token has expired|invalid.*(otp|verification|token)|expired/i.test(rawMsg) &&
        !/refresh token/i.test(rawMsg)
          ? 'That verification code is invalid or has expired. Please check the digits or request a new code.'
          : rawMsg;
      setError(friendlyMsg);
      return { success: false, error: friendlyMsg };
    }
  };

  const resendConfirmationEmail = async (email: string) => {
    setError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'Please provide a valid email address.' };
    }

    const client = getSupabaseClient();
    if (client && configured) {
      try {
        const emailRedirectTo = getAuthRedirectUrl();
        const { error: resendErr } = await client.auth.resend({
          type: 'signup',
          email: cleanEmail,
          ...(emailRedirectTo ? { options: { emailRedirectTo } } : {}),
        });
        if (resendErr) throw resendErr;
        return { success: true };
      } catch (err: any) {
        const msg = err?.message || 'Failed to resend confirmation email.';
        setError(msg);
        return { success: false, error: msg };
      }
    }
    return {
      success: false,
      error: 'Email verification is only available when Supabase authentication is connected.',
    };
  };

  const signInDemo = async () => {
    setError(null);
    try {
      const demoId = 'sandbox_usr_student_demo';
      const demoUser: any = {
        id: demoId,
        email: 'student@arthverse.io',
        app_metadata: {},
        user_metadata: { display_name: 'Demo Student' },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(SANDBOX_AUTH_KEY, JSON.stringify(demoUser));
      setSession(null);
      setUser(demoUser);
      setIsSandboxAuth(true);

      const existingProf = await db.getProfile(demoId);
      if (!existingProf.data || existingProf.data.display_name === 'Student User') {
        const updated = await db.updateProfile(demoId, {
          id: demoId,
          display_name: 'Maya (Demo Student)',
          currency: 'INR',
          income_pattern: 'irregular',
          starting_balance: 15000,
          expected_next_income_date: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
          expected_next_income_amount: 10000,
          preferred_monthly_budget: 12000,
          onboarding_completed: true,
        });
        setProfile(updated.data);
      } else {
        setProfile(existingProf.data);
      }
      setProfileError(null);
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Unable to initialize demo workspace.';
      setError(msg);
      return { success: false, error: msg };
    }
  };

  const signOut = async (): Promise<{ success: boolean; error?: string }> => {
    const client = getSupabaseClient();
    if (client && configured && !isSandboxAuth) {
      try {
        const { error: signOutErr } = await client.auth.signOut();
        if (signOutErr && !/session.*missing|session_not_found/i.test(signOutErr.message || '')) {
          setError(signOutErr.message || 'Failed to log out.');
          return { success: false, error: signOutErr.message || 'Failed to log out.' };
        }
      } catch (err: any) {
        const msg = err?.message || 'Failed to log out. Please try again.';
        setError(msg);
        return { success: false, error: msg };
      }
    }
    localStorage.removeItem(SANDBOX_AUTH_KEY);
    setRecoveryPendingInStorage(false);
    setIsPasswordRecovery(false);
    setRecoveryError(null);
    setUser(null);
    setSession(null);
    setProfile(null);
    setProfileError(null);
    setIsSandboxAuth(false);
    return { success: true };
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'Please provide a valid email address.' };
    }
    const client = getSupabaseClient();
    if (client && configured) {
      try {
        const redirectTo = getAuthRedirectUrl();
        const { error: resetErr } = await client.auth.resetPasswordForEmail(
          cleanEmail,
          redirectTo ? { redirectTo } : undefined
        );
        if (resetErr) throw resetErr;
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Failed to send password reset email.' };
      }
    }
    return {
      success: false,
      error: 'Password reset requires Supabase authentication to be configured.',
    };
  };

  const updatePassword = async (newPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }
    const client = getSupabaseClient();
    if (client && configured) {
      try {
        const { data, error: updErr } = await client.auth.updateUser({
          password: newPassword,
        });
        if (updErr) throw updErr;

        if (data.user) {
          setUser(data.user);
        }
        setRecoveryPendingInStorage(false);
        return { success: true };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Failed to update password. Your recovery link may have expired.',
        };
      }
    }
    return {
      success: false,
      error: 'Password update requires Supabase authentication to be configured.',
    };
  };

  const completePasswordRecovery = () => {
    setRecoveryPendingInStorage(false);
    setIsPasswordRecovery(false);
    setRecoveryError(null);
    setAuthNotification({
      type: 'success',
      message: 'Your password has been updated successfully.',
    });
  };

  const clearPasswordRecovery = () => {
    setRecoveryPendingInStorage(false);
    setIsPasswordRecovery(false);
    setRecoveryError(null);
  };

  const clearError = () => setError(null);
  const clearAuthNotification = () => setAuthNotification(null);

  const contextValue = useMemo(() => ({
    user,
    profile,
    profileError,
    session,
    loading,
    isConfigured: configured,
    isSandboxAuth,
    error,
    authNotification,
    isPasswordRecovery,
    recoveryError,
    signUp,
    signIn,
    signInWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtp,
    resendConfirmationEmail,
    signInDemo,
    signOut,
    resetPassword,
    updatePassword,
    completePasswordRecovery,
    clearPasswordRecovery,
    refreshProfile,
    updateProfile,
    clearError,
    clearAuthNotification,
  }), [user, profile, profileError, session, loading, configured, isSandboxAuth, error, authNotification, isPasswordRecovery, recoveryError]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
