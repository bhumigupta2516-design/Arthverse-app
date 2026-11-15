export interface CountryCallingCode {
  iso: string;
  name: string;
  dialCode: string;
  placeholder: string;
  minDigits: number;
  maxDigits: number;
}

export const DEFAULT_COUNTRY_ISO = 'IN';

export const COUNTRY_CALLING_CODES: CountryCallingCode[] = [
  { iso: 'IN', name: 'India', dialCode: '+91', placeholder: '98765 43210', minDigits: 10, maxDigits: 10 },
  { iso: 'US', name: 'United States', dialCode: '+1', placeholder: '415 555 0199', minDigits: 10, maxDigits: 10 },
  { iso: 'CA', name: 'Canada', dialCode: '+1', placeholder: '416 555 0199', minDigits: 10, maxDigits: 10 },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44', placeholder: '7911 123456', minDigits: 10, maxDigits: 10 },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971', placeholder: '50 123 4567', minDigits: 9, maxDigits: 9 },
  { iso: 'SG', name: 'Singapore', dialCode: '+65', placeholder: '8123 4567', minDigits: 8, maxDigits: 8 },
  { iso: 'AU', name: 'Australia', dialCode: '+61', placeholder: '412 345 678', minDigits: 9, maxDigits: 9 },
  { iso: 'DE', name: 'Germany', dialCode: '+49', placeholder: '151 23456789', minDigits: 10, maxDigits: 11 },
  { iso: 'FR', name: 'France', dialCode: '+33', placeholder: '6 12 34 56 78', minDigits: 9, maxDigits: 9 },
  { iso: 'JP', name: 'Japan', dialCode: '+81', placeholder: '90 1234 5678', minDigits: 10, maxDigits: 10 },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966', placeholder: '50 123 4567', minDigits: 9, maxDigits: 9 },
  { iso: 'QA', name: 'Qatar', dialCode: '+974', placeholder: '3312 3456', minDigits: 8, maxDigits: 8 },
  { iso: 'NP', name: 'Nepal', dialCode: '+977', placeholder: '984 1234567', minDigits: 10, maxDigits: 10 },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '+94', placeholder: '71 234 5678', minDigits: 9, maxDigits: 9 },
  { iso: 'BD', name: 'Bangladesh', dialCode: '+880', placeholder: '1712 345678', minDigits: 10, maxDigits: 10 },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60', placeholder: '12 345 6789', minDigits: 9, maxDigits: 10 },
];

export const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export function getCountryByIso(iso: string): CountryCallingCode {
  return (
    COUNTRY_CALLING_CODES.find((c) => c.iso === iso) ||
    COUNTRY_CALLING_CODES[0]
  );
}

export interface PhoneValidationResult {
  valid: boolean;
  e164?: string;
  formattedDisplay?: string;
  error?: string;
}

export interface PhoneValidationOptions {
  allowTestNumbers?: boolean;
}

const KNOWN_TEST_IN_PATTERNS = [/^1234567890$/, /^555\d{7}$/];

function isValidIndianMobile(digits: string, allowTestNumbers?: boolean): boolean {
  if (/^[6-9]\d{9}$/.test(digits)) return true;
  const envAllowTest =
    typeof import.meta !== 'undefined' &&
    (import.meta as any).env?.VITE_ALLOW_TEST_PHONE_NUMBERS === 'true';
  if (allowTestNumbers || envAllowTest) {
    return /^\d{10}$/.test(digits) && !/^0+$/.test(digits);
  }
  return KNOWN_TEST_IN_PATTERNS.some((re) => re.test(digits));
}

/**
 * Normalizes and validates user-entered phone input into E.164 format.
 * Supports pasting a full international E.164 number (+...) or a local number
 * paired with the selected country calling code (default India +91).
 */
