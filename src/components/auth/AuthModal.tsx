import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { X, Eye, EyeOff, Lock, Mail, User, AlertCircle, ArrowRight, Database, CheckCircle2, RefreshCw } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'signin' | 'signup';
  onOpenSupabaseConfig?: () => void;
  onOpenLegal?: (type: 'privacy' | 'terms') => void;
}

const RESEND_COOLDOWN_SECONDS = 60;
const COOLDOWN_STORAGE_PREFIX = 'arthverse_resend_until_';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultMode = 'signup',
  onOpenSupabaseConfig,
  onOpenLegal,
}) => {
  const {
    signIn,
    signUp,
    resendConfirmationEmail,
    signInDemo,
    resetPassword,
    isConfigured,
    authNotification,
    clearAuthNotification,
  } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Email verification / resend state
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setMode(defaultMode);
      setErrorMsg(null);
      setSuccessMsg(null);
      setResendSuccess(null);
      setResendError(null);
    }
  }, [isOpen, defaultMode]);

  // Sync cooldown timer from localStorage when unverifiedEmail changes
  useEffect(() => {
    if (!unverifiedEmail || typeof window === 'undefined') {
      setCooldownSeconds(0);
      return;
    }
    const key = COOLDOWN_STORAGE_PREFIX + unverifiedEmail.toLowerCase();
    const storedUntil = Number(localStorage.getItem(key) || '0');
    const remaining = Math.max(0, Math.ceil((storedUntil - Date.now()) / 1000));
    setCooldownSeconds(remaining);
  }, [unverifiedEmail]);

  // Countdown tick
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  if (!isOpen) return null;

  const startCooldown = (targetEmail: string, seconds = RESEND_COOLDOWN_SECONDS) => {
    setCooldownSeconds(seconds);
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        COOLDOWN_STORAGE_PREFIX + targetEmail.toLowerCase(),
        String(Date.now() + seconds * 1000)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setResendSuccess(null);
    setResendError(null);
    clearAuthNotification();
    setLoading(true);

    try {
      if (mode === 'forgot') {
        setUnverifiedEmail(null);
        if (!email || !email.includes('@')) {
          setErrorMsg('Please provide a valid email address.');
          setLoading(false);
          return;
        }
        const res = await resetPassword(email);
        if (res.success) {
          setSuccessMsg('Password reset instructions have been dispatched. Please check your inbox.');
        } else {
          setErrorMsg(res.error || 'Failed to dispatch recovery instructions.');
        }
      } else if (mode === 'signup') {
        if (!email || !password) {
          setErrorMsg('Email address and password are required.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters in length.');
          setLoading(false);
          return;
        }
        const res = await signUp(email, password, displayName);
        if (res.success) {
          if (res.requiresEmailConfirmation) {
            setUnverifiedEmail(email.trim());
            setSuccessMsg(
              `Account created! We sent a verification link to ${email.trim()}. Confirm your email before signing in.`
            );
          } else {
            setUnverifiedEmail(null);
            onClose();
          }
        } else {
          setErrorMsg(res.error || 'Registration failed.');
        }
      } else {
        // signin
        if (!email || !password) {
          setErrorMsg('Email address and password are required.');
          setLoading(false);
          return;
        }
        const res = await signIn(email, password);
        if (res.success) {
          setUnverifiedEmail(null);
          onClose();
        } else {
          if (res.emailUnconfirmed) {
            setUnverifiedEmail(email.trim());
          }
          setErrorMsg(res.error || 'Authentication failed. Please verify your email and password.');
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (unverifiedEmail || email).trim();
    if (!targetEmail || resending || cooldownSeconds > 0) return;

    setResending(true);
    setResendSuccess(null);
    setResendError(null);

    try {
      const res = await resendConfirmationEmail(targetEmail);
      if (res.success) {
        setResendSuccess(
          `Confirmation email resent to ${targetEmail}. Please check your inbox and spam folder.`
        );
        startCooldown(targetEmail, RESEND_COOLDOWN_SECONDS);
      } else {
        const errText = res.error || 'Failed to resend confirmation email.';
        const rateMatch = errText.match(/after\s+(\d+)\s+seconds/i);
        if (rateMatch) {
          const secs = Math.max(1, parseInt(rateMatch[1], 10));
          startCooldown(targetEmail, secs);
        }
        setResendError(errText);
      }
    } catch (err: any) {
      setResendError(err?.message || 'Unable to resend confirmation email.');
    } finally {
      setResending(false);
    }
  };

  const handleQuickDemo = async () => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setResendSuccess(null);
    setResendError(null);
    try {
      const res = await signInDemo();
      if (res.success) {
        onClose();
      } else {
        setErrorMsg(res.error || 'Demo sign in failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Demo sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white border border-gray-200 rounded-2xl shadow-xl p-6 sm:p-8 text-gray-900">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Database Status Tag */}
        <div className="mb-4 pb-2 border-b border-gray-100">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500 font-medium">Database</span>
            <div className="flex items-center gap-1.5 font-semibold text-xs">
              {isConfigured ? (
                <span className="text-emerald-700 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                  Supabase Live
                </span>
              ) : (
                <span className="text-amber-700 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
                  Sandbox Mode
                </span>
              )}
            </div>
          </div>
          {!isConfigured && onOpenSupabaseConfig && (
            <button
              onClick={() => {
                onClose();
                onOpenSupabaseConfig();
              }}
              className="text-[11px] text-[#164E37] hover:underline flex items-center gap-1 mt-1 font-semibold"
            >
              <Database className="w-3 h-3" />
              <span>Connect your Supabase project</span>
            </button>
          )}
        </div>

        {/* Heading */}
        <div className="mb-5">
          <h2 className="text-xl font-bold tracking-tight text-gray-900">
            {mode === 'forgot'
              ? 'Reset Your Password'
              : mode === 'signup'
              ? 'Create Your ARTHVERSE Account'
              : 'Sign in to ARTHVERSE'}
          </h2>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            {mode === 'forgot'
              ? 'Enter your registered email to receive password reset instructions.'
              : mode === 'signup'
              ? 'Take control of your money, calculate your runway, and avoid cash deficits.'
              : 'Welcome back. Access your financial runway and live transaction ledger.'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        {mode !== 'forgot' && (
          <div className="flex p-1 mb-5 bg-gray-100 border border-gray-200 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setSuccessMsg(null);
                clearAuthNotification();
              }}
              className={`flex-1 py-1.5 rounded-md transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setSuccessMsg(null);
                clearAuthNotification();
              }}
              className={`flex-1 py-1.5 rounded-md transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Sign In
            </button>
          </div>
        )}

        {/* Verification Redirect Notification */}
        {authNotification && !errorMsg && !successMsg && (
          <div
            className={`mb-4 p-3 text-xs rounded-lg flex items-start gap-2.5 border ${
              authNotification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {authNotification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            )}
            <span>{authNotification.message}</span>
          </div>
        )}

        {/* Feedback Alerts */}
        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Unverified Email Action Card & Resend Confirmation Button */}
        {mode !== 'forgot' && unverifiedEmail && isConfigured && (
          <div className="mb-4 p-3.5 bg-amber-50/90 border border-amber-200 rounded-xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs text-amber-950 leading-relaxed">
                <span className="font-semibold">Email verification pending:</span>{' '}
                Didn&apos;t receive the confirmation email at{' '}
                <span className="font-mono font-semibold">{unverifiedEmail}</span>?
              </div>
            </div>

            {resendSuccess && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                <span>{resendSuccess}</span>
              </div>
            )}

            {resendError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                <span>{resendError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={resending || cooldownSeconds > 0}
              className="w-full py-2 px-3 bg-white hover:bg-amber-100/70 disabled:opacity-60 disabled:cursor-not-allowed text-amber-950 border border-amber-300 font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>
                {resending
                  ? 'Sending Confirmation Email...'
                  : cooldownSeconds > 0
                  ? `Resend Confirmation Email (${cooldownSeconds}s)`
                  : 'Resend Confirmation Email'}
              </span>
            </button>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Your Name (Optional)
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Maya Sharma"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu or name@gmail.com"
                  className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-gray-700">Password</label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg(null);
                      }}
                      className="text-xs text-[#164E37] hover:underline font-medium cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {loading ? (
                <span>Authenticating...</span>
              ) : (
                <>
                  <span>
                    {mode === 'signup' && 'Create Account'}
                    {mode === 'signin' && 'Sign In'}
                    {mode === 'forgot' && 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

        {/* Quick Demo Access Button */}
        <div className="mt-4 pt-3.5 border-t border-gray-100 text-center">
          <p className="text-[11px] text-gray-500 mb-2">Want to explore immediately?</p>
          <button
            type="button"
            onClick={handleQuickDemo}
            disabled={loading}
            className="w-full py-2 px-3 bg-gray-50 hover:bg-gray-100 text-gray-800 font-semibold text-xs rounded-lg border border-gray-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Launch Quick Demo Account</span>
          </button>
        </div>

        {mode === 'forgot' && (
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
              }}
              className="text-xs text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
            >
              ← Back to Sign In
            </button>
          </div>
        )}

        {/* Legal notice */}
        <div className="mt-4 text-center text-[11px] text-gray-400 leading-normal border-t border-gray-100 pt-3">
          By continuing, you agree to our{' '}
          <button
            type="button"
            onClick={() => onOpenLegal?.('terms')}
            className="text-gray-600 underline hover:text-[#164E37]"
          >
            Terms of Service
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => onOpenLegal?.('privacy')}
            className="text-gray-600 underline hover:text-[#164E37]"
          >
            Privacy Policy
          </button>
          .
        </div>
      </div>
    </div>
  );
};
