import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  COUNTRY_CALLING_CODES,
  DEFAULT_COUNTRY_ISO,
  formatPhoneForDisplay,
  getCountryByIso,
  normalizeAndValidatePhone,
} from '../../lib/phone';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit2,
  Phone,
  RefreshCw,
} from 'lucide-react';

interface PhoneAuthFormProps {
  isConfigured: boolean;
  onSendOtp: (phoneE164: string) => Promise<{
    success: boolean;
    error?: string;
    cooldownSeconds?: number;
  }>;
  onVerifyOtp: (phoneE164: string, token: string) => Promise<{
    success: boolean;
    error?: string;
  }>;
  onSuccess: () => void;
  disabled?: boolean;
}

const OTP_COOLDOWN_SECONDS = 60;
const OTP_COOLDOWN_STORAGE_PREFIX = 'arthverse_otp_resend_until_';
const OTP_DISPATCHED_STORAGE_PREFIX = 'arthverse_otp_sent_until_';
const OTP_LENGTH = 6;

export const PhoneAuthForm: React.FC<PhoneAuthFormProps> = ({
  isConfigured,
  onSendOtp,
  onVerifyOtp,
  onSuccess,
  disabled = false,
}) => {
  const [step, setStep] = useState<'enter-phone' | 'verify-otp'>('enter-phone');
  const [countryIso, setCountryIso] = useState<string>(DEFAULT_COUNTRY_ISO);
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [targetPhoneE164, setTargetPhoneE164] = useState<string>('');
  const [lastSentPhoneE164, setLastSentPhoneE164] = useState<string | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const selectedCountry = useMemo(() => getCountryByIso(countryIso), [countryIso]);

  // Sync cooldown timer for targetPhoneE164 from localStorage
  useEffect(() => {
    if (!targetPhoneE164 || typeof window === 'undefined') {
      setCooldownSeconds(0);
      return;
    }
    const storedUntil = Number(
      localStorage.getItem(OTP_COOLDOWN_STORAGE_PREFIX + targetPhoneE164) || '0'
    );
    const remaining = Math.max(0, Math.ceil((storedUntil - Date.now()) / 1000));
    setCooldownSeconds(remaining);
  }, [targetPhoneE164]);

  // Countdown tick
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // Focus first OTP box when transitioning to verify-otp step
  useEffect(() => {
    if (step === 'verify-otp') {
      const id = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
      return () => clearTimeout(id);
    }
  }, [step]);

  const startCooldown = (e164: string, seconds = OTP_COOLDOWN_SECONDS, dispatched = false) => {
    setCooldownSeconds(seconds);
    if (typeof window !== 'undefined') {
      const until = String(Date.now() + seconds * 1000);
      localStorage.setItem(OTP_COOLDOWN_STORAGE_PREFIX + e164, until);
      if (dispatched) {
        localStorage.setItem(OTP_DISPATCHED_STORAGE_PREFIX + e164, until);
      } else {
        localStorage.removeItem(OTP_DISPATCHED_STORAGE_PREFIX + e164);
      }
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || verifying || disabled) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const validation = normalizeAndValidatePhone(phoneInput, countryIso);
    if (!validation.valid || !validation.e164) {
      setErrorMsg(validation.error || 'Please enter a valid mobile number.');
      return;
    }

    const e164 = validation.e164;

    // Only reuse an active OTP session if an SMS was genuinely dispatched for this number recently
    if (typeof window !== 'undefined') {
      const dispatchedUntil = Number(
        localStorage.getItem(OTP_DISPATCHED_STORAGE_PREFIX + e164) || '0'
      );
      const remaining = Math.max(0, Math.ceil((dispatchedUntil - Date.now()) / 1000));
      if (remaining > 0 && lastSentPhoneE164 === e164) {
        setTargetPhoneE164(e164);
        setCooldownSeconds(remaining);
        setStep('verify-otp');
        setSuccessMsg(
          `A 6-digit code was already sent to ${formatPhoneForDisplay(e164)}. Enter it below or resend in ${remaining}s.`
        );
        return;
      }
    }

    setSending(true);
    try {
      const res = await onSendOtp(e164);
      if (res.success) {
        setTargetPhoneE164(e164);
        setLastSentPhoneE164(e164);
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        startCooldown(e164, OTP_COOLDOWN_SECONDS, true);
        setStep('verify-otp');
        setSuccessMsg(`We sent a 6-digit verification code to ${formatPhoneForDisplay(e164)}.`);
      } else {
        // Failed / rate-limited request: stay on enter-phone and never claim an OTP was sent
        setLastSentPhoneE164((prev) => (prev === e164 ? null : prev));
        if (typeof window !== 'undefined') {
          localStorage.removeItem(OTP_DISPATCHED_STORAGE_PREFIX + e164);
        }
        if (res.cooldownSeconds) {
          setTargetPhoneE164(e164);
          startCooldown(e164, res.cooldownSeconds, false);
        } else if (typeof window !== 'undefined') {
          localStorage.removeItem(OTP_COOLDOWN_STORAGE_PREFIX + e164);
        }
        setErrorMsg(res.error || 'Could not send OTP. Please try again.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send verification code.');
    } finally {
      setSending(false);
    }
  };

  const handleResendOtp = async () => {
    if (!targetPhoneE164 || sending || verifying || cooldownSeconds > 0 || disabled) return;

    setSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await onSendOtp(targetPhoneE164);
      if (res.success) {
        setLastSentPhoneE164(targetPhoneE164);
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        startCooldown(targetPhoneE164, OTP_COOLDOWN_SECONDS, true);
        setSuccessMsg(
          `A new 6-digit verification code was sent to ${formatPhoneForDisplay(targetPhoneE164)}.`
        );
        otpInputRefs.current[0]?.focus();
      } else {
        if (res.cooldownSeconds) {
          startCooldown(targetPhoneE164, res.cooldownSeconds, false);
        }
        setErrorMsg(res.error || 'Failed to resend verification code.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to resend verification code.');
    } finally {
      setSending(false);
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    setErrorMsg(null);
    const digitsOnly = value.replace(/\D/g, '');

    // Handle SMS autofill or multi-character input pasted into a single box
    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < OTP_LENGTH - index && i < digitsOnly.length; i++) {
        next[index + i] = digitsOnly[i];
      }
      setOtpDigits(next);
      const nextFocusIndex = Math.min(OTP_LENGTH - 1, index + digitsOnly.length);
      otpInputRefs.current[nextFocusIndex]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);

    if (digitsOnly && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < OTP_LENGTH && i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    setErrorMsg(null);
    const focusIdx = Math.min(OTP_LENGTH - 1, pasted.length);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const otpCode = otpDigits.join('');

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || sending || disabled) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (otpCode.length !== OTP_LENGTH) {
      setErrorMsg('Please enter all 6 digits of the SMS verification code.');
      return;
    }

    setVerifying(true);
    try {
      const res = await onVerifyOtp(targetPhoneE164, otpCode);
      if (res.success) {
        setSuccessMsg('Phone number verified! Signing you in...');
        onSuccess();
      } else {
        setErrorMsg(res.error || 'Verification failed. Please check the code and try again.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to verify OTP code.');
    } finally {
      setVerifying(false);
    }
  };

  const handleEditPhone = () => {
    setStep('enter-phone');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const isBusy = sending || verifying || disabled;

  return (
    <div className="space-y-3.5">
      {!isConfigured && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Phone OTP requires a connected Supabase project with an SMS provider configured.
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {step === 'enter-phone' ? (
        <form onSubmit={handleSendOtp} className="space-y-3.5">
          <div>
            <label
              htmlFor="arthverse-phone-number"
              className="block text-xs font-semibold text-gray-700 mb-1"
            >
              Mobile Number
            </label>
            <div className="flex gap-2">
              <select
                aria-label="Country calling code"
                value={countryIso}
                onChange={(e) => {
                  setCountryIso(e.target.value);
                  setErrorMsg(null);
                }}
                disabled={isBusy}
                className="w-32 shrink-0 px-2.5 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-900 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37] cursor-pointer"
              >
                {COUNTRY_CALLING_CODES.map((c) => (
                  <option key={c.iso} value={c.iso}>
                    {c.iso} ({c.dialCode})
                  </option>
                ))}
              </select>

              <div className="relative flex-1">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  id="arthverse-phone-number"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  required
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={selectedCountry.placeholder}
                  disabled={isBusy}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 font-mono placeholder:font-sans placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                />
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-gray-500">
              {selectedCountry.name} ({selectedCountry.dialCode}) selected. We&apos;ll send a 6-digit SMS code to verify your number.
            </p>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] disabled:opacity-50 text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {sending ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Sending OTP...</span>
              </>
            ) : (
              <>
                <span>Send OTP Code</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-gray-500 font-medium">Verification code sent to</div>
              <div className="text-xs font-bold font-mono text-gray-900 truncate">
                {formatPhoneForDisplay(targetPhoneE164)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleEditPhone}
              disabled={verifying || sending}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#164E37] hover:bg-emerald-50 border border-emerald-200 bg-white rounded-lg transition-colors inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Edit2 className="w-3 h-3" />
              <span>Edit</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2">
              Enter 6-digit SMS code
            </label>
            <div
              role="group"
              aria-label="6-digit SMS verification code"
              className="grid grid-cols-6 gap-2"
            >
              {otpDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    otpInputRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={index === 0 ? OTP_LENGTH : 1}
                  aria-label={`OTP digit ${index + 1} of ${OTP_LENGTH}`}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onPaste={handleOtpPaste}
                  disabled={verifying}
                  className="h-11 w-full text-center text-base font-bold font-mono text-gray-900 bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#164E37] focus:ring-2 focus:ring-[#164E37]/20 transition-all disabled:opacity-50"
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={verifying || sending || otpCode.length !== OTP_LENGTH}
            className="w-full py-2.5 px-4 bg-[#164E37] hover:bg-[#113E2C] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs rounded-lg shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {verifying ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Verifying Code...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>

          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="text-gray-500 text-[11px]">Didn&apos;t receive the SMS?</span>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={sending || verifying || cooldownSeconds > 0}
              className="text-xs font-semibold text-[#164E37] hover:underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${sending ? 'animate-spin' : ''}`} />
              <span>
                {sending
                  ? 'Resending...'
                  : cooldownSeconds > 0
                  ? `Resend OTP (${cooldownSeconds}s)`
                  : 'Resend OTP'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
