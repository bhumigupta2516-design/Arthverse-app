import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Mail,
  LogOut,
} from 'lucide-react';

interface ResetPasswordViewProps {
  onReturnToSignIn: () => void;
}

export const ResetPasswordView: React.FC<ResetPasswordViewProps> = ({ onReturnToSignIn }) => {
  const {
    user,
    recoveryError,
    updatePassword,
    resetPassword,
    signOut,
    completePasswordRecovery,
    clearPasswordRecovery,
  } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetCompleted, setResetCompleted] = useState(false);

  // Expired/invalid recovery link retry state
  const [retryEmail, setRetryEmail] = useState('');
  const [retrySending, setRetrySending] = useState(false);
  const [retrySuccess, setRetrySuccess] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter both fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.success) {
        setNewPassword('');
        setConfirmPassword('');
        setResetCompleted(true);
      } else {
        setErrorMsg(res.error || 'Failed to update password. Please request a new reset link.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestNewLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetryError(null);
    setRetrySuccess(null);

    const trimmed = retryEmail.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setRetryError('Please enter a valid email address.');
      return;
    }

    setRetrySending(true);
    try {
      const res = await resetPassword(trimmed);
      if (res.success) {
        setRetrySuccess(`A new password reset link has been sent to ${trimmed}.`);
      } else {
        setRetryError(res.error || 'Unable to send password reset email.');
      }
    } finally {
      setRetrySending(false);
    }
  };

  const handleCancelAndSignOut = async () => {
    setCancelling(true);
    try {
      if (user) {
        await signOut();
      } else {
        clearPasswordRecovery();
      }
      onReturnToSignIn();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col items-center justify-center p-4 text-gray-900">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-xl p-6 sm:p-8 space-y-5">
        {/* Brand Header */}
        <div className="flex items-center gap-2.5 pb-4 border-b border-gray-100">
          <div className="w-8 h-8 rounded-lg bg-[#164E37] text-white flex items-center justify-center font-bold text-sm shadow-xs">
            AV
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-gray-900">ARTHVERSE</div>
            <div className="text-[11px] text-gray-500 font-medium">Account Password Recovery</div>
          </div>
        </div>

        {/* Case 1: Recovery link expired / invalid */}
        {recoveryError && !resetCompleted ? (
          <div className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900">
                Reset Link Expired or Invalid
              </h1>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                This password recovery link is no longer valid. Request a fresh reset link below.
              </p>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{recoveryError}</span>
            </div>

            {retrySuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{retrySuccess}</span>
              </div>
            )}

            {retryError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{retryError}</span>
              </div>
            )}

            <form onSubmit={handleRequestNewLink} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Account Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={retryEmail}
                    onChange={(e) => setRetryEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={retrySending}
                className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{retrySending ? 'Sending Reset Link...' : 'Send New Reset Link'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="pt-2 border-t border-gray-100 text-center">
              <button
                type="button"
                onClick={handleCancelAndSignOut}
                disabled={cancelling}
                className="text-xs font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
              >
                {cancelling ? 'Returning...' : '← Back to Sign In'}
              </button>
            </div>
          </div>
        ) : resetCompleted ? (
          /* Case 2: Password updated successfully */
          <div className="space-y-4">
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-xl flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                <div className="font-bold text-emerald-950">Password Updated Successfully</div>
                <p className="mt-1 leading-relaxed text-emerald-800">
                  Your password for{' '}
                  <span className="font-mono font-semibold">{user?.email || 'your account'}</span>{' '}
                  has been updated.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={completePasswordRecovery}
                className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleCancelAndSignOut}
                disabled={cancelling}
                className="w-full py-2 px-4 bg-gray-50 hover:bg-gray-100 text-gray-700 font-semibold text-xs rounded-lg border border-gray-200 transition-colors cursor-pointer"
              >
                {cancelling ? 'Signing Out...' : 'Sign In with New Password'}
              </button>
            </div>
          </div>
        ) : (
          /* Case 3: Active recovery session — enter new password */
          <div className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-gray-900">
                Set New Password
              </h1>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                {user?.email ? (
                  <>
                    Enter a new password for{' '}
                    <span className="font-mono font-semibold text-gray-800">{user.email}</span>.
                  </>
                ) : (
                  'Enter and confirm your new account password below.'
                )}
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleUpdatePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full pl-9 pr-10 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <span>{submitting ? 'Updating Password...' : 'Update Password'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="pt-3 border-t border-gray-100 text-center">
              <button
                type="button"
                onClick={handleCancelAndSignOut}
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{cancelling ? 'Signing Out...' : 'Cancel & Sign Out'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
