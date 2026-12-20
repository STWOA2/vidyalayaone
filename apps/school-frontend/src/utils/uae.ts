// The seven emirates, for address fields (stored in the address's 'state' field)
export const UAE_EMIRATES = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'];

// UAE mobile numbers: 9 digits starting 50/52/54/55/56/58, written as +9715XXXXXXXX, 009715..., 9715... or 05XXXXXXXX.
// Keep in step with apps/profile-service/src/validations/uae.ts, which re-checks every value.
const UAE_MOBILE = /^(?:\+971|00971|971|0)?(5[024568]\d{7})$/;

export function normalizeUaeMobile(value: string): string | null {
  const match = value.replace(/[\s()-]/g, '').match(UAE_MOBILE);
  return match ? `+971${match[1]}` : null;
}

// Emirates ID: 15 digits, 784-YYYY-NNNNNNN-C (UAE code, birth year, serial, Luhn check digit).
export function normalizeEmiratesId(value: string): string | null {
  const digits = value.replace(/[\s-]/g, '');
  if (!/^784\d{12}$/.test(digits)) return null;

  const year = Number(digits.slice(3, 7));
  if (year < 1900 || year > new Date().getFullYear()) return null;

  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  if (sum % 10 !== 0) return null;

  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 14)}-${digits.slice(14)}`;
}

// Formats digits as they are typed: 784-YYYY-NNNNNNN-C.
export function formatEmiratesIdInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 15);
  return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 14), d.slice(14)].filter(Boolean).join('-');
}

/** Phone boxes: keeps only digits, +, spaces and dashes, at most 16 characters (+971 50 123 4567). */
export const PHONE_INPUT_MAX_LENGTH = 16;
export function cleanPhoneInput(value: string): string {
  return value.replace(/[^\d+\s-]/g, '').slice(0, PHONE_INPUT_MAX_LENGTH);
}

export const UAE_MOBILE_MESSAGE = 'Enter a valid UAE mobile number, e.g. +971 50 123 4567 or 050 123 4567';
export const EMIRATES_ID_MESSAGE = 'Enter a valid Emirates ID (784-YYYY-NNNNNNN-C)';

export const isUaeMobile = (v: string) => normalizeUaeMobile(v) !== null;
export const isEmiratesId = (v: string) => normalizeEmiratesId(v) !== null;

// UAE landlines: area code 2/3/4/6/7/9 + 7 digits. A work phone may be a landline or a mobile.
const UAE_LANDLINE = /^(?:\+971|00971|971|0)?([234679]\d{7})$/;

export function normalizeUaePhone(value: string): string | null {
  const mobile = normalizeUaeMobile(value);
  if (mobile) return mobile;
  const match = value.replace(/[\s()-]/g, '').match(UAE_LANDLINE);
  return match ? `+971${match[1]}` : null;
}

// Residence visa file number: emirate code / year issued / serial, e.g. 201/2023/1234567.
export function normalizeResidenceVisaNumber(value: string): string | null {
  const match = value.trim().match(/^([1-7]\d{2})[\s/-]*(\d{4})[\s/-]*(\d{7})$/);
  if (!match) return null;
  const year = Number(match[2]);
  if (year < 1971 || year > new Date().getFullYear() + 1) return null;
  return `${match[1]}/${match[2]}/${match[3]}`;
}

export const UAE_PHONE_MESSAGE = 'Enter a valid UAE phone number, e.g. 02 123 4567 or 050 123 4567';
export const RESIDENCE_VISA_MESSAGE = 'Enter a valid residence visa number (e.g. 201/2023/1234567)';
export const isUaePhone = (v: string) => normalizeUaePhone(v) !== null;
export const isResidenceVisaNumber = (v: string) => normalizeResidenceVisaNumber(v) !== null;
