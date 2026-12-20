// Mobile numbers with a country code: the UAE, the other Gulf states and the countries most UAE families
// come from. A number is stored as + code + national number, e.g. +971501234567 or +919876543210.
// Keep in step with apps/profile-service/src/validations/phone.ts, which re-checks every value.

export interface PhoneCountry {
  code: string; // calling code without +
  iso: string;
  name: string;
  flag: string;
  /** National mobile number, without a leading 0 */
  mobile: RegExp;
  example: string; // national number as typed, for the placeholder
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { code: '971', iso: 'AE', name: 'United Arab Emirates', flag: '🇦🇪', mobile: /^5[024568]\d{7}$/, example: '50 123 4567' },
  { code: '966', iso: 'SA', name: 'Saudi Arabia', flag: '🇸🇦', mobile: /^5\d{8}$/, example: '51 234 5678' },
  { code: '968', iso: 'OM', name: 'Oman', flag: '🇴🇲', mobile: /^[79]\d{7}$/, example: '9212 3456' },
  { code: '974', iso: 'QA', name: 'Qatar', flag: '🇶🇦', mobile: /^[3567]\d{7}$/, example: '3312 3456' },
  { code: '973', iso: 'BH', name: 'Bahrain', flag: '🇧🇭', mobile: /^[36]\d{7}$/, example: '3600 1234' },
  { code: '965', iso: 'KW', name: 'Kuwait', flag: '🇰🇼', mobile: /^[569]\d{7}$/, example: '500 12345' },
  { code: '91', iso: 'IN', name: 'India', flag: '🇮🇳', mobile: /^[6-9]\d{9}$/, example: '98765 43210' },
  { code: '92', iso: 'PK', name: 'Pakistan', flag: '🇵🇰', mobile: /^3\d{9}$/, example: '301 2345678' },
  { code: '880', iso: 'BD', name: 'Bangladesh', flag: '🇧🇩', mobile: /^1[3-9]\d{8}$/, example: '1812 345678' },
  { code: '94', iso: 'LK', name: 'Sri Lanka', flag: '🇱🇰', mobile: /^7\d{8}$/, example: '71 234 5678' },
  { code: '977', iso: 'NP', name: 'Nepal', flag: '🇳🇵', mobile: /^9[78]\d{8}$/, example: '984 1234567' },
  { code: '63', iso: 'PH', name: 'Philippines', flag: '🇵🇭', mobile: /^9\d{9}$/, example: '917 123 4567' },
  { code: '20', iso: 'EG', name: 'Egypt', flag: '🇪🇬', mobile: /^1[0125]\d{8}$/, example: '100 123 4567' },
  { code: '962', iso: 'JO', name: 'Jordan', flag: '🇯🇴', mobile: /^7[789]\d{7}$/, example: '79 123 4567' },
  { code: '961', iso: 'LB', name: 'Lebanon', flag: '🇱🇧', mobile: /^(?:3\d{6}|7\d{7}|81\d{6})$/, example: '71 123 456' },
  { code: '963', iso: 'SY', name: 'Syria', flag: '🇸🇾', mobile: /^9\d{8}$/, example: '944 567 890' },
  { code: '964', iso: 'IQ', name: 'Iraq', flag: '🇮🇶', mobile: /^7\d{9}$/, example: '791 234 5678' },
  { code: '967', iso: 'YE', name: 'Yemen', flag: '🇾🇪', mobile: /^7\d{8}$/, example: '712 345 678' },
  { code: '98', iso: 'IR', name: 'Iran', flag: '🇮🇷', mobile: /^9\d{9}$/, example: '912 345 6789' },
  { code: '44', iso: 'GB', name: 'United Kingdom', flag: '🇬🇧', mobile: /^7\d{9}$/, example: '7400 123456' },
];

export const DEFAULT_PHONE_COUNTRY = PHONE_COUNTRIES[0]; // UAE

export const MOBILE_MESSAGE = 'Enter a valid mobile number for the selected country, e.g. +971 50 123 4567';

// Calling codes are prefix-free, so the longest code that starts the number is the right one.
const BY_LENGTH = [...PHONE_COUNTRIES].sort((a, b) => b.code.length - a.code.length);
const findCountry = (digits: string) => BY_LENGTH.find((c) => digits.startsWith(c.code));

/**
 * Normalises a mobile number to +<code><number>, or null when it is not a valid mobile of a listed country.
 * Accepts +code, 00code, a bare UAE code (971...) or a UAE local number (05X...).
 */
export function normalizeMobile(value: string): string | null {
  let v = value.replace(/[\s().-]/g, '');
  if (v.startsWith('00')) v = `+${v.slice(2)}`;

  let country: PhoneCountry | undefined;
  let national: string;
  if (v.startsWith('+')) {
    country = findCountry(v.slice(1));
    if (!country) return null;
    national = v.slice(1 + country.code.length);
  } else {
    // No country code: a UAE number, with or without 971 / the leading 0
    country = DEFAULT_PHONE_COUNTRY;
    national = v.startsWith('971') ? v.slice(3) : v;
  }
  national = national.replace(/^0/, ''); // trunk prefix, e.g. 050..., 0300...
  return /^\d+$/.test(national) && country.mobile.test(national) ? `+${country.code}${national}` : null;
}

export const isMobile = (value: string) => normalizeMobile(value) !== null;

/** Splits a stored or typed number into the selected country and the number part, for the input. */
export function splitMobile(value: string | undefined): { country: PhoneCountry; national: string } {
  const v = (value ?? '').trim();
  const compact = v.replace(/[\s().-]/g, '');
  const withPlus = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  if (withPlus.startsWith('+')) {
    const country = findCountry(withPlus.slice(1));
    if (country) {
      // Keep what was typed after the code (spaces included)
      const rest = v.replace(/^(\+|00)\s*/, '').slice(country.code.length).trim();
      return { country, national: rest };
    }
  }
  return { country: DEFAULT_PHONE_COUNTRY, national: v };
}

/** Joins the selected country and the typed number into the form value ('' when no number). */
export function joinMobile(country: PhoneCountry, national: string): string {
  const n = national.trim();
  return n ? `+${country.code} ${n}` : '';
}