export function normalizeAndValidatePhone(
  rawInput: string,
  countryIso: string = DEFAULT_COUNTRY_ISO,
  options?: PhoneValidationOptions
): PhoneValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter your mobile number.' };
  }

  const country = getCountryByIso(countryIso);
  const dialDigits = country.dialCode.replace(/\D/g, '');

  // If user pasted a full E.164 number starting with '+'
  if (trimmed.startsWith('+')) {
    const compact = '+' + trimmed.slice(1).replace(/\D/g, '');
    if (!E164_REGEX.test(compact)) {
      return {
        valid: false,
        error: 'Enter a valid international phone number (e.g. +91 98765 43210).',
      };
    }

    // If it matches the Indian +91 code, validate 10-digit Indian mobile rules
    if (compact.startsWith('+91')) {
      const national = compact.slice(3);
      if (national.length !== 10 || !isValidIndianMobile(national, options?.allowTestNumbers)) {
        return {
          valid: false,
          error: 'Indian mobile numbers (+91) must be 10 digits starting with 6, 7, 8, or 9.',
        };
      }
    }

    return {
      valid: true,
      e164: compact,
      formattedDisplay: formatPhoneForDisplay(compact),
    };
  }

  // Strip non-digit characters
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { valid: false, error: 'Please enter digits only for your mobile number.' };
  }

  // Strip single leading trunk '0' (e.g., 09876543210 -> 9876543210, 07911123456 -> 7911123456)
  if (digits.startsWith('0') && digits.length > country.minDigits) {
    digits = digits.slice(1);
  }

  // Handle pasted numbers that include the country code without '+' (e.g. 919876543210)
  if (
    digits.startsWith(dialDigits) &&
    digits.length - dialDigits.length >= country.minDigits &&
    digits.length - dialDigits.length <= country.maxDigits
  ) {
    digits = digits.slice(dialDigits.length);
  }

  if (country.iso === 'IN') {
    if (digits.length !== 10) {
      return {
        valid: false,
        error: 'Please enter a valid 10-digit Indian mobile number.',
      };
    }
    if (!isValidIndianMobile(digits, options?.allowTestNumbers)) {
      return {
        valid: false,
        error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
      };
    }
  } else if (digits.length < country.minDigits || digits.length > country.maxDigits) {
    const lengthLabel =
      country.minDigits === country.maxDigits
        ? `${country.minDigits}`
        : `${country.minDigits}-${country.maxDigits}`;
    return {
      valid: false,
      error: `Please enter a valid ${lengthLabel}-digit phone number for ${country.name} (${country.dialCode}).`,
    };
  }

  const e164 = `${country.dialCode}${digits}`;
  if (!E164_REGEX.test(e164)) {
    return {
      valid: false,
      error: 'Phone number format is invalid. Check your country code and digits.',
    };
  }

  return {
    valid: true,
    e164,
    formattedDisplay: formatPhoneForDisplay(e164),
  };
}

export function formatPhoneForDisplay(e164: string): string {
  const clean = e164.trim();
  if (!clean.startsWith('+')) return clean;

  if (clean.startsWith('+91') && clean.length === 13) {
    return `+91 ${clean.slice(3, 8)} ${clean.slice(8)}`;
  }

  if (clean.startsWith('+1') && clean.length === 12) {
    return `+1 (${clean.slice(2, 5)}) ${clean.slice(5, 8)}-${clean.slice(8)}`;
  }

  // Generic readable spacing for other country codes
  const matched = [...COUNTRY_CALLING_CODES]
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => clean.startsWith(c.dialCode));

  if (matched) {
    const rest = clean.slice(matched.dialCode.length);
    return `${matched.dialCode} ${rest}`;
  }

  return clean;
}

export function maskPhoneForDisplay(e164: string): string {
  const clean = e164.trim();
  if (clean.length <= 6) return clean;
  const visibleEnd = clean.slice(-4);
  const matched = [...COUNTRY_CALLING_CODES]
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => clean.startsWith(c.dialCode));
  const prefix = matched ? `${matched.dialCode} ` : clean.slice(0, 3) + ' ';
  return `${prefix}••••${visibleEnd}`;
}
